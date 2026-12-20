// QA scenarios from "NyayPath Bridge Client–Lawyer Interaction Testing Scenarios"
// (TC-01 to TC-37) run against the real service, routed through the HTTP
// adapter where authorisation bypass is the point of the test.
import { beforeEach, describe, expect, it } from "vitest";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { Bridge, ApiError, type Caller, type View } from "../infra/bridge/service";
import { DynamoStore, MemoryStore } from "../infra/bridge/store";
import { route } from "../infra/bridge/http";
import { sniff } from "../infra/bridge/model";

const ravi: Caller = { sub: "11111111-1111-4111-8111-111111111111", email: "ravi.kumar@nyaypath.test", name: "Ravi Kumar", lawyer: false, requestId: "t" };
const priya: Caller = { sub: "22222222-2222-4222-8222-222222222222", email: "priya.sharma@nyaypath.test", name: "Adv. Priya Sharma", lawyer: true, requestId: "t" };
const userB: Caller = { sub: "33333333-3333-4333-8333-333333333333", email: "user.b@nyaypath.test", name: "User B", lawyer: false, requestId: "t" };
const pdf = new TextEncoder().encode("%PDF-1.7 fictional invoice");

let store: MemoryStore, bridge: Bridge, clock: number, signed: string[];
function setup(inviteMinutes = 4320) {
  store = new MemoryStore();
  clock = Date.parse("2026-12-20T05:00:00Z");
  signed = [];
  bridge = new Bridge({
    store,
    now: () => clock++,
    inviteMinutes,
    files: {
      presignPut: async (key) => (signed.push(key), "https://upload.example/" + key),
      presignGet: async (key) => "https://download.example/" + key,
    },
  });
}
const code = async (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e) => (e instanceof ApiError ? e.status + ":" + e.code : String(e)),
  );
async function linked() {
  const matter = await bridge.createMatter(ravi, { title: "Consumer Refund Dispute", description: "Heater refund refused", matterType: "CONSUMER_DISPUTE" });
  const m = String(matter.matterId);
  const inv = await bridge.invite(ravi, m, { email: priya.email });
  await bridge.respondInvitation(priya, { code: inv.code }, true);
  return m;
}
async function upload(c: Caller, m: string, extra: Record<string, unknown> = {}, bytes = pdf) {
  const s = await bridge.requestUpload(c, m, { filename: "purchase_invoice.pdf", mimeType: "application/pdf", size: bytes.length, category: "RECEIPT", ...extra } as never);
  const result = await bridge.fileArrived(signed.at(-1)!, { size: bytes.length, head: bytes, sha256: "abc" });
  return { ...s, result };
}
function http(c: Caller | null, method: string, path: string, body?: unknown) {
  return route(bridge, {
    rawPath: path,
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: {
      requestId: "r",
      http: { method },
      authorizer: c ? { jwt: { claims: { sub: c.sub, email: c.email, name: c.name, "cognito:groups": c.lawyer ? "[lawyer]" : "" } } } : undefined,
    },
  } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer);
}

beforeEach(() => setup());

describe("Level 1 — linking and first messages", () => {
  it("TC-01 creates a PENDING_LINK matter on the client's dashboard", async () => {
    const m = await bridge.createMatter(ravi, { title: "Consumer Refund Dispute", matterType: "CONSUMER_DISPUTE" });
    expect(m.matterId).toMatch(/^MAT-/);
    expect(m.status).toBe("PENDING_LINK");
    expect((await bridge.myMatters(ravi)).map((x) => x.matterId)).toEqual([m.matterId]);
  });
  it("TC-02/03/04 invites, previews without access, then accepts and activates", async () => {
    const m = String((await bridge.createMatter(ravi, { title: "Consumer Refund Dispute", matterType: "CONSUMER_DISPUTE" })).matterId);
    await bridge.me(priya);
    const inv = await bridge.invite(ravi, m, { email: priya.email });
    expect(inv.status).toBe("SENT");
    expect(Date.parse(String(inv.expiresAt))).toBeGreaterThan(clock);
    expect((await bridge.notifications(priya))[0].kind).toBe("invitation");
    const mine = await bridge.myInvitations(priya);
    expect(mine[0].matter?.title).toBe("Consumer Refund Dispute");
    expect(await code(bridge.listMessages(priya, m))).toBe("404:matter_not_found");
    expect(await bridge.respondInvitation(priya, { matterId: m, invitationId: String(inv.invitationId) }, true)).toMatchObject({ status: "ACCEPTED" });
    const o = await bridge.overview(priya, m);
    expect(o.matter.status).toBe("ACTIVE");
    expect(o.me.role).toBe("LAWYER");
    expect((await bridge.overview(ravi, m)).members).toHaveLength(2);
  });
  it("TC-05/06/07 keeps one ordered history with replies, sender and time", async () => {
    const m = await linked();
    const hello = await bridge.sendMessage(priya, m, { body: "Hello Ravi, could you please share the purchase invoice?" });
    await bridge.sendMessage(ravi, m, { body: "Sure, I will upload the invoice shortly." });
    const second = await bridge.sendMessage(ravi, m, { body: "Second" });
    await bridge.sendMessage(ravi, m, { body: "Third" });
    await bridge.sendMessage(priya, m, { body: "Re: second", replyTo: String(second.messageId) });
    const a = await bridge.listMessages(ravi, m), b = await bridge.listMessages(priya, m);
    expect(a.map((x) => x.messageId)).toEqual(b.map((x) => x.messageId));
    expect(a.map((x) => x.body)).toEqual(["Hello Ravi, could you please share the purchase invoice?", "Sure, I will upload the invoice shortly.", "Second", "Third", "Re: second"]);
    expect(a[4].replyTo).toBe(second.messageId);
    expect(a[0]).toMatchObject({ senderName: "Adv. Priya Sharma", senderRole: "LAWYER" });
    expect(a[0].createdAt).toBeTruthy();
    expect(hello).not.toHaveProperty("recipients");
  });
});

describe("Level 2 — delivery, attention and scoping", () => {
  it("TC-08 moves SENT → DELIVERED → READ from the sender's view", async () => {
    const m = await linked();
    const msg = await bridge.sendMessage(priya, m, { body: "Update" });
    expect(msg.status).toBe("SENT");
    expect((await bridge.listMessages(priya, m))[0].status).toBe("SENT");
    await bridge.listMessages(ravi, m);
    expect((await bridge.listMessages(priya, m))[0].status).toBe("DELIVERED");
    await bridge.readMessages(ravi, m, String(msg.messageId));
    expect((await bridge.listMessages(priya, m))[0].status).toBe("READ");
  });
  it("TC-09 flags a message needing a response; clients cannot set the flag", async () => {
    const m = await linked();
    const ask = await bridge.sendMessage(priya, m, { body: "Please share the invoice", requiresResponse: true });
    expect((await bridge.overview(ravi, m)).pending.responses.map((x) => x.messageId)).toEqual([ask.messageId]);
    expect(await code(bridge.sendMessage(ravi, m, { body: "x", requiresResponse: true }))).toBe("403:forbidden");
    await bridge.sendMessage(ravi, m, { body: "Attached", replyTo: String(ask.messageId) });
    expect((await bridge.overview(ravi, m)).pending.responses).toEqual([]);
  });
  it("TC-10 attaches a validated shared document; strangers cannot fetch it", async () => {
    const m = await linked();
    const doc = await upload(ravi, m);
    expect(doc.result).toBe("AVAILABLE");
    const msg = await bridge.sendMessage(ravi, m, { body: "Please find the invoice attached.", attachments: [String(doc.documentId)] });
    expect(msg.attachments).toEqual([{ documentId: doc.documentId, filename: "purchase_invoice.pdf" }]);
    const meta = await bridge.getDocument(priya, m, String(doc.documentId));
    expect(meta).toMatchObject({ uploaderName: "Ravi Kumar", originalFilename: "purchase_invoice.pdf" });
    expect(meta.versions[0]).toMatchObject({ checksum: "sha256:abc", detectedType: "application/pdf" });
    expect(meta.versions[0]).not.toHaveProperty("objectKey");
    expect((await bridge.downloadUrl(priya, m, String(doc.documentId), 1)).url).toContain(String(doc.documentId));
    expect(await code(bridge.downloadUrl(userB, m, String(doc.documentId), 1))).toBe("404:matter_not_found");
  });
  it("TC-11 scopes messages to their matter", async () => {
    const refund = await linked();
    const rental = String((await bridge.createMatter(ravi, { title: "Rental Deposit", matterType: "TENANCY" })).matterId);
    expect(await code(bridge.sendMessage(ravi, rental, { body: "Deposit" }))).toBe("409:matter_not_active");
    await bridge.sendMessage(ravi, refund, { body: "Refund only" });
    expect(await code(bridge.listMessages(priya, rental))).toBe("404:matter_not_found");
    expect((await bridge.listMessages(priya, refund)).map((x) => x.body)).toEqual(["Refund only"]);
    expect((await bridge.myMatters(priya)).map((x) => x.title)).toEqual(["Consumer Refund Dispute"]);
  });
});

describe("Level 3 — document requests", () => {
  it("TC-12/13/14 request → SUBMITTED (not completed) → lawyer COMPLETED", async () => {
    const m = await linked();
    const task = await bridge.createTask(priya, m, { title: "Purchase Invoice", instructions: "Please upload the original purchase invoice.", assignee: ravi.sub, kind: "DOCUMENT_REQUEST", documentName: "Purchase Invoice" });
    expect((await bridge.notifications(ravi)).some((n) => n.kind === "task")).toBe(true);
    expect((await bridge.overview(ravi, m)).pending.tasks.map((t) => t.taskId)).toEqual([task.taskId]);
    expect((await bridge.myTasks(ravi)).map((t) => t.matterId)).toEqual([m]);
    const doc = await upload(ravi, m);
    const submitted = await bridge.moveTask(ravi, m, String(task.taskId), { status: "SUBMITTED", documentIds: [String(doc.documentId)] });
    expect(submitted.status).toBe("SUBMITTED");
    expect(await code(bridge.moveTask(ravi, m, String(task.taskId), { status: "COMPLETED" }))).toBe("403:forbidden");
    const done = await bridge.moveTask(priya, m, String(task.taskId), { status: "COMPLETED" });
    expect(done.status).toBe("COMPLETED");
    expect((await bridge.timeline(ravi, m)).some((e) => e.eventType === "TASK_COMPLETED")).toBe(true);
  });
  it("TC-15 asks for clarification and keeps the earlier upload as version 1", async () => {
    const m = await linked();
    const task = await bridge.createTask(priya, m, { title: "Invoice", assignee: ravi.sub, kind: "DOCUMENT_REQUEST" });
    const first = await upload(ravi, m);
    await bridge.moveTask(ravi, m, String(task.taskId), { status: "SUBMITTED", documentIds: [String(first.documentId)] });
    const unclear = await bridge.moveTask(priya, m, String(task.taskId), { status: "NEEDS_CLARIFICATION", note: "Please upload a clearer copy" });
    expect(unclear.status).toBe("NEEDS_CLARIFICATION");
    const second = await upload(ravi, m, { documentId: first.documentId });
    expect(second.version).toBe(2);
    await bridge.moveTask(ravi, m, String(task.taskId), { status: "SUBMITTED", documentIds: [String(first.documentId)] });
    const doc = await bridge.getDocument(priya, m, String(first.documentId));
    expect(doc.versions.map((v: View) => [v.version, v.status])).toEqual([[1, "AVAILABLE"], [2, "AVAILABLE"]]);
    expect(doc.currentVersion).toBe(2);
  });
  it("rejects a file whose bytes do not match its declared type", async () => {
    const m = await linked();
    const fake = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0]);
    expect((await upload(ravi, m, {}, fake)).result).toBe("REJECTED");
    expect(sniff(pdf)).toBe("application/pdf");
    expect(await code(bridge.requestUpload(ravi, m, { filename: "run.exe", mimeType: "application/x-msdownload", size: 10, category: "OTHER" }))).toBe("400:file_type_not_allowed");
  });
});

describe("Level 4 — privacy boundaries", () => {
  it("TC-16/18 hides private notes from the client, including by ID through the API", async () => {
    const m = await linked();
    const note = await bridge.createNote(priya, m, { content: "Review whether the available evidence sufficiently supports the client's refund claim." });
    expect(note.visibility).toBe("LAWYER_PRIVATE");
    expect((await bridge.listNotes(priya, m)).length).toBe(1);
    expect(await bridge.listNotes(ravi, m)).toEqual([]);
    const res = await http(ravi, "GET", `/matters/${m}/notes/${note.noteId}`);
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain("evidence");
    expect((await bridge.audit(priya, m)).some((a) => a.action === "NOTE_READ" && a.outcome === "DENIED")).toBe(true);
    expect((await bridge.timeline(ravi, m)).some((e) => e.eventType === "PRIVATE_NOTE_CREATED")).toBe(false);
  });
  it("TC-17 publishes a shared finding only with confirmation and audits it", async () => {
    const m = await linked();
    const content = "Please provide the original purchase invoice for further review.";
    expect(await code(bridge.createNote(priya, m, { content, visibility: "SHARED_WITH_CLIENT" }))).toBe("400:confirmation_required");
    const f = await bridge.createNote(priya, m, { content, visibility: "SHARED_WITH_CLIENT", confirm: true });
    expect((await bridge.listNotes(ravi, m)).map((n) => n.noteId)).toEqual([f.noteId]);
    expect((await bridge.audit(priya, m)).some((a) => a.action === "FINDING_PUBLISHED")).toBe(true);
    const draft = await bridge.createNote(priya, m, { content: "Private first" });
    await bridge.publishNote(priya, m, String(draft.noteId), true);
    expect((await bridge.getNote(ravi, m, String(draft.noteId))).visibility).toBe("SHARED_WITH_CLIENT");
  });
  it("TC-19 rejects client attempts to create or publish findings at the API", async () => {
    const m = await linked();
    const post = await http(ravi, "POST", `/matters/${m}/notes`, { content: "I win", visibility: "SHARED_WITH_CLIENT", confirm: true });
    expect(post.statusCode).toBe(403);
    const n = await bridge.createNote(priya, m, { content: "private" });
    expect((await http(ravi, "POST", `/matters/${m}/notes/${n.noteId}/publish`, { confirm: true })).statusCode).toBe(403);
    expect((await http(ravi, "POST", `/matters/${m}/notes`, { content: "x", authorId: priya.sub })).statusCode).toBe(400);
  });
  it("TC-20 keeps lawyer uploads private until explicitly shared", async () => {
    const m = await linked();
    const research = await upload(priya, m, { filename: "research.pdf", category: "RESEARCH" });
    expect(research.visibility).toBe("LAWYER_PRIVATE");
    expect(await bridge.listDocuments(ravi, m)).toEqual([]);
    expect(await code(bridge.getDocument(ravi, m, String(research.documentId)))).toBe("404:document_not_found");
    expect(await code(bridge.downloadUrl(ravi, m, String(research.documentId), 1))).toBe("404:document_not_found");
    expect(await code(bridge.requestUpload(ravi, m, { filename: "a.pdf", mimeType: "application/pdf", size: 9, category: "OTHER", visibility: "LAWYER_PRIVATE" }))).toBe("403:forbidden");
    await bridge.shareDocument(priya, m, String(research.documentId));
    expect((await bridge.listDocuments(ravi, m)).length).toBe(1);
  });
});

describe("Level 5 — tasks, appointments and dates", () => {
  it("TC-21/22 assigns an OPEN task and walks IN_PROGRESS → SUBMITTED", async () => {
    const m = await linked();
    const t = await bridge.createTask(priya, m, { title: "Submit bank transaction statement", assignee: ravi.sub, dueDate: "2026-12-30" });
    expect(t.status).toBe("OPEN");
    expect((await bridge.moveTask(ravi, m, String(t.taskId), { status: "IN_PROGRESS" })).status).toBe("IN_PROGRESS");
    const doc = await upload(ravi, m, { filename: "statement.pdf" });
    const s = await bridge.moveTask(ravi, m, String(t.taskId), { status: "SUBMITTED", documentIds: [String(doc.documentId)] });
    expect((s.history as { status: string }[]).map((h) => h.status)).toEqual(["OPEN", "IN_PROGRESS", "SUBMITTED"]);
    expect((await bridge.notifications(priya)).some((n) => n.kind === "taskUpdate")).toBe(true);
    expect((await bridge.overview(priya, m)).pending.toReview.map((x) => x.taskId)).toEqual([t.taskId]);
  });
  it("TC-23/24 confirms an appointment and keeps the earlier time in history", async () => {
    const m = await linked();
    const a = await bridge.proposeAppointment(priya, m, { start: "2026-12-22T10:00:00+05:30", durationMinutes: 30 });
    expect(await code(bridge.respondAppointment(priya, m, String(a.appointmentId), { action: "ACCEPT" }))).toBe("409:the_other_party_must_accept");
    const counter = await bridge.respondAppointment(ravi, m, String(a.appointmentId), { action: "COUNTER", start: "2026-12-23T16:00:00+05:30" });
    expect(counter.status).toBe("COUNTER_PROPOSED");
    const ok = await bridge.respondAppointment(priya, m, String(a.appointmentId), { action: "ACCEPT" });
    expect(ok).toMatchObject({ status: "CONFIRMED", start: "2026-12-23T16:00:00+05:30" });
    expect((ok.history as { start: string }[])[0].start).toBe("2026-12-22T10:00:00+05:30");
    expect((await bridge.listAppointments(ravi, m))[0].start).toBe("2026-12-23T16:00:00+05:30");
    expect((await bridge.notifications(ravi)).some((n) => n.kind === "appointment")).toBe(true);
  });
  it("TC-25 stores a lawyer-entered hearing date as unverified with reminders that re-check", async () => {
    const m = await linked();
    expect(await code(bridge.addDate(priya, m, { category: "HEARING", date: "2026-12-30", description: "x", source: "RULE_ENGINE_VERIFIED", verification: "LAWYER_VERIFIED" }))).toBe("400:source_not_allowed");
    const d = await bridge.addDate(priya, m, { category: "HEARING", date: "2026-12-30", description: "First hearing", source: "COURT_DOCUMENT", verification: "UNVERIFIED", sourceReference: "Notice of hearing p.1" });
    expect(d).toMatchObject({ source: "COURT_DOCUMENT", verification: "UNVERIFIED", enteredByRole: "LAWYER" });
    expect((await bridge.listDates(ravi, m)).length).toBe(1);
    expect((await bridge.sendReminders("2026-12-23")).sent).toBe(1);
    await bridge.changeDate(priya, m, String(d.dateId), { date: "2027-01-05", reason: "Adjourned" });
    expect((await bridge.sendReminders("2026-12-27")).sent).toBe(0);
    expect((await bridge.sendReminders("2027-01-04")).sent).toBe(1);
    expect(((await bridge.listDates(ravi, m))[0].history as { date: string }[])[0].date).toBe("2026-12-30");
    expect(await code(bridge.addDate(ravi, m, { category: "HEARING", date: "2026-12-30", description: "x", source: "LAWYER_CONFIRMED", verification: "UNVERIFIED" }))).toBe("403:forbidden");
  });
});

describe("Level 6 — drafts", () => {
  it("TC-26 → TC-30 keeps internal drafts private and versions traceable", async () => {
    const m = await linked();
    const d = await bridge.createDraft(priya, m, { title: "Reply to legal notice", body: "Purchase date: 1 Nov 2026" });
    const id = String(d.draftId);
    expect(d.status).toBe("DRAFT");
    expect(await bridge.listDrafts(ravi, m)).toEqual([]);
    expect(await code(bridge.getDraft(ravi, m, id))).toBe("404:draft_not_found");
    await bridge.moveDraft(priya, m, id, { action: "REVIEW" });
    const shared = await bridge.moveDraft(priya, m, id, { action: "SHARE", version: 1 });
    expect(shared.status).toBe("SHARED_FOR_CLIENT_REVIEW");
    const commented = await bridge.commentDraft(ravi, m, id, { version: 1, text: "Please correct the purchase date." });
    expect(commented.status).toBe("CLIENT_COMMENTED");
    expect((await bridge.notifications(priya)).some((n) => n.kind === "draftComment")).toBe(true);
    await bridge.reviseDraft(priya, m, id, "Purchase date: 3 Nov 2026");
    expect((await bridge.getDraft(ravi, m, id)).versions.map((v: View) => v.version)).toEqual([1]);
    expect((await bridge.getDraft(ravi, m, id)).status).toBe("REVISION_IN_PROGRESS");
    await bridge.moveDraft(priya, m, id, { action: "SHARE", version: 2 });
    const seen = await bridge.getDraft(ravi, m, id);
    expect(seen.versions.map((v: View) => v.version)).toEqual([1, 2]);
    expect(seen.comments[0].version).toBe(1);
    expect(await code(bridge.commentDraft(ravi, m, id, { version: 1, text: "old" }))).toBe("409:comment_on_current_shared_version");
    const approved = await bridge.commentDraft(ravi, m, id, { version: 2, approve: true });
    expect(approved.status).toBe("CLIENT_APPROVED");
    expect(String(approved.comments.at(-1)!.approvalMeaning)).toContain("not a signature");
    const final = await bridge.moveDraft(priya, m, id, { action: "FINALISE", version: 2 });
    expect(final.status).toBe("LAWYER_FINALISED");
    expect(final.versions.find((v: View) => v.version === 2)).toMatchObject({ final: true });
    expect(await code(bridge.reviseDraft(priya, m, id, "late"))).toBe("409:draft_finalised");
    expect(await code(bridge.moveDraft(ravi, m, id, { action: "FINALISE" }))).toBe("403:forbidden");
  });
});

describe("Level 7 — security and failure", () => {
  it("TC-31 expires invitations without granting access", async () => {
    setup(1);
    const m = String((await bridge.createMatter(ravi, { title: "Refund", matterType: "CONSUMER_DISPUTE" })).matterId);
    const inv = await bridge.invite(ravi, m, {});
    clock += 2 * 60000;
    expect(await code(bridge.respondInvitation(priya, { code: inv.code }, true))).toBe("409:invitation_expired");
    expect((await bridge.matterInvitations(ravi, m))[0].status).toBe("EXPIRED");
    expect(await code(bridge.overview(priya, m))).toBe("404:matter_not_found");
  });
  it("TC-32 refuses a revoked invitation", async () => {
    const m = String((await bridge.createMatter(priya, { title: "Refund", matterType: "CONSUMER_DISPUTE" })).matterId);
    const inv = await bridge.invite(priya, m, { email: ravi.email });
    await bridge.revokeInvitation(priya, m, String(inv.invitationId));
    expect(await code(bridge.respondInvitation(ravi, { code: inv.code }, true))).toBe("409:invitation_revoked");
    expect(await code(bridge.listMessages(ravi, m))).toBe("404:matter_not_found");
  });
  it("TC-33 blocks a revoked lawyer immediately, including download links", async () => {
    const m = await linked();
    const doc = await upload(ravi, m);
    await bridge.revokeMember(ravi, m, priya.sub);
    expect(await code(bridge.overview(priya, m))).toBe("404:matter_not_found");
    expect(await code(bridge.downloadUrl(priya, m, String(doc.documentId), 1))).toBe("404:matter_not_found");
    expect(await bridge.myMatters(priya)).toEqual([]);
    expect((await bridge.timeline(ravi, m)).some((e) => e.eventType === "MEMBER_REVOKED")).toBe(true);
  });
  it("TC-34 rejects every request from an unrelated user", async () => {
    const m = await linked();
    for (const path of ["", "/messages", "/documents", "/tasks", "/notes", "/timeline", "/drafts", "/dates", "/audit"])
      expect((await http(userB, "GET", `/matters/${m}${path}`)).statusCode).toBe(404);
    expect((await http(userB, "POST", `/matters/${m}/messages`, { body: "hi" })).statusCode).toBe(404);
    expect((await http(null, "GET", "/matters")).statusCode).toBe(401);
  });
  it("TC-35 keeps notification text neutral", async () => {
    const m = await linked();
    await bridge.sendMessage(priya, m, { body: "Your refund claim of ₹18,500 looks weak" });
    await bridge.createNote(priya, m, { content: "Strategy: settle at ₹9,000", visibility: "SHARED_WITH_CLIENT", confirm: true });
    const all = JSON.stringify(await bridge.notifications(ravi));
    expect(all).not.toMatch(/18,500|9,000|refund|Consumer|Priya/i);
    expect(all).toContain("Sign in");
  });
  it("TC-36 serves missed messages through the normal API without duplicates", async () => {
    const m = await linked();
    const first = await bridge.sendMessage(ravi, m, { body: "one" });
    await bridge.listMessages(priya, m);
    await bridge.sendMessage(ravi, m, { body: "two" });
    const after = await bridge.listMessages(priya, m, String(first.messageId));
    expect(after.map((x) => x.body)).toEqual(["two"]);
    expect((await bridge.listMessages(priya, m)).map((x) => x.body)).toEqual(["one", "two"]);
  });
});

describe("Level 8 — TC-37 full journey", () => {
  it("runs the client–lawyer journey end to end with correct states and boundaries", async () => {
    const m = await linked();
    await bridge.sendMessage(priya, m, { body: "Hello Ravi" });
    await bridge.sendMessage(ravi, m, { body: "Hello Advocate" });
    const invoice = await bridge.createTask(priya, m, { title: "Purchase invoice", assignee: ravi.sub, kind: "DOCUMENT_REQUEST" });
    const receipt = await bridge.createTask(priya, m, { title: "Payment receipt", assignee: ravi.sub, kind: "DOCUMENT_REQUEST" });
    for (const t of [invoice, receipt]) {
      const d = await upload(ravi, m);
      await bridge.moveTask(ravi, m, String(t.taskId), { status: "SUBMITTED", documentIds: [String(d.documentId)] });
      await bridge.moveTask(priya, m, String(t.taskId), { status: "COMPLETED" });
    }
    await bridge.createNote(priya, m, { content: "Evidence looks thin on delivery date" });
    await bridge.createNote(priya, m, { content: "Invoice and receipt received.", visibility: "SHARED_WITH_CLIENT", confirm: true });
    const task = await bridge.createTask(priya, m, { title: "Bank statement", assignee: ravi.sub });
    await bridge.moveTask(ravi, m, String(task.taskId), { status: "SUBMITTED" });
    await bridge.moveTask(priya, m, String(task.taskId), { status: "COMPLETED" });
    await bridge.addDate(priya, m, { category: "HEARING", date: "2027-01-12", description: "Commission hearing", source: "LAWYER_CONFIRMED", verification: "LAWYER_VERIFIED" });
    const d = String((await bridge.createDraft(priya, m, { title: "Reply", body: "v1" })).draftId);
    await bridge.moveDraft(priya, m, d, { action: "SHARE" });
    await bridge.commentDraft(ravi, m, d, { version: 1, text: "Fix date" });
    await bridge.reviseDraft(priya, m, d, "v2");
    await bridge.moveDraft(priya, m, d, { action: "FINALISE", version: 2 });

    const client = await bridge.timeline(ravi, m), lawyer = await bridge.timeline(priya, m);
    for (const list of [client, lawyer]) {
      const ids = list.map((e) => e.eventId);
      expect(new Set(ids).size).toBe(ids.length);
      expect([...ids].sort()).toEqual(ids);
      expect(list.every((e) => e.matterId === m)).toBe(true);
    }
    expect(client.map((e) => e.eventType)).toEqual(expect.arrayContaining(["MATTER_CREATED", "MEMBER_ACCEPTED", "DOCUMENT_REQUESTED", "DOCUMENT_UPLOADED", "TASK_COMPLETED", "FINDING_PUBLISHED", "HEARING_DATE_ENTERED", "DRAFT_SHARED", "FINAL_DOCUMENT_ISSUED"]));
    expect(client.some((e) => e.visibility === "TEAM")).toBe(false);
    expect(lawyer.some((e) => e.eventType === "PRIVATE_NOTE_CREATED")).toBe(true);
    expect((await bridge.listNotes(ravi, m)).map((n) => n.content)).toEqual(["Invoice and receipt received."]);
    expect((await bridge.getDraft(ravi, m, d)).versions.map((v: View) => v.version)).toEqual([1, 2]);
    expect((await bridge.listTasks(ravi, m)).every((t) => t.status === "COMPLETED")).toBe(true);
    expect((await bridge.listDocuments(ravi, m)).length).toBe(2);
    const rows = [...store.rows.values()].filter((r) => r.matterId && r.matterId !== m && r.type !== "Notification");
    expect(rows).toEqual([]);
  });
});

describe("DynamoStore key conditions", () => {
  it("never sends an empty begins_with operand (reminder job query)", async () => {
    const sent: Record<string, unknown>[] = [];
    const client = { send: async (cmd: { input: Record<string, unknown> }) => (sent.push(cmd.input), { Items: [] }) };
    const store = new DynamoStore("t");
    (store as unknown as { db: typeof client }).db = client;
    await store.query("REMIND#2026-12-20", "");
    await store.query("MATTER#x", "MSG#");
    await store.queryIndex("GSI1", "ASSIGNEE#u", "");
    expect(sent.map((s) => s.KeyConditionExpression)).toEqual([
      "PK = :pk",
      "PK = :pk AND begins_with(SK, :p)",
      "GSI1PK = :pk",
    ]);
    expect(sent[0].ExpressionAttributeValues).toEqual({ ":pk": "REMIND#2026-12-20" });
  });
});
