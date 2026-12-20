// NyayPath Bridge domain vocabulary. Pure data and rules, no AWS calls.
import { randomBytes } from "node:crypto";

export type Role = "CLIENT" | "LAWYER";
export type MatterStatus =
  | "PENDING_LINK"
  | "ACTIVE"
  | "ON_HOLD"
  | "CLOSED"
  | "ARCHIVED";
export type InvitationStatus =
  | "SENT"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED"
  | "REVOKED";
export type TaskStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "COMPLETED"
  | "NEEDS_CLARIFICATION"
  | "CANCELLED";
export type NoteVisibility =
  | "LAWYER_PRIVATE"
  | "TEAM_PRIVATE"
  | "SHARED_WITH_CLIENT";
export type DocVisibility = "LAWYER_PRIVATE" | "SHARED";
export type DocStatus =
  | "PENDING_UPLOAD"
  | "SCANNING"
  | "AVAILABLE"
  | "REJECTED";
export type DraftStatus =
  | "DRAFT"
  | "INTERNAL_REVIEW"
  | "SHARED_FOR_CLIENT_REVIEW"
  | "CLIENT_COMMENTED"
  | "CLIENT_APPROVED"
  | "LAWYER_FINALISED"
  | "ARCHIVED";
export type DateSource =
  | "RULE_ENGINE_VERIFIED"
  | "LAWYER_CONFIRMED"
  | "COURT_DOCUMENT"
  | "CLIENT_PROVIDED"
  | "SYSTEM_CALCULATED"
  | "UNVERIFIED";

export const permissions = {
  CLIENT: [
    "matter.read",
    "message.read",
    "message.send",
    "document.upload",
    "document.read.shared",
    "task.update.assigned",
    "timeline.read",
    "date.read",
    "draft.comment",
    "appointment.respond",
    "member.invite",
  ],
  LAWYER: [
    "matter.read",
    "matter.update",
    "message.read",
    "message.send",
    "document.upload",
    "document.read.shared",
    "document.read.private",
    "document.share",
    "document.review",
    "task.create",
    "task.review",
    "task.update.assigned",
    "timeline.read",
    "date.read",
    "deadline.manage",
    "note.create.private",
    "note.read.private",
    "finding.publish",
    "draft.create",
    "draft.share",
    "draft.finalise",
    "draft.comment",
    "appointment.propose",
    "appointment.respond",
    "member.invite",
    "audit.read",
  ],
} as const;
export type Permission = (typeof permissions.LAWYER)[number];
export function grant(role: Role, owner: boolean): string[] {
  return [...permissions[role], ...(owner ? ["member.revoke"] : [])];
}

const matterMoves: Record<MatterStatus, MatterStatus[]> = {
  PENDING_LINK: ["CLOSED"],
  ACTIVE: ["ON_HOLD", "CLOSED"],
  ON_HOLD: ["ACTIVE", "CLOSED"],
  CLOSED: ["ARCHIVED", "ACTIVE"],
  ARCHIVED: [],
};
export const canMoveMatter = (from: MatterStatus, to: MatterStatus) =>
  matterMoves[from].includes(to);

// Who may move a task where. "assignee" covers the person asked to do the work;
// "reviewer" covers a member holding task.review (normally the lawyer).
const taskMoves: Record<
  TaskStatus,
  Partial<Record<TaskStatus, "assignee" | "reviewer" | "either">>
> = {
  OPEN: { IN_PROGRESS: "assignee", SUBMITTED: "assignee", CANCELLED: "reviewer" },
  IN_PROGRESS: { SUBMITTED: "assignee", CANCELLED: "reviewer" },
  NEEDS_CLARIFICATION: {
    IN_PROGRESS: "assignee",
    SUBMITTED: "assignee",
    CANCELLED: "reviewer",
  },
  SUBMITTED: {
    COMPLETED: "reviewer",
    NEEDS_CLARIFICATION: "reviewer",
    CANCELLED: "reviewer",
  },
  COMPLETED: {},
  CANCELLED: {},
};
export function taskMove(from: TaskStatus, to: TaskStatus) {
  return taskMoves[from][to];
}
export const openTask = (s: TaskStatus) =>
  s === "OPEN" || s === "IN_PROGRESS" || s === "NEEDS_CLARIFICATION";

export const userDateSources: DateSource[] = [
  "LAWYER_CONFIRMED",
  "COURT_DOCUMENT",
  "CLIENT_PROVIDED",
  "UNVERIFIED",
];

// Time-sortable opaque identifiers: 9 base36 chars of milliseconds, a process
// counter and random bytes. Sorting by ID sorts records by creation time.
let counter = 0;
export function newId(prefix: string, now = Date.now()) {
  counter = (counter + 1) % 1296;
  return (
    prefix +
    "-" +
    now.toString(36).padStart(9, "0") +
    counter.toString(36).padStart(2, "0") +
    randomBytes(6).toString("hex")
  );
}
export const pad = (n: number) => String(n).padStart(4, "0");

export const allowedTypes: Record<string, string[]> = {
  "application/pdf": ["pdf"],
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "text/plain": ["txt"],
};
export const maxUpload = 10 * 1024 * 1024;

// Recognise a file by its leading bytes rather than trusting the browser.
export function sniff(head: Uint8Array): string | null {
  const b = (i: number) => head[i];
  const ascii = (from: number, text: string) =>
    [...text].every((c, i) => head[from + i] === c.charCodeAt(0));
  if (ascii(0, "%PDF-")) return "application/pdf";
  if (b(0) === 0x89 && ascii(1, "PNG")) return "image/png";
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  const sample = head.subarray(0, 512);
  if (
    sample.length &&
    sample.every((c) => c === 9 || c === 10 || c === 13 || c >= 32)
  )
    return "text/plain";
  return null;
}

// Neutral notification text: never matter titles, names, file names or content.
export const notices = {
  invitation: "You have a new matter invitation. Sign in to review it.",
  accepted: "A matter invitation was accepted. Sign in to view it.",
  message: "You have a new message in one of your matters. Sign in to view it.",
  document: "A new document is available in one of your matters. Sign in to view it.",
  task: "You have a new task in one of your matters. Sign in to view it.",
  taskUpdate: "A task in one of your matters was updated. Sign in to view it.",
  finding: "Your lawyer shared an update in one of your matters. Sign in to view it.",
  date: "A date was added or changed in one of your matters. Sign in to view it.",
  reminder: "A date in one of your matters is coming up. Sign in to view it.",
  appointment: "An appointment in one of your matters needs attention. Sign in to view it.",
  draft: "A draft in one of your matters is ready for review. Sign in to view it.",
  draftComment: "A client commented on a draft. Sign in to view it.",
  revoked: "Your access to a matter has changed. Sign in to view it.",
  status: "The status of one of your matters changed. Sign in to view it.",
} as const;
export type NoticeKind = keyof typeof notices;
