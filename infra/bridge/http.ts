// HTTP adapter for the Bridge: validates input strictly, maps routes to the
// service and never echoes internal errors or request bodies into logs.
import { z } from "zod";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { ApiError, type Bridge, type Caller } from "./service";

const id = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}-[0-9a-z]{11}[0-9a-f]{12}$`));
const text = (max: number) => z.string().trim().min(1).max(max);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const user = z.string().regex(/^[0-9a-f-]{36}$/);
const invitationRef = z.union([
  z.object({ code: z.string().regex(/^[\w-]{12}$/) }).strict(),
  z.object({ matterId: id("MAT"), invitationId: id("INV") }).strict(),
]);
const schemas = {
  matter: z
    .object({
      title: text(120),
      description: z.string().trim().max(1000).optional(),
      matterType: z.enum([
        "CONSUMER_DISPUTE",
        "CHEQUE_BOUNCE",
        "TENANCY",
        "EMPLOYMENT",
        "PROPERTY",
        "FAMILY",
        "CRIMINAL",
        "OTHER",
      ]),
      analysis: z
        .object({
          analysisId: z.string().max(64).optional(),
          documentType: z.string().max(40),
          analysisStatus: z.enum(["USER_CONFIRMED", "SAMPLE"]),
          confirmedFields: z
            .array(
              z
                .object({
                  fieldId: z.string().max(40),
                  value: z.string().max(200),
                  confirmationStatus: z.enum(["USER_CONFIRMED", "AI_EXTRACTED"]),
                })
                .strict(),
            )
            .max(20),
          ruleEvaluation: z
            .object({
              status: z.string().max(20),
              ruleVersion: z.string().max(40),
              route: z.string().max(40).optional(),
              flags: z.array(z.string().max(40)).max(20).optional(),
            })
            .strict()
            .optional(),
          sourceReferences: z.array(z.string().max(80)).max(20).optional(),
        })
        .strict()
        .optional(),
    })
    .strict(),
  status: z
    .object({ status: z.enum(["ACTIVE", "ON_HOLD", "CLOSED", "ARCHIVED"]) })
    .strict(),
  invite: z
    .object({
      email: z.string().trim().email().max(254).optional(),
      role: z.enum(["CLIENT", "LAWYER"]).optional(),
    })
    .strict(),
  message: z
    .object({
      body: text(4000),
      replyTo: id("MSG").optional(),
      requiresResponse: z.boolean().optional(),
      category: z
        .enum([
          "GENERAL",
          "DOCUMENT",
          "INFORMATION_REQUEST",
          "TASK_REMINDER",
          "APPOINTMENT",
          "DRAFT_REVIEW",
          "STATUS_UPDATE",
        ])
        .optional(),
      attachments: z.array(id("DOC")).max(5).optional(),
    })
    .strict(),
  read: z.object({ upTo: id("MSG") }).strict(),
  upload: z
    .object({
      filename: z
        .string()
        .trim()
        .min(3)
        .max(120)
        .regex(/^[^\\/:*?"<>|\u0000-\u001f]+\.[A-Za-z0-9]{2,5}$/),
      mimeType: z.string().max(60),
      size: z.number().int().positive(),
      category: z.enum([
        "LEGAL_NOTICE",
        "EVIDENCE",
        "RECEIPT",
        "AGREEMENT",
        "ORDER",
        "CORRESPONDENCE",
        "RESEARCH",
        "DRAFT",
        "OTHER",
      ]),
      description: z.string().trim().max(300).optional(),
      visibility: z.enum(["LAWYER_PRIVATE", "SHARED"]).optional(),
      documentId: id("DOC").optional(),
    })
    .strict(),
  review: z
    .object({ reviewStatus: z.enum(["REVIEWED", "REJECTED", "NEEDS_CLARIFICATION"]) })
    .strict(),
  note: z
    .object({
      content: text(5000),
      visibility: z.enum(["LAWYER_PRIVATE", "TEAM_PRIVATE", "SHARED_WITH_CLIENT"]).optional(),
      confirm: z.boolean().optional(),
      amends: id("NOTE").optional(),
    })
    .strict(),
  confirm: z.object({ confirm: z.literal(true) }).strict(),
  task: z
    .object({
      title: text(160),
      instructions: z.string().trim().max(2000).optional(),
      assignee: user,
      dueDate: day.optional(),
      priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
      kind: z.enum(["TASK", "DOCUMENT_REQUEST"]).optional(),
      documentName: z.string().trim().max(120).optional(),
    })
    .strict(),
  taskMove: z
    .object({
      status: z.enum(["IN_PROGRESS", "SUBMITTED", "COMPLETED", "NEEDS_CLARIFICATION", "CANCELLED"]),
      note: z.string().trim().max(1000).optional(),
      documentIds: z.array(id("DOC")).max(10).optional(),
    })
    .strict(),
  date: z
    .object({
      category: z.enum(["HEARING", "FILING", "SUBMISSION", "CONSULTATION", "OTHER"]),
      date: day,
      time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      description: text(300),
      source: z.enum(["LAWYER_CONFIRMED", "COURT_DOCUMENT", "CLIENT_PROVIDED", "UNVERIFIED", "RULE_ENGINE_VERIFIED", "SYSTEM_CALCULATED"]),
      verification: z.enum(["UNVERIFIED", "LAWYER_VERIFIED"]),
      visibility: z.enum(["SHARED", "TEAM"]).optional(),
      sourceReference: z.string().trim().max(200).optional(),
    })
    .strict(),
  dateChange: z
    .object({
      date: day.optional(),
      time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      reason: text(300),
      cancel: z.boolean().optional(),
    })
    .strict(),
  appointment: z
    .object({
      start: z.iso.datetime({ offset: true }),
      durationMinutes: z.number().int().min(15).max(240),
      note: z.string().trim().max(500).optional(),
    })
    .strict(),
  appointmentReply: z
    .object({
      action: z.enum(["ACCEPT", "COUNTER", "CANCEL"]),
      start: z.iso.datetime({ offset: true }).optional(),
    })
    .strict(),
  draft: z.object({ title: text(160), body: text(50000) }).strict(),
  revision: z.object({ body: text(50000) }).strict(),
  draftMove: z
    .object({
      action: z.enum(["REVIEW", "SHARE", "FINALISE", "ARCHIVE"]),
      version: z.number().int().positive().optional(),
    })
    .strict(),
  comment: z
    .object({
      version: z.number().int().positive(),
      text: z.string().trim().max(2000).optional(),
      approve: z.boolean().optional(),
    })
    .strict(),
  notifications: z.object({ ids: z.array(id("NTF")).max(50) }).strict(),
};
type Ctx = { c: Caller; p: string[]; body: unknown; q: Record<string, string> };
type Route = [string, RegExp, (b: Bridge, x: Ctx) => Promise<unknown>];
const M = "(MAT-[0-9a-z]{11}[0-9a-f]{12})";
const S = "([A-Z]+-[0-9a-z]{11}[0-9a-f]{12})";
const parse = <T>(schema: z.ZodType<T>, body: unknown) => {
  const r = schema.safeParse(body);
  if (!r.success) throw new ApiError(400, "invalid_input", r.error.issues.map((i) => i.path.join(".") + ": " + i.message).join("; ").slice(0, 300));
  return r.data;
};
const r = (method: string, path: string, run: Route[2]): Route => [
  method,
  new RegExp("^" + path.replaceAll(":m", M).replaceAll(":id", S).replaceAll(":user", "([0-9a-f-]{36})").replaceAll(":n", "(\\d{1,4})") + "$"),
  run,
];
const routes: Route[] = [
  r("GET", "/me", (b, x) => b.me(x.c)),
  r("GET", "/notifications", (b, x) => b.notifications(x.c)),
  r("POST", "/notifications/read", (b, x) => b.readNotifications(x.c, parse(schemas.notifications, x.body).ids)),
  r("GET", "/tasks", (b, x) => b.myTasks(x.c)),
  r("GET", "/matters", (b, x) => b.myMatters(x.c)),
  r("POST", "/matters", (b, x) => b.createMatter(x.c, parse(schemas.matter, x.body))),
  r("GET", "/matters/:m", (b, x) => b.overview(x.c, x.p[0])),
  r("PATCH", "/matters/:m", (b, x) => b.setStatus(x.c, x.p[0], parse(schemas.status, x.body).status)),
  r("GET", "/matters/:m/members", (b, x) => b.listMembers(x.c, x.p[0])),
  r("DELETE", "/matters/:m/members/:user", (b, x) => b.revokeMember(x.c, x.p[0], x.p[1])),
  r("GET", "/matters/:m/invitations", (b, x) => b.matterInvitations(x.c, x.p[0])),
  r("POST", "/matters/:m/invitations", (b, x) => b.invite(x.c, x.p[0], parse(schemas.invite, x.body))),
  r("POST", "/matters/:m/invitations/:id/revoke", (b, x) => b.revokeInvitation(x.c, x.p[0], x.p[1])),
  r("GET", "/invitations", (b, x) => b.myInvitations(x.c)),
  r("POST", "/invitations/preview", (b, x) => b.previewInvitation(x.c, parse(invitationRef, x.body))),
  r("POST", "/invitations/accept", (b, x) => b.respondInvitation(x.c, parse(invitationRef, x.body), true)),
  r("POST", "/invitations/decline", (b, x) => b.respondInvitation(x.c, parse(invitationRef, x.body), false)),
  r("GET", "/matters/:m/messages", (b, x) => b.listMessages(x.c, x.p[0], x.q.after && parse(id("MSG"), x.q.after))),
  r("POST", "/matters/:m/messages", (b, x) => b.sendMessage(x.c, x.p[0], parse(schemas.message, x.body))),
  r("POST", "/matters/:m/messages/read", (b, x) => b.readMessages(x.c, x.p[0], parse(schemas.read, x.body).upTo)),
  r("GET", "/matters/:m/documents", (b, x) => b.listDocuments(x.c, x.p[0])),
  r("POST", "/matters/:m/documents", (b, x) => b.requestUpload(x.c, x.p[0], parse(schemas.upload, x.body))),
  r("GET", "/matters/:m/documents/:id", (b, x) => b.getDocument(x.c, x.p[0], x.p[1])),
  r("POST", "/matters/:m/documents/:id/share", (b, x) => b.shareDocument(x.c, x.p[0], x.p[1])),
  r("POST", "/matters/:m/documents/:id/review", (b, x) => b.reviewDocument(x.c, x.p[0], x.p[1], parse(schemas.review, x.body).reviewStatus)),
  r("GET", "/matters/:m/documents/:id/versions/:n/download", (b, x) => b.downloadUrl(x.c, x.p[0], x.p[1], Number(x.p[2]))),
  r("GET", "/matters/:m/notes", (b, x) => b.listNotes(x.c, x.p[0])),
  r("POST", "/matters/:m/notes", (b, x) => b.createNote(x.c, x.p[0], parse(schemas.note, x.body))),
  r("GET", "/matters/:m/notes/:id", (b, x) => b.getNote(x.c, x.p[0], x.p[1])),
  r("POST", "/matters/:m/notes/:id/publish", (b, x) => b.publishNote(x.c, x.p[0], x.p[1], parse(schemas.confirm, x.body).confirm)),
  r("GET", "/matters/:m/tasks", (b, x) => b.listTasks(x.c, x.p[0])),
  r("POST", "/matters/:m/tasks", (b, x) => b.createTask(x.c, x.p[0], parse(schemas.task, x.body))),
  r("POST", "/matters/:m/tasks/:id/status", (b, x) => b.moveTask(x.c, x.p[0], x.p[1], parse(schemas.taskMove, x.body))),
  r("GET", "/matters/:m/dates", (b, x) => b.listDates(x.c, x.p[0])),
  r("POST", "/matters/:m/dates", (b, x) => b.addDate(x.c, x.p[0], parse(schemas.date, x.body))),
  r("PATCH", "/matters/:m/dates/:id", (b, x) => b.changeDate(x.c, x.p[0], x.p[1], parse(schemas.dateChange, x.body))),
  r("GET", "/matters/:m/appointments", (b, x) => b.listAppointments(x.c, x.p[0])),
  r("POST", "/matters/:m/appointments", (b, x) => b.proposeAppointment(x.c, x.p[0], parse(schemas.appointment, x.body))),
  r("POST", "/matters/:m/appointments/:id/respond", (b, x) => b.respondAppointment(x.c, x.p[0], x.p[1], parse(schemas.appointmentReply, x.body))),
  r("GET", "/matters/:m/drafts", (b, x) => b.listDrafts(x.c, x.p[0])),
  r("POST", "/matters/:m/drafts", (b, x) => b.createDraft(x.c, x.p[0], parse(schemas.draft, x.body))),
  r("GET", "/matters/:m/drafts/:id", (b, x) => b.getDraft(x.c, x.p[0], x.p[1])),
  r("POST", "/matters/:m/drafts/:id/versions", (b, x) => b.reviseDraft(x.c, x.p[0], x.p[1], parse(schemas.revision, x.body).body)),
  r("POST", "/matters/:m/drafts/:id/transition", (b, x) => b.moveDraft(x.c, x.p[0], x.p[1], parse(schemas.draftMove, x.body))),
  r("POST", "/matters/:m/drafts/:id/comments", (b, x) => b.commentDraft(x.c, x.p[0], x.p[1], parse(schemas.comment, x.body))),
  r("GET", "/matters/:m/timeline", (b, x) => b.timeline(x.c, x.p[0])),
  r("GET", "/matters/:m/audit", (b, x) => b.audit(x.c, x.p[0])),
];

export function caller(event: APIGatewayProxyEventV2WithJWTAuthorizer): Caller {
  const claims = event.requestContext?.authorizer?.jwt?.claims ?? {};
  const sub = String(claims.sub ?? "");
  const email = String(claims.email ?? "").toLowerCase();
  if (!/^[0-9a-f-]{36}$/.test(sub) || !email || claims.email_verified === "false")
    throw new ApiError(401, "unauthenticated");
  // HTTP API passes cognito:groups as "[lawyer citizen]" or a JSON array string.
  const groups = String(claims["cognito:groups"] ?? "")
    .replace(/[[\]"]/g, "")
    .split(/[\s,]+/)
    .filter(Boolean);
  return {
    sub,
    email,
    name: String(claims.name ?? email.split("@")[0]).slice(0, 80),
    lawyer: groups.includes("lawyer"),
    requestId: event.requestContext?.requestId ?? "local",
  };
}
const reply = (statusCode: number, body: unknown) => ({
  statusCode,
  headers: {
    "content-type": "application/json",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  },
  body: JSON.stringify(body),
});
export async function route(bridge: Bridge, event: APIGatewayProxyEventV2WithJWTAuthorizer) {
  try {
    const c = caller(event);
    const method = event.requestContext.http.method;
    const path = event.rawPath.replace(/\/+$/, "") || "/";
    let body: unknown = {};
    if (event.body) {
      if (event.body.length > 120000) throw new ApiError(413, "body_too_large");
      try {
        body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body);
      } catch {
        throw new ApiError(400, "invalid_json");
      }
    }
    for (const [m, pattern, run] of routes) {
      const match = pattern.exec(path);
      if (match && m === method)
        return reply(200, await run(bridge, { c, p: match.slice(1), body, q: (event.queryStringParameters ?? {}) as Record<string, string> }));
    }
    return reply(404, { error: "route_not_found" });
  } catch (e) {
    if (e instanceof ApiError) return reply(e.status, { error: e.code, message: e.message });
    if ((e as Error).name === "Conflict")
      return reply(409, { error: "conflict", message: "The record changed. Refresh and try again." });
    // Log the error type only; never request bodies, tokens or document text.
    console.error("bridge_error", (e as Error).name);
    return reply(500, { error: "internal_error" });
  }
}
