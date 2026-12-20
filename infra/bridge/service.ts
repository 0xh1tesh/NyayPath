// NyayPath Bridge business logic. Every public method authenticates the caller
// through the API layer, then checks active matter membership, the specific
// permission and the record's visibility before reading or writing anything.
import { createHash, randomBytes } from "node:crypto";
import {
  allowedTypes,
  canMoveMatter,
  grant,
  maxUpload,
  newId,
  notices,
  openTask,
  pad,
  sniff,
  taskMove,
  userDateSources,
  type DateSource,
  type DocVisibility,
  type DraftStatus,
  type MatterStatus,
  type NoteVisibility,
  type NoticeKind,
  type Role,
  type TaskStatus,
} from "./model";
import { Conflict, type Item, type Store, type Write } from "./store";

// API responses are plain JSON objects; the HTTP layer serialises them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type View = Record<string, any>;

export type Caller = {
  sub: string;
  email: string;
  name: string;
  lawyer: boolean;
  requestId: string;
};
export interface Files {
  presignPut(key: string, type: string, size: number): Promise<string>;
  presignGet(key: string, filename: string): Promise<string>;
}
export type Deps = {
  store: Store;
  files: Files;
  now?: () => number;
  inviteMinutes?: number;
  reminderDays?: number[];
};
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message = code,
  ) {
    super(message);
  }
}
const fail = (status: number, code: string, message?: string): never => {
  throw new ApiError(status, code, message);
};
type Membership = Item & {
  matterId: string;
  userId: string;
  role: Role;
  displayName: string;
  membershipStatus: "ACTIVE" | "REVOKED";
  permissions: string[];
  owner: boolean;
};
type Visibility = "SHARED" | "TEAM";
const live: MatterStatus[] = ["ACTIVE", "ON_HOLD"];
const hidden = new Set(["PK", "SK", "GSI1PK", "GSI1SK", "GSI2PK", "GSI2SK", "ver", "recipients"]);
export function clean<T extends Record<string, unknown>>(item: T) {
  return Object.fromEntries(
    Object.entries(item).filter(([k]) => !hidden.has(k)),
  ) as T;
}
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const mk = (m: string) => "MATTER#" + m;

export class Bridge {
  private store: Store;
  private now: () => number;
  constructor(private deps: Deps) {
    this.store = deps.store;
    this.now = deps.now ?? Date.now;
  }
  private at() {
    return new Date(this.now()).toISOString();
  }

  // ---------- shared helpers ----------
  private auditItem(
    c: Caller,
    matterId: string,
    action: string,
    targetType: string,
    targetId: string,
    outcome: "SUCCESS" | "DENIED",
    metadata?: Record<string, string>,
  ): Write {
    const id = newId("AUD", this.now());
    return {
      item: {
        PK: mk(matterId),
        SK: "AUDIT#" + id,
        type: "AuditEvent",
        auditEventId: id,
        matterId,
        actorId: c.sub,
        action,
        targetType,
        targetId,
        timestamp: this.at(),
        outcome,
        correlationId: c.requestId,
        metadata,
      },
      cond: { absent: true },
    };
  }
  private async deny(
    c: Caller,
    matterId: string,
    action: string,
    targetType: string,
    targetId: string,
    status: number,
    code: string,
  ): Promise<never> {
    // Denials are recorded without request content, then rejected.
    await this.store
      .write([
        this.auditItem(c, matterId, action, targetType, targetId, "DENIED"),
      ])
      .catch(() => {});
    return fail(status, code);
  }
  private event(
    c: Caller | null,
    matterId: string,
    eventType: string,
    visibility: Visibility,
    linkedId?: string,
    detail?: string,
  ): Write {
    const id = newId("EVT", this.now());
    return {
      item: {
        PK: mk(matterId),
        SK: "EVT#" + id,
        type: "TimelineEvent",
        eventId: id,
        matterId,
        eventType,
        visibility,
        actorId: c?.sub ?? "SYSTEM",
        source: c ? "USER" : "SYSTEM",
        linkedId,
        detail,
        timestamp: this.at(),
      },
      cond: { absent: true },
    };
  }
  private notify(users: string[], kind: NoticeKind, matterId: string): Write[] {
    return [...new Set(users)].map((user) => {
      const id = newId("NTF", this.now());
      return {
        item: {
          PK: "USER#" + user,
          SK: "NOTIF#" + id,
          type: "Notification",
          notificationId: id,
          kind,
          text: notices[kind],
          matterId,
          createdAt: this.at(),
          read: false,
        },
        cond: { absent: true },
      };
    });
  }
  private async members(matterId: string) {
    return (await this.store.query(mk(matterId), "MEMBER#")) as Membership[];
  }
  private async activeMembers(matterId: string) {
    return (await this.members(matterId)).filter(
      (x) => x.membershipStatus === "ACTIVE",
    );
  }
  private async others(
    c: Caller,
    matterId: string,
    visibility: Visibility = "SHARED",
  ) {
    return (await this.activeMembers(matterId))
      .filter((x) => x.userId !== c.sub)
      .filter(
        (x) =>
          visibility === "SHARED" ||
          x.permissions.includes("note.read.private"),
      )
      .map((x) => x.userId);
  }
  private async matter(matterId: string) {
    const m = await this.store.get(mk(matterId), "META");
    return m ?? fail(404, "matter_not_found");
  }
  // Non-members get the same 404 as a missing matter so IDs reveal nothing.
  private async member(c: Caller, matterId: string, action = "MATTER_READ") {
    if (!/^MAT-[0-9a-z]{11}[0-9a-f]{12}$/.test(matterId))
      fail(404, "matter_not_found");
    const mem = (await this.store.get(mk(matterId), "MEMBER#" + c.sub)) as
      | Membership
      | undefined;
    if (!mem || mem.membershipStatus !== "ACTIVE")
      return this.deny(c, matterId, action, "MATTER", matterId, 404, "matter_not_found");
    return mem;
  }
  private has(mem: Membership, perm: string) {
    return mem.permissions.includes(perm);
  }
  private async need(
    c: Caller,
    mem: Membership,
    perm: string,
    targetType = "MATTER",
    targetId = mem.matterId,
  ) {
    if (!this.has(mem, perm))
      await this.deny(c, mem.matterId, "PERMISSION:" + perm, targetType, targetId, 403, "forbidden");
  }
  private sees(mem: Membership, visibility: Visibility) {
    return visibility === "SHARED" || this.has(mem, "note.read.private");
  }
  private async liveMatter(matterId: string) {
    const m = await this.matter(matterId);
    if (!live.includes(m.status as MatterStatus))
      fail(409, "matter_not_active", "The matter is not active.");
    return m;
  }
  private memberItem(
    matterId: string,
    c: Caller,
    role: Role,
    owner: boolean,
    invitedBy?: string,
  ): Item {
    return {
      PK: mk(matterId),
      SK: "MEMBER#" + c.sub,
      type: "Membership",
      matterId,
      userId: c.sub,
      role,
      displayName: c.name,
      membershipStatus: "ACTIVE",
      permissions: grant(role, owner),
      owner,
      invitedBy,
      acceptedAt: this.at(),
      GSI1PK: "USER#" + c.sub,
      GSI1SK: "MATTER#" + matterId,
    };
  }

  // ---------- profile and notifications ----------
  async me(c: Caller) {
    await this.store.write([
      {
        item: {
          PK: "USER#" + c.sub,
          SK: "PROFILE",
          type: "UserProfile",
          userId: c.sub,
          email: c.email,
          displayName: c.name,
          lawyer: c.lawyer,
          updatedAt: this.at(),
          GSI1PK: "EMAIL#" + c.email,
          GSI1SK: "PROFILE",
        },
      },
    ]);
    return {
      userId: c.sub,
      email: c.email,
      displayName: c.name,
      platformRole: c.lawyer ? "LAWYER" : "CITIZEN",
    };
  }
  async notifications(c: Caller) {
    const rows = await this.store.query("USER#" + c.sub, "NOTIF#", {
      newest: true,
      limit: 50,
    });
    return rows.map(clean);
  }
  async readNotifications(c: Caller, ids: string[]) {
    const rows = await this.store.batchGet(
      ids.slice(0, 50).map((id) => ({ PK: "USER#" + c.sub, SK: "NOTIF#" + id })),
    );
    for (const row of rows.filter((r) => !r.read))
      await this.store
        .write([{ item: { ...row, read: true, readAt: this.at() }, cond: { ver: row.ver! } }])
        .catch(() => {});
    return { read: rows.length };
  }

  // ---------- matters ----------
  async createMatter(
    c: Caller,
    input: {
      title: string;
      description?: string;
      matterType: string;
      analysis?: Record<string, unknown>;
    },
  ) {
    const mine = await this.store.queryIndex("GSI1", "USER#" + c.sub, "MATTER#");
    if (mine.length >= 50) fail(429, "matter_limit");
    const id = newId("MAT", this.now());
    const matter: Item = {
      PK: mk(id),
      SK: "META",
      type: "Matter",
      matterId: id,
      title: input.title,
      description: input.description,
      matterType: input.matterType,
      status: "PENDING_LINK",
      createdBy: c.sub,
      createdAt: this.at(),
      updatedAt: this.at(),
      analysis: input.analysis,
    };
    await this.store.write([
      { item: matter, cond: { absent: true } },
      {
        item: this.memberItem(id, c, c.lawyer ? "LAWYER" : "CLIENT", true),
        cond: { absent: true },
      },
      this.event(c, id, "MATTER_CREATED", "SHARED"),
      this.auditItem(c, id, "MATTER_CREATED", "MATTER", id, "SUCCESS"),
    ]);
    return clean(matter);
  }
  async myMatters(c: Caller) {
    const mine = (
      (await this.store.queryIndex("GSI1", "USER#" + c.sub, "MATTER#")) as Membership[]
    ).filter((x) => x.membershipStatus === "ACTIVE");
    const metas = await this.store.batchGet(
      mine.map((x) => ({ PK: mk(x.matterId), SK: "META" })),
    );
    return metas
      .map((m): View => {
        const mem = mine.find((x) => x.matterId === m.matterId)!;
        const { analysis: _skip, ...rest } = clean(m);
        return { ...rest, myRole: mem.role };
      })
      .sort((a, b) => (String(a.updatedAt) < String(b.updatedAt) ? 1 : -1));
  }
  async overview(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "matter.read");
    const [matter, members, tasks, events, messages, drafts, appts] =
      await Promise.all([
        this.matter(matterId),
        this.members(matterId),
        this.store.query(mk(matterId), "TASK#"),
        this.store.query(mk(matterId), "EVT#", { newest: true, limit: 40 }),
        this.store.query(mk(matterId), "MSG#", { newest: true, limit: 100 }),
        this.store.query(mk(matterId), "DRAFT#"),
        this.store.query(mk(matterId), "APPT#"),
      ]);
    const replied = new Set(
      messages.filter((m) => m.senderId === c.sub && m.replyTo).map((m) => m.replyTo),
    );
    return {
      matter: clean(matter),
      me: {
        userId: c.sub,
        role: mem.role,
        owner: mem.owner,
        permissions: mem.permissions,
      },
      members: members.map((x) => ({
        userId: x.userId,
        role: x.role,
        displayName: x.displayName,
        membershipStatus: x.membershipStatus,
        owner: x.owner,
        acceptedAt: x.acceptedAt,
        revokedAt: x.revokedAt,
      })),
      pending: {
        tasks: tasks
          .filter((t) => t.assignee === c.sub && openTask(t.status as TaskStatus))
          .map((t) => ({ taskId: t.taskId, title: t.title, status: t.status, dueDate: t.dueDate })),
        toReview: this.has(mem, "task.review")
          ? tasks.filter((t) => t.status === "SUBMITTED").map((t) => ({ taskId: t.taskId, title: t.title }))
          : [],
        responses: messages
          .filter(
            (m) =>
              m.requiresResponse &&
              (m.recipients as string[]).includes(c.sub) &&
              !replied.has(m.messageId),
          )
          .map((m) => ({ messageId: m.messageId, createdAt: m.createdAt })),
        drafts:
          mem.role === "CLIENT"
            ? drafts
                .filter((d) => d.status === "SHARED_FOR_CLIENT_REVIEW")
                .map((d) => ({ draftId: d.draftId, title: d.title }))
            : drafts
                .filter((d) => d.status === "CLIENT_COMMENTED" || d.status === "CLIENT_APPROVED")
                .map((d) => ({ draftId: d.draftId, title: d.title, status: d.status })),
        appointments: appts
          .filter(
            (a) =>
              (a.status === "PROPOSED" || a.status === "COUNTER_PROPOSED") &&
              a.proposedBy !== c.sub,
          )
          .map((a) => ({ appointmentId: a.appointmentId, start: a.start })),
      },
      recent: events
        .filter((e) => this.sees(mem, e.visibility as Visibility))
        .slice(0, 10)
        .map(clean),
    };
  }
  async setStatus(c: Caller, matterId: string, status: MatterStatus) {
    const mem = await this.member(c, matterId);
    if (!mem.owner && !this.has(mem, "matter.update"))
      await this.deny(c, matterId, "MATTER_STATUS", "MATTER", matterId, 403, "forbidden");
    const matter = await this.matter(matterId);
    if (!canMoveMatter(matter.status as MatterStatus, status))
      fail(409, "invalid_transition");
    await this.store.write([
      { item: { ...matter, status, updatedAt: this.at() }, cond: { ver: matter.ver! } },
      this.event(c, matterId, "MATTER_STATUS_" + status, "SHARED"),
      this.auditItem(c, matterId, "MATTER_STATUS", "MATTER", matterId, "SUCCESS", {
        before: String(matter.status),
        after: status,
      }),
      ...this.notify(await this.others(c, matterId), "status", matterId),
    ]);
    return { status };
  }
  async listMembers(c: Caller, matterId: string) {
    return (await this.overview(c, matterId)).members;
  }
  async revokeMember(c: Caller, matterId: string, userId: string) {
    const mem = await this.member(c, matterId);
    const self = userId === c.sub;
    if (!self) await this.need(c, mem, "member.revoke", "MEMBER", userId);
    const target = (await this.store.get(mk(matterId), "MEMBER#" + userId)) as
      | Membership
      | undefined;
    if (!target || target.membershipStatus !== "ACTIVE") fail(404, "member_not_found");
    if (target!.owner) fail(409, "owner_cannot_be_removed");
    await this.store.write([
      {
        item: {
          ...target!,
          membershipStatus: "REVOKED",
          permissions: [],
          revokedAt: this.at(),
          revokedBy: c.sub,
        },
        cond: { ver: target!.ver! },
      },
      this.event(c, matterId, "MEMBER_REVOKED", "SHARED", userId),
      this.auditItem(c, matterId, "MEMBER_REVOKED", "MEMBER", userId, "SUCCESS"),
      ...this.notify([userId], "revoked", matterId),
    ]);
    return { userId, membershipStatus: "REVOKED" };
  }

  // ---------- invitations ----------
  async invite(
    c: Caller,
    matterId: string,
    input: { email?: string; role?: Role },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "member.invite");
    const matter = await this.matter(matterId);
    if (!["PENDING_LINK", ...live].includes(matter.status as MatterStatus))
      fail(409, "matter_not_active");
    const role: Role =
      input.role ?? (mem.role === "CLIENT" ? "LAWYER" : "CLIENT");
    if (mem.role === "CLIENT" && role !== "LAWYER")
      fail(403, "clients_invite_lawyers_only");
    const sent = (await this.store.query(mk(matterId), "INVITE#")).filter(
      (i) => i.status === "SENT",
    );
    if (sent.length >= 10) fail(429, "invitation_limit");
    const id = newId("INV", this.now());
    const code = randomBytes(9).toString("base64url");
    const email = input.email?.trim().toLowerCase();
    const invitation: Item = {
      PK: mk(matterId),
      SK: "INVITE#" + id,
      type: "Invitation",
      invitationId: id,
      matterId,
      role,
      inviteeEmail: email,
      invitedBy: c.sub,
      inviterName: c.name,
      status: "SENT",
      createdAt: this.at(),
      expiresAt: new Date(
        this.now() + (this.deps.inviteMinutes ?? 4320) * 60000,
      ).toISOString(),
      GSI1PK: "INVCODE#" + hash(code),
      GSI1SK: "INVITE",
      ...(email ? { GSI2PK: "INVEMAIL#" + email, GSI2SK: "INVITE#" + id } : {}),
    };
    const profile = email
      ? (await this.store.queryIndex("GSI1", "EMAIL#" + email, "PROFILE"))[0]
      : undefined;
    await this.store.write([
      { item: invitation, cond: { absent: true } },
      this.event(c, matterId, "INVITATION_SENT", "SHARED", id),
      this.auditItem(c, matterId, "INVITATION_CREATED", "INVITATION", id, "SUCCESS"),
      ...(profile ? this.notify([String(profile.userId)], "invitation", matterId) : []),
    ]);
    // The code is returned once and only its hash is stored.
    return { ...this.invitationView(invitation), code };
  }
  private invitationView(i: Item) {
    return {
      invitationId: i.invitationId,
      matterId: i.matterId,
      role: i.role,
      status: i.status,
      inviteeEmail: i.inviteeEmail,
      inviterName: i.inviterName,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
    };
  }
  private async expire(i: Item): Promise<Item> {
    if (i.status !== "SENT" || Date.parse(String(i.expiresAt)) > this.now())
      return i;
    const expired = { ...i, status: "EXPIRED", expiredAt: this.at() };
    await this.store.write([{ item: expired, cond: { ver: i.ver! } }]).catch((e) => {
      if (!(e instanceof Conflict)) throw e;
    });
    return expired;
  }
  private async resolve(
    c: Caller,
    ref: { code?: string; matterId?: string; invitationId?: string },
  ) {
    let found: Item | undefined;
    if (ref.code)
      found = (await this.store.queryIndex("GSI1", "INVCODE#" + hash(ref.code), "INVITE"))[0];
    else if (ref.matterId && ref.invitationId) {
      found = await this.store.get(mk(ref.matterId), "INVITE#" + ref.invitationId);
      // Without the code, only the addressed invitee can see the invitation.
      if (found && found.inviteeEmail !== c.email) found = undefined;
    }
    if (!found) fail(404, "invitation_not_found");
    if (found!.inviteeEmail && found!.inviteeEmail !== c.email)
      fail(404, "invitation_not_found");
    return this.expire(found!);
  }
  async previewInvitation(
    c: Caller,
    ref: { code?: string; matterId?: string; invitationId?: string },
  ) {
    const i = await this.resolve(c, ref);
    const matter = await this.matter(String(i.matterId));
    // Enough to decide; no messages, documents or analysis before acceptance.
    return {
      ...this.invitationView(i),
      matter: {
        title: matter.title,
        matterType: matter.matterType,
        description: matter.description,
        status: matter.status,
      },
    };
  }
  async myInvitations(c: Caller) {
    const rows = await this.store.queryIndex("GSI2", "INVEMAIL#" + c.email, "INVITE#");
    const out = [];
    for (const row of rows) {
      const i = await this.expire(row);
      const matter = await this.store.get(mk(String(i.matterId)), "META");
      out.push({
        ...this.invitationView(i),
        matter: matter && { title: matter.title, matterType: matter.matterType },
      });
    }
    return out;
  }
  async matterInvitations(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "member.invite");
    const rows = await this.store.query(mk(matterId), "INVITE#");
    return Promise.all(rows.map(async (r) => this.invitationView(await this.expire(r))));
  }
  async respondInvitation(
    c: Caller,
    ref: { code?: string; matterId?: string; invitationId?: string },
    accept: boolean,
  ) {
    const i = await this.resolve(c, ref);
    const matterId = String(i.matterId);
    if (i.status !== "SENT")
      return this.deny(c, matterId, "INVITATION_" + (accept ? "ACCEPT" : "DECLINE"), "INVITATION", String(i.invitationId), 409, "invitation_" + String(i.status).toLowerCase());
    if (i.invitedBy === c.sub) fail(409, "cannot_accept_own_invitation");
    if (!accept) {
      await this.store.write([
        { item: { ...i, status: "DECLINED", respondedAt: this.at(), respondedBy: c.sub }, cond: { ver: i.ver! } },
        this.event(c, matterId, "INVITATION_DECLINED", "SHARED", String(i.invitationId)),
        this.auditItem(c, matterId, "INVITATION_DECLINED", "INVITATION", String(i.invitationId), "SUCCESS"),
        ...this.notify([String(i.invitedBy)], "status", matterId),
      ]);
      return { status: "DECLINED" };
    }
    if (i.role === "LAWYER" && !c.lawyer) fail(403, "lawyer_account_required");
    const existing = await this.store.get(mk(matterId), "MEMBER#" + c.sub);
    if (existing?.membershipStatus === "ACTIVE") fail(409, "already_a_member");
    const matter = await this.matter(matterId);
    if (!["PENDING_LINK", ...live].includes(matter.status as MatterStatus))
      fail(409, "matter_not_active");
    await this.store.write([
      { item: { ...i, status: "ACCEPTED", acceptedAt: this.at(), acceptedBy: c.sub }, cond: { ver: i.ver! } },
      {
        item: this.memberItem(matterId, c, i.role as Role, false, String(i.invitedBy)),
        cond: existing ? { ver: existing.ver! } : { absent: true },
      },
      ...(matter.status === "PENDING_LINK"
        ? [{ item: { ...matter, status: "ACTIVE", updatedAt: this.at() }, cond: { ver: matter.ver! } }]
        : []),
      this.event(c, matterId, "MEMBER_ACCEPTED", "SHARED", c.sub),
      this.auditItem(c, matterId, "INVITATION_ACCEPTED", "INVITATION", String(i.invitationId), "SUCCESS", { role: String(i.role) }),
      ...this.notify([String(i.invitedBy)], "accepted", matterId),
    ]);
    return { status: "ACCEPTED", matterId, role: i.role };
  }
  async revokeInvitation(c: Caller, matterId: string, invitationId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "member.invite");
    const i = await this.store.get(mk(matterId), "INVITE#" + invitationId);
    if (!i) fail(404, "invitation_not_found");
    if (i!.invitedBy !== c.sub && !mem.owner)
      await this.deny(c, matterId, "INVITATION_REVOKE", "INVITATION", invitationId, 403, "forbidden");
    const current = await this.expire(i!);
    if (current.status !== "SENT") fail(409, "invitation_" + String(current.status).toLowerCase());
    await this.store.write([
      { item: { ...current, status: "REVOKED", revokedAt: this.at(), revokedBy: c.sub }, cond: { ver: current.ver! } },
      this.event(c, matterId, "INVITATION_REVOKED", "SHARED", invitationId),
      this.auditItem(c, matterId, "INVITATION_REVOKED", "INVITATION", invitationId, "SUCCESS"),
    ]);
    return { status: "REVOKED" };
  }

  // ---------- messages ----------
  async sendMessage(
    c: Caller,
    matterId: string,
    input: {
      body: string;
      replyTo?: string;
      requiresResponse?: boolean;
      category?: string;
      attachments?: string[];
    },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "message.send");
    await this.liveMatter(matterId);
    if (input.requiresResponse) await this.need(c, mem, "task.create", "MESSAGE", "new");
    if (input.replyTo && !(await this.store.get(mk(matterId), "MSG#" + input.replyTo)))
      fail(400, "reply_target_not_found");
    const attachments = [];
    for (const documentId of input.attachments ?? []) {
      const doc = await this.store.get(mk(matterId), "DOC#" + documentId);
      // Only documents every participant can already see may be attached.
      if (!doc || doc.visibility !== "SHARED" || !this.canSeeDoc(mem, doc))
        fail(400, "attachment_not_shared");
      attachments.push({ documentId, filename: doc!.originalFilename });
    }
    const recipients = await this.others(c, matterId);
    const id = newId("MSG", this.now());
    const msg: Item = {
      PK: mk(matterId),
      SK: "MSG#" + id,
      type: "Message",
      messageId: id,
      matterId,
      senderId: c.sub,
      senderName: c.name,
      senderRole: mem.role,
      body: input.body,
      category: input.category ?? "GENERAL",
      replyTo: input.replyTo,
      requiresResponse: !!input.requiresResponse,
      attachments,
      recipients,
      createdAt: this.at(),
    };
    await this.store.write([
      { item: msg, cond: { absent: true } },
      ...(input.requiresResponse
        ? [this.event(c, matterId, "MESSAGE_ACTION_REQUIRED", "SHARED", id)]
        : []),
      this.auditItem(c, matterId, "MESSAGE_SENT", "MESSAGE", id, "SUCCESS"),
      ...this.notify(recipients, "message", matterId),
    ]);
    return this.messageView(c, msg, [], [msg]);
  }
  private messageView(c: Caller, m: Item, receipts: Item[], all: Item[]): View {
    const recipients = (m.recipients as string[]) ?? [];
    const mine = receipts.filter((r) => r.messageId === m.messageId);
    const state = (user: string) => {
      const r = mine.find((x) => x.userId === user);
      return r?.readAt ? 2 : r?.deliveredAt ? 1 : 0;
    };
    const levels =
      m.senderId === c.sub ? recipients.map(state) : [state(c.sub)];
    const level = levels.length ? Math.min(...levels) : 0;
    return {
      ...clean(m),
      // Operational indicators only; they do not show understanding or agreement.
      status: ["SENT", "DELIVERED", "READ"][level],
      responded:
        !!m.requiresResponse &&
        all.some((x) => x.replyTo === m.messageId && recipients.includes(String(x.senderId))),
    };
  }
  async listMessages(c: Caller, matterId: string, after?: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "message.read");
    const messages = after
      ? await this.store.query(mk(matterId), "MSG#", { after: "MSG#" + after, limit: 200 })
      : (await this.store.query(mk(matterId), "MSG#", { newest: true, limit: 200 })).reverse();
    let receipts = await this.store.query(mk(matterId), "RCPT#");
    const fresh: Write[] = [];
    for (const m of messages) {
      if (!(m.recipients as string[]).includes(c.sub)) continue;
      if (receipts.some((r) => r.messageId === m.messageId && r.userId === c.sub)) continue;
      fresh.push({
        item: {
          PK: mk(matterId),
          SK: `RCPT#${m.messageId}#${c.sub}`,
          type: "Receipt",
          messageId: m.messageId,
          userId: c.sub,
          deliveredAt: this.at(),
        },
        cond: { absent: true },
      });
    }
    for (const w of fresh) await this.store.write([w]).catch(() => {});
    if (fresh.length) receipts = await this.store.query(mk(matterId), "RCPT#");
    return messages.map((m) => this.messageView(c, m, receipts, messages));
  }
  async readMessages(c: Caller, matterId: string, upTo: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "message.read");
    const messages = await this.store.query(mk(matterId), "MSG#");
    const receipts = await this.store.query(mk(matterId), "RCPT#");
    let count = 0;
    for (const m of messages) {
      if (String(m.messageId) > upTo || !(m.recipients as string[]).includes(c.sub)) continue;
      const r = receipts.find((x) => x.messageId === m.messageId && x.userId === c.sub);
      if (r?.readAt) continue;
      const item: Item = {
        PK: mk(matterId),
        SK: `RCPT#${m.messageId}#${c.sub}`,
        type: "Receipt",
        messageId: m.messageId,
        userId: c.sub,
        deliveredAt: r?.deliveredAt ?? this.at(),
        readAt: this.at(),
      };
      await this.store
        .write([{ item, cond: r ? { ver: r.ver! } : { absent: true } }])
        .then(() => count++)
        .catch(() => {});
    }
    return { read: count };
  }

  // ---------- documents ----------
  private canSeeDoc(mem: Membership, doc: Item) {
    return doc.visibility === "SHARED"
      ? this.has(mem, "document.read.shared")
      : this.has(mem, "document.read.private");
  }
  private async visibleDoc(c: Caller, mem: Membership, documentId: string, action: string) {
    const doc = await this.store.get(mk(mem.matterId), "DOC#" + documentId);
    if (!doc) fail(404, "document_not_found");
    if (!this.canSeeDoc(mem, doc!))
      return this.deny(c, mem.matterId, action, "DOCUMENT", documentId, 404, "document_not_found");
    return doc!;
  }
  async requestUpload(
    c: Caller,
    matterId: string,
    input: {
      filename: string;
      mimeType: string;
      size: number;
      category: string;
      description?: string;
      visibility?: DocVisibility;
      documentId?: string;
    },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "document.upload");
    const matter = await this.matter(matterId);
    if (!["PENDING_LINK", ...live].includes(matter.status as MatterStatus))
      fail(409, "matter_not_active");
    const ext = input.filename.split(".").pop()?.toLowerCase() ?? "";
    if (!allowedTypes[input.mimeType]?.includes(ext)) fail(400, "file_type_not_allowed");
    if (input.size < 1 || input.size > maxUpload) fail(400, "file_too_large");
    // Clients share uploads with their lawyer; lawyer uploads start private.
    const visibility: DocVisibility = this.has(mem, "document.read.private")
      ? (input.visibility ?? "LAWYER_PRIVATE")
      : "SHARED";
    if (!this.has(mem, "document.read.private") && input.visibility === "LAWYER_PRIVATE")
      fail(403, "forbidden");
    let doc: Item;
    let cond: Write["cond"];
    if (input.documentId) {
      doc = await this.visibleDoc(c, mem, input.documentId, "DOCUMENT_VERSION");
      if (doc.uploadedBy !== c.sub && !this.has(mem, "document.share"))
        await this.deny(c, matterId, "DOCUMENT_VERSION", "DOCUMENT", input.documentId, 403, "forbidden");
      cond = { ver: doc.ver! };
      doc = { ...doc, latestVersion: Number(doc.latestVersion) + 1, updatedAt: this.at() };
    } else {
      const id = newId("DOC", this.now());
      cond = { absent: true };
      doc = {
        PK: mk(matterId),
        SK: "DOC#" + id,
        type: "Document",
        documentId: id,
        matterId,
        category: input.category,
        originalFilename: input.filename,
        description: input.description,
        visibility,
        uploadedBy: c.sub,
        uploaderName: c.name,
        uploadedAt: this.at(),
        latestVersion: 1,
        reviewStatus: "PENDING",
      };
    }
    const version = Number(doc.latestVersion);
    const objectKey = `matter-files/${matterId}/${doc.documentId}/v${version}/${randomBytes(12).toString("hex")}`;
    const docVersion: Item = {
      PK: mk(matterId),
      SK: `DOCV#${doc.documentId}#${pad(version)}`,
      type: "DocumentVersion",
      documentId: doc.documentId,
      matterId,
      version,
      objectKey,
      filename: input.filename,
      declaredType: input.mimeType,
      declaredSize: input.size,
      status: "PENDING_UPLOAD",
      uploadedBy: c.sub,
      createdAt: this.at(),
    };
    await this.store.write([
      { item: doc, cond },
      { item: docVersion, cond: { absent: true } },
      this.auditItem(c, matterId, "DOCUMENT_UPLOAD_REQUESTED", "DOCUMENT", String(doc.documentId), "SUCCESS", { version: String(version) }),
    ]);
    return {
      documentId: doc.documentId,
      version,
      visibility: doc.visibility,
      uploadUrl: await this.deps.files.presignPut(objectKey, input.mimeType, input.size),
      headers: { "content-type": input.mimeType },
      expiresIn: 300,
    };
  }
  // Called by the S3 validator. Returns whether the object should be kept.
  async fileArrived(
    objectKey: string,
    file: { size: number; head: Uint8Array; sha256: string },
  ): Promise<"AVAILABLE" | "REJECTED" | "IGNORED" | "DUPLICATE"> {
    const parts = /^matter-files\/(MAT-[\w]+)\/(DOC-[\w]+)\/v(\d+)\/[0-9a-f]{24}$/.exec(objectKey);
    if (!parts) return "IGNORED";
    const [, matterId, documentId, v] = parts;
    const key = { PK: mk(matterId), SK: `DOCV#${documentId}#${pad(Number(v))}` };
    let version = await this.store.get(key.PK, key.SK);
    if (!version || version.objectKey !== objectKey) return "IGNORED";
    // S3 can deliver an event more than once; keep already-validated files.
    if (version.status !== "PENDING_UPLOAD") return "DUPLICATE";
    version = { ...version, status: "SCANNING", uploadedAt: this.at() };
    await this.store.write([{ item: version, cond: { ver: version.ver! } }]);
    version = (await this.store.get(key.PK, key.SK))!;
    const detected = sniff(file.head);
    const reason =
      file.size !== version.declaredSize
        ? "size_mismatch"
        : file.size > maxUpload
          ? "too_large"
          : detected !== version.declaredType
            ? "content_type_mismatch"
            : undefined;
    const status = reason ? "REJECTED" : "AVAILABLE";
    const done: Item = {
      ...version,
      status,
      rejectionReason: reason,
      size: file.size,
      detectedType: detected,
      checksum: "sha256:" + file.sha256,
      validatedAt: this.at(),
      // Basic checks only. No antivirus engine is connected in this release.
      scan: "TYPE_AND_SIZE_CHECKED",
    };
    const writes: Write[] = [{ item: done, cond: { ver: version.ver! } }];
    const system = { sub: "SYSTEM", email: "", name: "NyayPath", lawyer: false, requestId: "s3" };
    if (status === "AVAILABLE") {
      const doc = (await this.store.get(mk(matterId), "DOC#" + documentId))!;
      writes.push(
        { item: { ...doc, currentVersion: Number(v), status: "AVAILABLE" }, cond: { ver: doc.ver! } },
        this.event(null, matterId, Number(v) > 1 ? "DOCUMENT_VERSION_ADDED" : "DOCUMENT_UPLOADED", doc.visibility === "SHARED" ? "SHARED" : "TEAM", documentId),
      );
      const audience = (await this.activeMembers(matterId))
        .filter((m) => m.userId !== doc.uploadedBy && this.canSeeDoc(m, doc))
        .map((m) => m.userId);
      writes.push(...this.notify(audience, "document", matterId));
    } else {
      const doc = (await this.store.get(mk(matterId), "DOC#" + documentId))!;
      if (!doc.currentVersion)
        writes.push({ item: { ...doc, status: "REJECTED" }, cond: { ver: doc.ver! } });
    }
    writes.push(this.auditItem(system, matterId, "DOCUMENT_VALIDATED", "DOCUMENT", documentId, "SUCCESS", { version: v, result: status }));
    await this.store.write(writes);
    return status;
  }
  async listDocuments(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "document.read.shared");
    const [docs, versions] = await Promise.all([
      this.store.query(mk(matterId), "DOC#"),
      this.store.query(mk(matterId), "DOCV#"),
    ]);
    return docs
      .filter((d) => this.canSeeDoc(mem, d))
      .map((d) => ({
        ...clean(d),
        versions: versions
          .filter((v) => v.documentId === d.documentId)
          .map((v) => this.versionView(v)),
      }));
  }
  private versionView(v: Item) {
    const { objectKey: _key, ...rest } = clean(v);
    return rest;
  }
  async getDocument(c: Caller, matterId: string, documentId: string): Promise<View> {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "document.read.shared");
    const doc = await this.visibleDoc(c, mem, documentId, "DOCUMENT_READ");
    const versions = await this.store.query(mk(matterId), `DOCV#${documentId}#`);
    return { ...clean(doc), versions: versions.map((v) => this.versionView(v)) };
  }
  async downloadUrl(c: Caller, matterId: string, documentId: string, version: number) {
    const mem = await this.member(c, matterId, "DOCUMENT_DOWNLOAD");
    await this.need(c, mem, "document.read.shared");
    await this.visibleDoc(c, mem, documentId, "DOCUMENT_DOWNLOAD");
    const v = await this.store.get(mk(matterId), `DOCV#${documentId}#${pad(version)}`);
    if (!v) fail(404, "version_not_found");
    if (v!.status !== "AVAILABLE") fail(409, "document_not_available");
    await this.store.write([
      this.auditItem(c, matterId, "DOCUMENT_DOWNLOADED", "DOCUMENT", documentId, "SUCCESS", { version: String(version) }),
    ]);
    return {
      url: await this.deps.files.presignGet(String(v!.objectKey), String(v!.filename)),
      expiresIn: 60,
    };
  }
  async shareDocument(c: Caller, matterId: string, documentId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "document.share", "DOCUMENT", documentId);
    const doc = await this.visibleDoc(c, mem, documentId, "DOCUMENT_SHARE");
    if (doc.visibility === "SHARED") return clean(doc);
    const shared = { ...doc, visibility: "SHARED", sharedAt: this.at(), sharedBy: c.sub };
    await this.store.write([
      { item: shared, cond: { ver: doc.ver! } },
      this.event(c, matterId, "DOCUMENT_SHARED", "SHARED", documentId),
      this.auditItem(c, matterId, "DOCUMENT_SHARED", "DOCUMENT", documentId, "SUCCESS", {
        visibilityBefore: "LAWYER_PRIVATE",
        visibilityAfter: "SHARED",
      }),
      ...this.notify(await this.others(c, matterId), "document", matterId),
    ]);
    return clean(shared);
  }
  async reviewDocument(c: Caller, matterId: string, documentId: string, reviewStatus: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "document.review", "DOCUMENT", documentId);
    const doc = await this.visibleDoc(c, mem, documentId, "DOCUMENT_REVIEW");
    const next = { ...doc, reviewStatus, reviewedAt: this.at(), reviewedBy: c.sub };
    await this.store.write([
      { item: next, cond: { ver: doc.ver! } },
      this.event(c, matterId, "DOCUMENT_REVIEWED", doc.visibility === "SHARED" ? "SHARED" : "TEAM", documentId, reviewStatus),
      this.auditItem(c, matterId, "DOCUMENT_REVIEWED", "DOCUMENT", documentId, "SUCCESS", { reviewStatus }),
    ]);
    return clean(next);
  }

  // ---------- notes and findings ----------
  private canSeeNote(mem: Membership, note: Item) {
    if (note.visibility === "SHARED_WITH_CLIENT") return this.has(mem, "matter.read");
    if (!this.has(mem, "note.read.private")) return false;
    return note.visibility === "TEAM_PRIVATE" || note.authorId === mem.userId;
  }
  async createNote(
    c: Caller,
    matterId: string,
    input: { content: string; visibility?: NoteVisibility; confirm?: boolean; amends?: string },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "note.create.private", "NOTE", "new");
    await this.liveMatter(matterId);
    const visibility = input.visibility ?? "LAWYER_PRIVATE";
    const shared = visibility === "SHARED_WITH_CLIENT";
    if (shared) {
      await this.need(c, mem, "finding.publish", "NOTE", "new");
      if (!input.confirm) fail(400, "confirmation_required", "Confirm that this finding will be visible to the client.");
    }
    if (input.amends) {
      const original = await this.store.get(mk(matterId), "NOTE#" + input.amends);
      if (!original || original.visibility !== "SHARED_WITH_CLIENT" || !shared)
        fail(400, "amendment_target_invalid");
    }
    const id = newId("NOTE", this.now());
    const note: Item = {
      PK: mk(matterId),
      SK: "NOTE#" + id,
      type: "Note",
      noteId: id,
      matterId,
      kind: shared ? "FINDING" : "NOTE",
      visibility,
      content: input.content,
      authorId: c.sub,
      authorName: c.name,
      createdAt: this.at(),
      version: 1,
      amends: input.amends,
      ...(shared ? { publishedAt: this.at(), publishedBy: c.sub } : {}),
    };
    await this.store.write([
      { item: note, cond: { absent: true } },
      shared
        ? this.event(c, matterId, input.amends ? "FINDING_AMENDED" : "FINDING_PUBLISHED", "SHARED", id)
        : this.event(c, matterId, "PRIVATE_NOTE_CREATED", "TEAM", id),
      this.auditItem(c, matterId, shared ? "FINDING_PUBLISHED" : "NOTE_CREATED", "NOTE", id, "SUCCESS", { visibility }),
      ...(shared ? this.notify(await this.others(c, matterId), "finding", matterId) : []),
    ]);
    return clean(note);
  }
  async listNotes(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "matter.read");
    return (await this.store.query(mk(matterId), "NOTE#"))
      .filter((n) => this.canSeeNote(mem, n))
      .map(clean);
  }
  async getNote(c: Caller, matterId: string, noteId: string) {
    const mem = await this.member(c, matterId, "NOTE_READ");
    const note = await this.store.get(mk(matterId), "NOTE#" + noteId);
    if (!note || !this.canSeeNote(mem, note))
      return this.deny(c, matterId, "NOTE_READ", "NOTE", noteId, 404, "note_not_found");
    return clean(note);
  }
  async publishNote(c: Caller, matterId: string, noteId: string, confirm: boolean) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "finding.publish", "NOTE", noteId);
    const note = await this.store.get(mk(matterId), "NOTE#" + noteId);
    if (!note || !this.canSeeNote(mem, note)) fail(404, "note_not_found");
    if (note!.visibility === "SHARED_WITH_CLIENT") fail(409, "already_published");
    if (note!.authorId !== c.sub) fail(403, "only_author_can_publish");
    if (!confirm) fail(400, "confirmation_required");
    const published = {
      ...note!,
      kind: "FINDING",
      visibility: "SHARED_WITH_CLIENT",
      publishedAt: this.at(),
      publishedBy: c.sub,
    };
    await this.store.write([
      { item: published, cond: { ver: note!.ver! } },
      this.event(c, matterId, "FINDING_PUBLISHED", "SHARED", noteId),
      this.auditItem(c, matterId, "FINDING_PUBLISHED", "NOTE", noteId, "SUCCESS", {
        visibilityBefore: String(note!.visibility),
        visibilityAfter: "SHARED_WITH_CLIENT",
      }),
      ...this.notify(await this.others(c, matterId), "finding", matterId),
    ]);
    return clean(published);
  }

  // ---------- tasks ----------
  async createTask(
    c: Caller,
    matterId: string,
    input: {
      title: string;
      instructions?: string;
      assignee: string;
      dueDate?: string;
      priority?: string;
      kind?: "TASK" | "DOCUMENT_REQUEST";
      documentName?: string;
    },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "task.create", "TASK", "new");
    await this.liveMatter(matterId);
    const assignee = await this.store.get(mk(matterId), "MEMBER#" + input.assignee);
    if (!assignee || assignee.membershipStatus !== "ACTIVE") fail(400, "assignee_not_member");
    const id = newId("TASK", this.now());
    const task: Item = {
      PK: mk(matterId),
      SK: "TASK#" + id,
      type: "Task",
      taskId: id,
      matterId,
      kind: input.kind ?? "TASK",
      title: input.title,
      instructions: input.instructions,
      documentName: input.documentName,
      assignee: input.assignee,
      assigneeName: assignee!.displayName,
      createdBy: c.sub,
      createdByName: c.name,
      createdAt: this.at(),
      // A workflow date, not a statutory or court deadline.
      dueDate: input.dueDate,
      priority: input.priority ?? "NORMAL",
      status: "OPEN",
      history: [{ status: "OPEN", by: c.sub, at: this.at() }],
      GSI1PK: "ASSIGNEE#" + input.assignee,
      GSI1SK: `TASK#${matterId}#${id}`,
    };
    await this.store.write([
      { item: task, cond: { absent: true } },
      this.event(c, matterId, input.kind === "DOCUMENT_REQUEST" ? "DOCUMENT_REQUESTED" : "TASK_ASSIGNED", "SHARED", id),
      this.auditItem(c, matterId, "TASK_CREATED", "TASK", id, "SUCCESS"),
      ...(input.assignee !== c.sub ? this.notify([input.assignee], "task", matterId) : []),
    ]);
    return this.taskView(task);
  }
  private taskView(t: Item): View {
    const today = new Date(this.now()).toISOString().slice(0, 10);
    return {
      ...clean(t),
      overdue: !!t.dueDate && String(t.dueDate) < today && openTask(t.status as TaskStatus),
    };
  }
  async listTasks(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "matter.read");
    return (await this.store.query(mk(matterId), "TASK#")).map((t) => this.taskView(t));
  }
  async myTasks(c: Caller) {
    const tasks = await this.store.queryIndex("GSI1", "ASSIGNEE#" + c.sub, "TASK#");
    const out = [];
    for (const t of tasks) {
      const mem = await this.store.get(mk(String(t.matterId)), "MEMBER#" + c.sub);
      if (mem?.membershipStatus === "ACTIVE" && openTask(t.status as TaskStatus))
        out.push(this.taskView(t));
    }
    return out;
  }
  async moveTask(
    c: Caller,
    matterId: string,
    taskId: string,
    input: { status: TaskStatus; note?: string; documentIds?: string[] },
  ) {
    const mem = await this.member(c, matterId);
    const task = await this.store.get(mk(matterId), "TASK#" + taskId);
    if (!task) fail(404, "task_not_found");
    const who = taskMove(task!.status as TaskStatus, input.status);
    if (!who) fail(409, "invalid_transition", `A task cannot move from ${task!.status} to ${input.status}.`);
    const assignee = task!.assignee === c.sub && this.has(mem, "task.update.assigned");
    const reviewer = this.has(mem, "task.review");
    if ((who === "assignee" && !assignee) || (who === "reviewer" && !reviewer))
      await this.deny(c, matterId, "TASK_" + input.status, "TASK", taskId, 403, "forbidden");
    for (const d of input.documentIds ?? []) {
      const doc = await this.store.get(mk(matterId), "DOC#" + d);
      if (!doc || !this.canSeeDoc(mem, doc)) fail(400, "document_not_found");
    }
    const next: Item = {
      ...task!,
      status: input.status,
      updatedAt: this.at(),
      history: [
        ...(task!.history as unknown[]),
        { status: input.status, by: c.sub, at: this.at(), note: input.note },
      ],
      ...(input.status === "SUBMITTED"
        ? { submission: { documentIds: input.documentIds ?? [], note: input.note, at: this.at() } }
        : {}),
      ...(input.status === "COMPLETED" ? { completedAt: this.at(), completionNotes: input.note } : {}),
      ...(input.status === "NEEDS_CLARIFICATION" ? { clarification: input.note } : {}),
    };
    const notifyTo =
      input.status === "SUBMITTED" ? [String(task!.createdBy)] : [String(task!.assignee)];
    await this.store.write([
      { item: next, cond: { ver: task!.ver! } },
      this.event(c, matterId, "TASK_" + input.status, "SHARED", taskId),
      this.auditItem(c, matterId, "TASK_" + input.status, "TASK", taskId, "SUCCESS", {
        before: String(task!.status),
        after: input.status,
      }),
      ...this.notify(notifyTo.filter((u) => u !== c.sub), "taskUpdate", matterId),
    ]);
    return this.taskView(next);
  }

  // ---------- dates and reminders ----------
  private reminderWrites(matterId: string, dateId: string, date: string, dateVer: number): Write[] {
    const today = new Date(this.now()).toISOString().slice(0, 10);
    return (this.deps.reminderDays ?? [7, 3, 1])
      .map((days) => {
        const d = new Date(date + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() - days);
        return [days, d.toISOString().slice(0, 10)] as const;
      })
      .filter(([, day]) => day >= today)
      .map(([days, day]) => ({
        item: {
          PK: "REMIND#" + day,
          SK: `${matterId}#${dateId}#${days}`,
          type: "Reminder",
          matterId,
          dateId,
          dateVer,
          daysBefore: days,
        },
      }));
  }
  async addDate(
    c: Caller,
    matterId: string,
    input: {
      category: string;
      date: string;
      time?: string;
      description: string;
      source: DateSource;
      verification: "UNVERIFIED" | "LAWYER_VERIFIED";
      visibility?: Visibility;
      sourceReference?: string;
    },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "date.read");
    await this.liveMatter(matterId);
    const manager = this.has(mem, "deadline.manage");
    if (!userDateSources.includes(input.source)) fail(400, "source_not_allowed", "Rule-engine and system dates come only from the rules engine.");
    if (!manager && (input.source !== "CLIENT_PROVIDED" || input.verification !== "UNVERIFIED" || input.visibility === "TEAM"))
      fail(403, "forbidden");
    if ((input.source === "UNVERIFIED" || input.source === "CLIENT_PROVIDED") && input.verification !== "UNVERIFIED")
      fail(400, "unverified_source");
    const id = newId("DATE", this.now());
    const visibility = input.visibility ?? "SHARED";
    const item: Item = {
      PK: mk(matterId),
      SK: "DATE#" + id,
      type: "MatterDate",
      dateId: id,
      matterId,
      category: input.category,
      date: input.date,
      time: input.time,
      timeZone: "Asia/Kolkata",
      description: input.description,
      source: input.source,
      sourceReference: input.sourceReference,
      verification: input.verification,
      visibility,
      enteredBy: c.sub,
      enteredByName: c.name,
      enteredByRole: mem.role,
      createdAt: this.at(),
      status: "ACTIVE",
      reminderDays: this.deps.reminderDays ?? [7, 3, 1],
      history: [],
    };
    await this.store.write([
      { item, cond: { absent: true } },
      ...this.reminderWrites(matterId, id, input.date, 1),
      this.event(c, matterId, input.category === "HEARING" ? "HEARING_DATE_ENTERED" : "DATE_ENTERED", visibility, id),
      this.auditItem(c, matterId, "DATE_CREATED", "DATE", id, "SUCCESS", { source: input.source }),
      ...this.notify(await this.others(c, matterId, visibility), "date", matterId),
    ]);
    return clean(item);
  }
  async changeDate(
    c: Caller,
    matterId: string,
    dateId: string,
    input: { date?: string; time?: string; reason: string; cancel?: boolean },
  ) {
    const mem = await this.member(c, matterId);
    const current = await this.store.get(mk(matterId), "DATE#" + dateId);
    if (!current || !this.sees(mem, current.visibility as Visibility)) fail(404, "date_not_found");
    if (!this.has(mem, "deadline.manage") && current!.enteredBy !== c.sub)
      await this.deny(c, matterId, "DATE_CHANGE", "DATE", dateId, 403, "forbidden");
    const next: Item = {
      ...current!,
      date: input.date ?? current!.date,
      time: input.time ?? current!.time,
      status: input.cancel ? "CANCELLED" : "ACTIVE",
      updatedAt: this.at(),
      history: [
        ...(current!.history as unknown[]),
        { date: current!.date, time: current!.time, status: current!.status, changedBy: c.sub, changedAt: this.at(), reason: input.reason },
      ],
    };
    await this.store.write([
      { item: next, cond: { ver: current!.ver! } },
      ...(input.cancel ? [] : this.reminderWrites(matterId, dateId, String(next.date), current!.ver! + 1)),
      this.event(c, matterId, input.cancel ? "DATE_CANCELLED" : current!.category === "HEARING" ? "HEARING_DATE_CHANGED" : "DATE_CHANGED", current!.visibility as Visibility, dateId),
      this.auditItem(c, matterId, "DATE_CHANGED", "DATE", dateId, "SUCCESS"),
      ...this.notify(await this.others(c, matterId, current!.visibility as Visibility), "date", matterId),
    ]);
    return clean(next);
  }
  async listDates(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "date.read");
    return (await this.store.query(mk(matterId), "DATE#"))
      .filter((d) => this.sees(mem, d.visibility as Visibility))
      .map(clean);
  }
  // Daily job. Re-reads each date so moved or cancelled dates stay silent.
  async sendReminders(day = new Date(this.now()).toISOString().slice(0, 10)) {
    let sent = 0;
    for (const r of await this.store.query("REMIND#" + day, "")) {
      if (r.sentAt) continue;
      const date = await this.store.get(mk(String(r.matterId)), "DATE#" + r.dateId);
      const stale = !date || date.status !== "ACTIVE" || date.ver !== r.dateVer;
      const audience = stale
        ? []
        : (await this.activeMembers(String(r.matterId)))
            .filter((m) => this.sees(m, date!.visibility as Visibility))
            .map((m) => m.userId);
      await this.store.write([
        { item: { ...r, sentAt: this.at(), skipped: stale }, cond: { ver: r.ver! } },
        ...this.notify(audience, "reminder", String(r.matterId)),
      ]);
      if (!stale) sent++;
    }
    return { day, sent };
  }

  // ---------- appointments ----------
  async proposeAppointment(
    c: Caller,
    matterId: string,
    input: { start: string; durationMinutes: number; note?: string },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "appointment.propose", "APPOINTMENT", "new");
    await this.liveMatter(matterId);
    const id = newId("APPT", this.now());
    const appt: Item = {
      PK: mk(matterId),
      SK: "APPT#" + id,
      type: "Appointment",
      appointmentId: id,
      matterId,
      status: "PROPOSED",
      start: input.start,
      durationMinutes: input.durationMinutes,
      note: input.note,
      proposedBy: c.sub,
      createdAt: this.at(),
      history: [{ action: "PROPOSED", start: input.start, by: c.sub, at: this.at() }],
    };
    await this.store.write([
      { item: appt, cond: { absent: true } },
      this.event(c, matterId, "APPOINTMENT_PROPOSED", "SHARED", id),
      this.auditItem(c, matterId, "APPOINTMENT_PROPOSED", "APPOINTMENT", id, "SUCCESS"),
      ...this.notify(await this.others(c, matterId), "appointment", matterId),
    ]);
    return clean(appt);
  }
  async respondAppointment(
    c: Caller,
    matterId: string,
    appointmentId: string,
    input: { action: "ACCEPT" | "COUNTER" | "CANCEL"; start?: string },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "appointment.respond", "APPOINTMENT", appointmentId);
    const appt = await this.store.get(mk(matterId), "APPT#" + appointmentId);
    if (!appt) fail(404, "appointment_not_found");
    const waiting = appt!.status === "PROPOSED" || appt!.status === "COUNTER_PROPOSED";
    let patch: Record<string, unknown>;
    if (input.action === "ACCEPT") {
      if (!waiting) fail(409, "invalid_transition");
      if (appt!.proposedBy === c.sub) fail(409, "the_other_party_must_accept");
      patch = { status: "CONFIRMED", confirmedAt: this.at(), confirmedBy: c.sub };
    } else if (input.action === "COUNTER") {
      if (!waiting && appt!.status !== "CONFIRMED") fail(409, "invalid_transition");
      if (!input.start) fail(400, "start_required");
      patch = { status: "COUNTER_PROPOSED", start: input.start, proposedBy: c.sub };
    } else {
      if (appt!.status === "CANCELLED") fail(409, "invalid_transition");
      patch = { status: "CANCELLED", cancelledAt: this.at(), cancelledBy: c.sub };
    }
    const next: Item = {
      ...appt!,
      ...patch,
      history: [
        ...(appt!.history as unknown[]),
        { action: input.action, start: (patch.start as string) ?? appt!.start, previousStart: appt!.start, by: c.sub, at: this.at() },
      ],
    };
    await this.store.write([
      { item: next, cond: { ver: appt!.ver! } },
      this.event(c, matterId, "APPOINTMENT_" + next.status, "SHARED", appointmentId),
      this.auditItem(c, matterId, "APPOINTMENT_" + input.action, "APPOINTMENT", appointmentId, "SUCCESS"),
      ...this.notify(
        input.action === "ACCEPT"
          ? [...(await this.others(c, matterId)), c.sub]
          : await this.others(c, matterId),
        "appointment",
        matterId,
      ),
    ]);
    return clean(next);
  }
  async listAppointments(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "matter.read");
    return (await this.store.query(mk(matterId), "APPT#")).map(clean);
  }

  // ---------- drafts ----------
  private draftView(mem: Membership, draft: Item, versions: Item[], comments: Item[]): View {
    const lawyer = this.has(mem, "draft.create");
    const visible = versions.filter((v) => lawyer || v.shared);
    const ids = new Set(visible.map((v) => v.version));
    const base = clean(draft);
    return {
      ...base,
      // A client sees only released versions and a neutral status for work in progress.
      status:
        lawyer ||
        !["DRAFT", "INTERNAL_REVIEW"].includes(String(draft.status))
          ? draft.status
          : "REVISION_IN_PROGRESS",
      latestVersion: lawyer ? draft.latestVersion : undefined,
      versions: visible.map(clean),
      comments: comments.filter((x) => ids.has(x.version)).map(clean),
    };
  }
  async createDraft(c: Caller, matterId: string, input: { title: string; body: string }) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "draft.create", "DRAFT", "new");
    await this.liveMatter(matterId);
    const id = newId("DRAFT", this.now());
    const draft: Item = {
      PK: mk(matterId),
      SK: "DRAFT#" + id,
      type: "Draft",
      draftId: id,
      matterId,
      title: input.title,
      status: "DRAFT",
      latestVersion: 1,
      createdBy: c.sub,
      createdAt: this.at(),
    };
    const version: Item = {
      PK: mk(matterId),
      SK: `DRAFTV#${id}#${pad(1)}`,
      type: "DraftVersion",
      draftId: id,
      version: 1,
      body: input.body,
      createdBy: c.sub,
      createdAt: this.at(),
      shared: false,
      final: false,
    };
    await this.store.write([
      { item: draft, cond: { absent: true } },
      { item: version, cond: { absent: true } },
      this.event(c, matterId, "DRAFT_PREPARED", "TEAM", id),
      this.auditItem(c, matterId, "DRAFT_CREATED", "DRAFT", id, "SUCCESS"),
    ]);
    return this.draftView(mem, draft, [version], []);
  }
  private async draftParts(matterId: string, draftId: string) {
    const draft = await this.store.get(mk(matterId), "DRAFT#" + draftId);
    if (!draft) fail(404, "draft_not_found");
    const [versions, comments] = await Promise.all([
      this.store.query(mk(matterId), `DRAFTV#${draftId}#`),
      this.store.query(mk(matterId), `DCOMM#${draftId}#`),
    ]);
    return { draft: draft!, versions, comments };
  }
  async listDrafts(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "matter.read");
    const drafts = await this.store.query(mk(matterId), "DRAFT#");
    const out = [];
    for (const d of drafts) {
      const parts = await this.draftParts(matterId, String(d.draftId));
      const view = this.draftView(mem, parts.draft, parts.versions, parts.comments);
      if (this.has(mem, "draft.create") || view.versions.length) out.push(view);
    }
    return out;
  }
  async getDraft(c: Caller, matterId: string, draftId: string) {
    const mem = await this.member(c, matterId);
    const parts = await this.draftParts(matterId, draftId);
    const view = this.draftView(mem, parts.draft, parts.versions, parts.comments);
    if (!this.has(mem, "draft.create") && !view.versions.length)
      return this.deny(c, matterId, "DRAFT_READ", "DRAFT", draftId, 404, "draft_not_found");
    return view;
  }
  async reviseDraft(c: Caller, matterId: string, draftId: string, body: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "draft.create", "DRAFT", draftId);
    const { draft, versions, comments } = await this.draftParts(matterId, draftId);
    if (["LAWYER_FINALISED", "ARCHIVED"].includes(String(draft.status))) fail(409, "draft_finalised");
    const n = Number(draft.latestVersion) + 1;
    const version: Item = {
      PK: mk(matterId),
      SK: `DRAFTV#${draftId}#${pad(n)}`,
      type: "DraftVersion",
      draftId,
      version: n,
      body,
      createdBy: c.sub,
      createdAt: this.at(),
      shared: false,
      final: false,
    };
    const next = { ...draft, latestVersion: n, status: "DRAFT", updatedAt: this.at() };
    await this.store.write([
      { item: next, cond: { ver: draft.ver! } },
      { item: version, cond: { absent: true } },
      this.event(c, matterId, "DRAFT_REVISED", "TEAM", draftId),
      this.auditItem(c, matterId, "DRAFT_REVISED", "DRAFT", draftId, "SUCCESS", { version: String(n) }),
    ]);
    return this.draftView(mem, next, [...versions, version], comments);
  }
  async moveDraft(
    c: Caller,
    matterId: string,
    draftId: string,
    input: { action: "REVIEW" | "SHARE" | "FINALISE" | "ARCHIVE"; version?: number },
  ) {
    const mem = await this.member(c, matterId);
    const perm = { REVIEW: "draft.create", SHARE: "draft.share", FINALISE: "draft.finalise", ARCHIVE: "draft.finalise" }[input.action];
    await this.need(c, mem, perm, "DRAFT", draftId);
    const { draft, versions, comments } = await this.draftParts(matterId, draftId);
    const status = draft.status as DraftStatus;
    const version = input.version ?? Number(draft.latestVersion);
    const target = versions.find((v) => v.version === version);
    if (!target) fail(404, "version_not_found");
    const allowed: Record<string, DraftStatus[]> = {
      REVIEW: ["DRAFT"],
      SHARE: ["DRAFT", "INTERNAL_REVIEW", "CLIENT_COMMENTED", "CLIENT_APPROVED"],
      FINALISE: ["DRAFT", "INTERNAL_REVIEW", "SHARED_FOR_CLIENT_REVIEW", "CLIENT_COMMENTED", "CLIENT_APPROVED"],
      ARCHIVE: ["LAWYER_FINALISED"],
    };
    if (!allowed[input.action].includes(status)) fail(409, "invalid_transition", `Cannot ${input.action.toLowerCase()} a draft in ${status}.`);
    const nextStatus: DraftStatus = {
      REVIEW: "INTERNAL_REVIEW",
      SHARE: "SHARED_FOR_CLIENT_REVIEW",
      FINALISE: "LAWYER_FINALISED",
      ARCHIVE: "ARCHIVED",
    }[input.action] as DraftStatus;
    const writes: Write[] = [];
    let changed = target!;
    if (input.action === "SHARE" || input.action === "FINALISE") {
      changed = {
        ...target!,
        shared: true,
        sharedAt: target!.sharedAt ?? this.at(),
        ...(input.action === "FINALISE" ? { final: true, finalisedAt: this.at() } : {}),
      };
      writes.push({ item: changed, cond: { ver: target!.ver! } });
    }
    const next = {
      ...draft,
      status: nextStatus,
      updatedAt: this.at(),
      ...(input.action === "SHARE" ? { sharedVersion: version } : {}),
      ...(input.action === "FINALISE" ? { finalVersion: version, sharedVersion: version } : {}),
    };
    const shared = input.action === "SHARE" || input.action === "FINALISE";
    writes.push(
      { item: next, cond: { ver: draft.ver! } },
      this.event(c, matterId, { REVIEW: "DRAFT_INTERNAL_REVIEW", SHARE: "DRAFT_SHARED", FINALISE: "FINAL_DOCUMENT_ISSUED", ARCHIVE: "DRAFT_ARCHIVED" }[input.action], shared ? "SHARED" : "TEAM", draftId),
      this.auditItem(c, matterId, "DRAFT_" + input.action, "DRAFT", draftId, "SUCCESS", { version: String(version) }),
      ...(shared ? this.notify(await this.others(c, matterId), "draft", matterId) : []),
    );
    await this.store.write(writes);
    return this.draftView(mem, next, versions.map((v) => (v.version === version ? changed : v)), comments);
  }
  async commentDraft(
    c: Caller,
    matterId: string,
    draftId: string,
    input: { version: number; text?: string; approve?: boolean },
  ) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "draft.comment", "DRAFT", draftId);
    const { draft, versions, comments } = await this.draftParts(matterId, draftId);
    if (!["SHARED_FOR_CLIENT_REVIEW", "CLIENT_COMMENTED"].includes(String(draft.status)))
      fail(409, "draft_not_open_for_review");
    if (draft.sharedVersion !== input.version) fail(409, "comment_on_current_shared_version");
    if (!input.approve && !input.text) fail(400, "comment_required");
    const id = newId("DCOM", this.now());
    const comment: Item = {
      PK: mk(matterId),
      SK: `DCOMM#${draftId}#${pad(input.version)}#${id}`,
      type: "DraftComment",
      commentId: id,
      draftId,
      version: input.version,
      text: input.text,
      kind: input.approve ? "APPROVAL" : "COMMENT",
      // An in-app acknowledgement, not a signature or execution of a document.
      approvalMeaning: input.approve ? "The client confirmed the facts in this version are accurate. This is not a signature." : undefined,
      authorId: c.sub,
      authorName: c.name,
      createdAt: this.at(),
    };
    const status = input.approve ? "CLIENT_APPROVED" : "CLIENT_COMMENTED";
    const next = { ...draft, status, updatedAt: this.at() };
    await this.store.write([
      { item: comment, cond: { absent: true } },
      { item: next, cond: { ver: draft.ver! } },
      this.event(c, matterId, input.approve ? "CLIENT_APPROVAL_RECORDED" : "DRAFT_CLIENT_COMMENTED", "SHARED", draftId),
      this.auditItem(c, matterId, "DRAFT_" + status, "DRAFT", draftId, "SUCCESS", { version: String(input.version) }),
      ...this.notify(await this.others(c, matterId, "TEAM"), "draftComment", matterId),
    ]);
    return this.draftView(mem, next, versions, [...comments, comment]);
  }

  // ---------- timeline and audit ----------
  async timeline(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "timeline.read");
    return (await this.store.query(mk(matterId), "EVT#"))
      .filter((e) => this.sees(mem, e.visibility as Visibility))
      .map(clean);
  }
  async audit(c: Caller, matterId: string) {
    const mem = await this.member(c, matterId);
    await this.need(c, mem, "audit.read");
    return (await this.store.query(mk(matterId), "AUDIT#", { newest: true, limit: 200 })).map(clean);
  }
}
