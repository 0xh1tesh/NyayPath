// Live NyayPath Bridge: Cognito sign-in and the Matter Workspace backed by AWS.
// English only until the new strings have reviewed translations.
import { Component, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { encode } from "uqr";
import { L, istTime, setBridgeLang } from "./bridgeText";
import { BridgeError, BridgeSession, loadBridgeConfig, oauthReturn } from "./bridgeClient";

export type MatterSeed = {
  title: string;
  matterType: string;
  description: string;
  analysis: Record<string, unknown>;
};
type Any = Record<string, any>;
const when = (iso?: string) => (iso ? istTime(new Date(iso)) + " IST" : "");
const words = (s?: string) => (s ? L(s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ")) : "");
const toIst = (local: string) => (local.length === 16 ? local + ":00+05:30" : local);
const sourceLabel: Record<string, string> = {
  RULE_ENGINE_VERIFIED: L("NyayPath rules engine"),
  LAWYER_CONFIRMED: L("Confirmed by the lawyer"),
  COURT_DOCUMENT: L("From a court document"),
  CLIENT_PROVIDED: L("Provided by the client"),
  SYSTEM_CALCULATED: L("Calculated by the system"),
  UNVERIFIED: L("Unverified entry"),
};

function useData<T>(load: () => Promise<T>, deps: unknown[], poll = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const run = useCallback(async () => {
    try {
      setData(await load());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : L("Something went wrong"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    run();
    if (!poll) return;
    // Polling keeps both views in step; the API stays the source of truth.
    const timer = setInterval(() => !document.hidden && run(), poll);
    return () => clearInterval(timer);
  }, [run, poll]);
  return { data, error, reload: run };
}
function Act({ run, children, main, disabled }: { run: () => Promise<unknown>; children: ReactNode; main?: boolean; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <span className="lb-act">
      <button
        type="button"
        className={"btn" + (main ? " main" : "")}
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setErr("");
          try {
            await run();
          } catch (e) {
            setErr(e instanceof Error ? e.message : L("Failed"));
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
      </button>
      {err && <small role="alert" className="lb-error">{err}</small>}
    </span>
  );
}
// Confirmation toasts for actions whose result may be off screen.
const done: Record<string, string> = {
  Send: L("Message sent"),
  Upload: L("Uploaded. Checking the file now."),
  Save: L("Note saved"),
  Submit: L("Submitted for review"),
  Assign: L("Task assigned"),
  "Save date": L("Date saved"),
  Propose: L("Time proposed"),
  "Suggest another time": L("New time suggested"),
  "Save new version": L("New version saved"),
  "Send comment": L("Comment sent"),
  "Save draft": L("Draft saved"),
  "Create invitation": L("Invitation created"),
  "Create matter": L("Matter created"),
};
function Form({ submit, children, label }: { submit: (f: FormData) => Promise<unknown>; children: ReactNode; label: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setErr("");
    try {
      await submit(new FormData(form));
      form.reset();
      if (done[label]) toast.success(L(done[label]));
    } catch (x) {
      setErr(x instanceof BridgeError && x.code === "invalid_input" ? L("Check the highlighted details: ") + x.message : x instanceof Error ? x.message : L("Failed"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form lb-form" onSubmit={go}>
      {children}
      <button className="btn main" disabled={busy}>{busy ? L("Working…") : L(label)}</button>
      {err && <p role="alert" className="lb-error">{err}</p>}
    </form>
  );
}
const Chip = ({ children, tone }: { children: ReactNode; tone?: "warn" | "private" | "ok" }) => (
  <span className={"lb-chip " + (tone ?? "")}>{children}</span>
);
const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v || undefined;
};

// Keeps a failure inside the live workspace from blanking the whole app.
class Contain extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="box" role="alert">
        <h2>{L("Live Bridge")}</h2>
        <p>{L("This view hit an error. Your data is safe on the server.")}</p>
        <button className="btn" onClick={() => this.setState({ failed: false })}>{L("Try again")}</button>
      </div>
    );
  }
}
export function LiveBridge(props: { seed?: MatterSeed; lang?: number }) {
  setBridgeLang(props.lang ?? 0);
  return (
    <Contain>
      <Bridge {...props} />
    </Contain>
  );
}
function Bridge({ seed }: { seed?: MatterSeed }) {
  const [session, setSession] = useState<BridgeSession | null>(null);
  const [ready, setReady] = useState<"loading" | "off" | "out" | "in">("loading");
  useEffect(() => {
    loadBridgeConfig().then(async (config) => {
      if (!config) return setReady("off");
      const s = new BridgeSession(config);
      setSession(s);
      if (oauthReturn())
        try {
          await s.completeOAuth();
          return setReady("in");
        } catch (e) {
          toast.error(L((e as Error).message));
        }
      setReady((await s.resume()) ? "in" : "out");
    });
  }, []);
  if (ready === "loading") return <p className="box">{L("Loading the live workspace…")}</p>;
  if (ready === "off" || !session)
    return (
      <section className="box">
        <h2>{L("Live Bridge")}</h2>
        <p>{L("The live workspace is available on the deployed site, where it connects to AWS. This build has no Bridge endpoint configured.")}</p>
      </section>
    );
  if (ready === "out") return <SignIn session={session} done={() => setReady("in")} />;
  return <Home session={session} seed={seed} signOut={async () => { await session.signOut(); setReady("out"); }} />;
}

function SignIn({ session, done }: { session: BridgeSession; done: () => void }) {
  const [mode, setMode] = useState<"in" | "up" | "confirm">("in");
  const [email, setEmail] = useState("");
  const [mfa, setMfa] = useState(false);
  if (mfa)
    return (
      <section className="box form lb">
        <h2>{L("Two-step verification")}</h2>
        <p>{L("Enter the 6-digit code from your authenticator app.")}</p>
        <Form label="Verify" submit={async (f) => { await session.answerMfa(str(f, "code")!); done(); }}>
          <label>{L("Code")}<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus /></label>
        </Form>
        <button className="btn" onClick={() => setMfa(false)}>{L("Back")}</button>
      </section>
    );
  return (
    <section className="box form lb">
      <h2>{L("Live Bridge · sign in")}</h2>
      <p className="note">{L("Demo service. Use fictional names and documents only. What you enter here is stored in AWS Mumbai (ap-south-1) and is visible to the other members of your matters.")}</p>
      <div className="lb-tabs" role="tablist">
        {(["in", "up", "confirm"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
            {L({ in: L("Sign in"), up: L("Create account"), confirm: L("Enter code") }[m])}
          </button>
        ))}
      </div>
      {mode === "in" && session.config.authDomain && (
        <div className="lb-oauth">
          <button type="button" className="btn lb-google" onClick={() => session.startGoogle().catch((e) => toast.error(L((e as Error).message)))}>
            <svg viewBox="0 0 48 48" aria-hidden="true" width="18" height="18">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
              <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
              <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
            </svg>
            {L("Continue with Google")}
          </button>
          <p className="lb-or"><span>{L("or use your email")}</span></p>
        </div>
      )}
      {mode === "in" && (
        <Form label="Sign in" submit={async (f) => { if ((await session.signIn(str(f, "email")!, String(f.get("password")))) === "mfa") setMfa(true); else done(); }}>
          <label>{L("Email")}<input name="email" type="email" autoComplete="username" required /></label>
          <label>{L("Password")}<input name="password" type="password" autoComplete="current-password" required /></label>
        </Form>
      )}
      {mode === "up" && (
        <Form label="Create account" submit={async (f) => { const e = str(f, "email")!; await session.signUp(e, String(f.get("password")), str(f, "name")!); setEmail(e); setMode("confirm"); }}>
          <label>{L("Name")}<input name="name" required maxLength={80} /></label>
          <label>{L("Email")}<input name="email" type="email" autoComplete="username" required /></label>
          <label>{L("Password (10+ characters, with a number)")}<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
          <small>{L("New accounts are client accounts. Lawyer access is granted by the organiser.")}</small>
        </Form>
      )}
      {mode === "confirm" && (
        <Form label="Confirm email" submit={async (f) => { await session.confirm(str(f, "email")!, str(f, "code")!); setMode("in"); }}>
          <label>{L("Email")}<input name="email" type="email" defaultValue={email} required /></label>
          <label>{L("Code from the email")}<input name="code" inputMode="numeric" required /></label>
        </Form>
      )}
    </section>
  );
}

function Home({ session, seed, signOut }: { session: BridgeSession; seed?: MatterSeed; signOut: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const me = useData(() => session.call("GET", "/me"), []);
  const matters = useData<Any[]>(() => session.call("GET", "/matters"), [open], 15000);
  const invites = useData<Any[]>(() => session.call("GET", "/invitations"), [], 15000);
  const notes = useData<Any[]>(() => session.call("GET", "/notifications"), [], 10000);
  const tasks = useData<Any[]>(() => session.call("GET", "/tasks"), [], 15000);
  const [preview, setPreview] = useState<Any | null>(null);
  const unread = (notes.data ?? []).filter((n) => !n.read);
  if (open)
    return (
      <Workspace session={session} matterId={open} back={() => setOpen(null)} />
    );
  return (
    <div className="lb">
      <div className="bar lb-who">
        <span>
          {L("Signed in as")} <strong>{session.claims?.name ?? session.claims?.email}</strong> · {session.lawyer ? L("Lawyer account") : L("Client account")}
          {me.data && <small> · {(me.data as Any).email}</small>}
        </span>
        <button className="btn" onClick={signOut}>{L("Sign out")}</button>
      </div>
      <div className="report secondary">
        <section className="box">
          <h2>{L("My matters")}</h2>
          {matters.error && <p className="lb-error">{matters.error}</p>}
          {(matters.data ?? []).map((m) => (
            <button className="matter" key={m.matterId} onClick={() => setOpen(m.matterId)}>
              <strong>{words(m.status)}</strong>
              <span>{m.title}<small>{words(m.matterType)} · {L("you are the {role}", { role: words(m.myRole).toLowerCase() })}</small></span>
            </button>
          ))}
          {matters.data?.length === 0 && <p>{L("No matters yet.")}</p>}
          <h3>{L("Open a matter")}</h3>
          {seed && <p className="note">{L("Prefilled from the confirmed fictional sample. Only the confirmed fields and rule references below are sent.")}</p>}
          <Form
            label="Create matter"
            submit={async (f) => {
              const m = await session.call("POST", "/matters", {
                title: str(f, "title"),
                description: str(f, "description"),
                matterType: str(f, "matterType"),
                ...(seed && f.get("attach") ? { analysis: seed.analysis } : {}),
              });
              setOpen(m.matterId);
            }}
          >
            <label>{L("Title")}<input name="title" required maxLength={120} defaultValue={seed?.title ?? L("Consumer Refund Dispute")} /></label>
            <label>{L("Short description")}<textarea name="description" maxLength={1000} defaultValue={seed?.description} /></label>
            <label>{L("Matter type")}
              <select name="matterType" defaultValue={seed?.matterType ?? "CONSUMER_DISPUTE"}>
                {["CONSUMER_DISPUTE", "CHEQUE_BOUNCE", "TENANCY", "EMPLOYMENT", "PROPERTY", "OTHER"].map((x) => <option key={x} value={x}>{words(x)}</option>)}
              </select>
            </label>
            {seed && (
              <label className="check"><input type="checkbox" name="attach" defaultChecked /> Attach the confirmed analysis packet
                <pre tabIndex={0}>{JSON.stringify(seed.analysis.confirmedFields, null, 1)}</pre>
              </label>
            )}
          </Form>
        </section>
        <section className="box">
          <h2>{L("Notifications")} {unread.length > 0 && <Chip tone="warn">{L("{n} new", { n: unread.length })}</Chip>}</h2>
          {unread.length > 0 && (
            <Act run={async () => { await session.call("POST", "/notifications/read", { ids: unread.map((n) => n.notificationId).slice(0, 50) }); notes.reload(); }}>{L("Mark all read")}</Act>
          )}
          <ul className="lb-list">
            {(notes.data ?? []).slice(0, 8).map((n) => (
              <li key={n.notificationId} className={n.read ? "" : "lb-unread"}>
                <button className="btn" onClick={() => setOpen(n.matterId)}>{L(n.text)}</button>
                <small>{when(n.createdAt)}</small>
              </li>
            ))}
          </ul>
          <h2>{L("Invitations")}</h2>
          {(invites.data ?? []).filter((i) => i.status === "SENT").map((i) => (
            <div key={i.invitationId} className="lb-card">
              <strong>{i.matter?.title}</strong> · {words(i.matter?.matterType)}
              <p>{L("From {name} · join as {role} · expires {time}", { name: i.inviterName, role: words(i.role).toLowerCase(), time: when(i.expiresAt) })}</p>
              <div className="flex">
                <Act main run={async () => { const r = await session.call("POST", "/invitations/accept", { matterId: i.matterId, invitationId: i.invitationId }); invites.reload(); setOpen(r.matterId); }}>{L("Accept")}</Act>
                <Act run={async () => { await session.call("POST", "/invitations/decline", { matterId: i.matterId, invitationId: i.invitationId }); invites.reload(); }}>{L("Decline")}</Act>
              </div>
            </div>
          ))}
          {(invites.data ?? []).filter((i) => i.status !== "SENT").map((i) => (
            <p key={i.invitationId}><small>{i.matter?.title}: {words(i.status)}</small></p>
          ))}
          <Form label="Look up code" submit={async (f) => setPreview({ ...(await session.call("POST", "/invitations/preview", { code: str(f, "code") })), code: str(f, "code") })}>
            <label>{L("Invitation code")}<input name="code" required pattern="[\w-]{12}" autoComplete="off" /></label>
          </Form>
          {preview && (
            <div className="lb-card">
              <strong>{preview.matter.title}</strong> · {words(preview.matter.matterType)} · {words(preview.status)}
              <p>{preview.matter.description}</p>
              <p>{L("From {name} · join as {role} · expires {time}", { name: preview.inviterName, role: words(preview.role).toLowerCase(), time: when(preview.expiresAt) })}</p>
              {preview.status === "SENT" && (
                <div className="flex">
                  <Act main run={async () => { const r = await session.call("POST", "/invitations/accept", { code: preview.code }); setPreview(null); setOpen(r.matterId); }}>{L("Accept")}</Act>
                  <Act run={async () => { await session.call("POST", "/invitations/decline", { code: preview.code }); setPreview(null); }}>{L("Decline")}</Act>
                </div>
              )}
            </div>
          )}
          <h2>{L("My pending tasks")}</h2>
          {(tasks.data ?? []).map((t) => (
            <button className="matter" key={t.taskId} onClick={() => setOpen(t.matterId)}>
              <strong>{words(t.status)}</strong>
              <span>{t.title}<small>{t.dueDate ? L("Due {date}", { date: t.dueDate }) : L("No due date")}{t.overdue ? " · " + L("overdue") : ""}</small></span>
            </button>
          ))}
          {tasks.data?.length === 0 && <p>{L("Nothing assigned to you.")}</p>}
        </section>
      </div>
      {!session.google && <Security session={session} />}
    </div>
  );
}

const tabs = ["Overview", "Messages", "Documents", "Findings", "Tasks", "Dates", "Appointments", "Drafts", "Timeline", "People"] as const;
type Tab = (typeof tabs)[number] | "Audit";

function Workspace({ session, matterId, back }: { session: BridgeSession; matterId: string; back: () => void }) {
  const [tab, setTab] = useState<Tab>("Overview");
  const o = useData<Any>(() => session.call("GET", "/matters/" + matterId), [matterId], 8000);
  if (o.error) return (<div className="box"><p className="lb-error">{o.error}</p><button className="btn" onClick={back}>{L("Back to my matters")}</button></div>);
  if (!o.data) return <p className="box">{L("Opening matter…")}</p>;
  const { matter, me, members } = o.data;
  const can = (p: string) => me.permissions.includes(p);
  const lawyer = me.role === "LAWYER";
  const active = members.filter((m: Any) => m.membershipStatus === "ACTIVE");
  const p = { session, matterId, can, lawyer, me, members: active, refresh: o.reload };
  return (
    <div className="lb">
      <div className="bar">
        <button className="btn" onClick={back}>{L("← My matters")}</button>
        <span><strong>{matter.title}</strong> · {words(matter.status)} · <small>{matter.matterId}</small></span>
      </div>
      <div className="lb-tabs" role="tablist" aria-label={L("Matter sections")}>
        {[...tabs, ...(can("audit.read") ? (["Audit"] as const) : [])].map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{L(t)}</button>
        ))}
      </div>
      {tab === "Overview" && <Overview {...p} data={o.data} />}
      {tab === "Messages" && <Messages {...p} />}
      {tab === "Documents" && <Documents {...p} />}
      {tab === "Findings" && <Findings {...p} />}
      {tab === "Tasks" && <Tasks {...p} />}
      {tab === "Dates" && <Dates {...p} />}
      {tab === "Appointments" && <Appointments {...p} />}
      {tab === "Drafts" && <Drafts {...p} />}
      {tab === "Timeline" && <Timeline {...p} />}
      {tab === "People" && <People {...p} all={members} />}
      {tab === "Audit" && <Audit {...p} />}
    </div>
  );
}
type P = { session: BridgeSession; matterId: string; can: (p: string) => boolean; lawyer: boolean; me: Any; members: Any[]; refresh: () => void };
const path = (p: P, rest = "") => `/matters/${p.matterId}${rest}`;

function Overview(p: P & { data: Any }) {
  const { matter, pending, recent } = p.data;
  const lawyerName = p.members.find((m) => m.role === "LAWYER")?.displayName;
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{L("About this matter")}</h2>
        <p>{matter.description || L("No description.")}</p>
        <p>{lawyerName ? <>{L("Lawyer:")} <strong>{lawyerName}</strong></> : L("No lawyer has joined yet. Invite one under People.")}</p>
        {matter.analysis && (
          <details>
            <summary>{L("Analysis packet ({status})", { status: words(matter.analysis.analysisStatus) })}</summary>
            <ul>{matter.analysis.confirmedFields.map((f: Any) => <li key={f.fieldId}>{f.fieldId}: {f.value} <Chip>{words(f.confirmationStatus)}</Chip></li>)}</ul>
            {matter.analysis.ruleEvaluation && <p>{L("Rules: {route} · version {version} · flags {flags}", { route: matter.analysis.ruleEvaluation.route, version: matter.analysis.ruleEvaluation.ruleVersion, flags: matter.analysis.ruleEvaluation.flags?.join(", ") || L("none") })}</p>}
          </details>
        )}
        {p.can("matter.update") && (
          <div className="flex">
            {matter.status === "ACTIVE" && <Act run={async () => { await p.session.call("PATCH", path(p), { status: "ON_HOLD" }); p.refresh(); }}>{L("Put on hold")}</Act>}
            {matter.status === "ON_HOLD" && <Act run={async () => { await p.session.call("PATCH", path(p), { status: "ACTIVE" }); p.refresh(); }}>{L("Resume")}</Act>}
            {["ACTIVE", "ON_HOLD"].includes(matter.status) && <Act run={async () => { if (confirm(L("Close this matter?"))) { await p.session.call("PATCH", path(p), { status: "CLOSED" }); p.refresh(); } }}>{L("Close matter")}</Act>}
          </div>
        )}
      </section>
      <section className="box">
        <h2>{L("What needs you")}</h2>
        <ul className="lb-list">
          {pending.tasks.map((t: Any) => <li key={t.taskId}>{L("Task: {title}", { title: t.title })} <Chip tone="warn">{words(t.status)}</Chip></li>)}
          {pending.toReview.map((t: Any) => <li key={t.taskId}>{L("Review submission: {title}", { title: t.title })}</li>)}
          {pending.responses.map((m: Any) => <li key={m.messageId}>{L("A message asks for your response (Messages)")}</li>)}
          {pending.drafts.map((d: Any) => <li key={d.draftId}>{L("Draft: {title}", { title: d.title })} {d.status && <Chip>{words(d.status)}</Chip>}</li>)}
          {pending.appointments.map((a: Any) => <li key={a.appointmentId}>{L("Appointment proposed for {time}", { time: when(a.start) })}</li>)}
        </ul>
        {!pending.tasks.length && !pending.toReview.length && !pending.responses.length && !pending.drafts.length && !pending.appointments.length && <p>{L("Nothing pending.")}</p>}
        <h3>{L("Recent activity")}</h3>
        <ul className="lb-list">{recent.map((e: Any) => <li key={e.eventId}>{words(e.eventType)} <small>{when(e.timestamp)}</small></li>)}</ul>
      </section>
    </div>
  );
}

function Messages(p: P) {
  const msgs = useData<Any[]>(() => p.session.call("GET", path(p, "/messages")), [p.matterId], 4000);
  const docs = useData<Any[]>(() => p.session.call("GET", path(p, "/documents")), [p.matterId]);
  const [reply, setReply] = useState<Any | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const list = msgs.data ?? [];
  const lastOther = [...list].reverse().find((m) => m.senderId !== p.me.userId && m.status !== "READ");
  useEffect(() => {
    if (lastOther) p.session.call("POST", path(p, "/messages/read"), { upTo: lastOther.messageId }).catch(() => {});
  }, [lastOther?.messageId]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [list.length]);
  const byId = Object.fromEntries(list.map((m) => [m.messageId, m]));
  const shared = (docs.data ?? []).filter((d) => d.visibility === "SHARED" && d.status === "AVAILABLE");
  return (
    <section className="box">
      <h2>{L("Messages")}</h2>
      {msgs.error && <p className="lb-error">Live updates paused: {msgs.error}. Your messages are safe; refresh to retry.</p>}
      <div className="lb-thread" aria-live="polite">
        {list.map((m) => (
          <article key={m.messageId} className={"lb-msg " + (m.senderId === p.me.userId ? "mine" : "")}>
            <header><strong>{m.senderName}</strong> <small>{words(m.senderRole)} · {when(m.createdAt)}</small>
              {m.requiresResponse && <Chip tone={m.responded ? "ok" : "warn"}>{m.responded ? L("Responded") : L("Response requested")}</Chip>}
            </header>
            {m.replyTo && <blockquote>↪ {byId[m.replyTo]?.body?.slice(0, 120) ?? L("Earlier message")}</blockquote>}
            <p>{m.body}</p>
            {m.attachments?.map((a: Any) => <DownloadButton key={a.documentId} {...p} documentId={a.documentId} label={"📎 " + a.filename} />)}
            <footer>
              {m.senderId === p.me.userId && <small title={L("Delivery indicators do not show that the message was understood or agreed with.")}>{words(m.status)}</small>}
              <button className="btn" onClick={() => setReply(m)}>{L("Reply")}</button>
            </footer>
          </article>
        ))}
        <div ref={end} />
      </div>
      {p.can("message.send") && (
        <Form label="Send" submit={async (f) => {
          await p.session.call("POST", path(p, "/messages"), {
            body: str(f, "body"),
            replyTo: reply?.messageId,
            requiresResponse: f.get("requires") ? true : undefined,
            attachments: f.getAll("attach").map(String).filter(Boolean),
          });
          setReply(null);
          msgs.reload();
        }}>
          {reply && <p className="note">{L("Replying to {name}:", { name: reply.senderName })} “{reply.body.slice(0, 80)}” <button type="button" className="btn" onClick={() => setReply(null)}>{L("Cancel reply")}</button></p>}
          <label>{L("Message")}<textarea name="body" required maxLength={4000} /></label>
          {shared.length > 0 && (
            <label>{L("Attach shared documents")}
              <select name="attach" multiple size={Math.min(4, shared.length)}>
                {shared.map((d) => <option key={d.documentId} value={d.documentId}>{d.originalFilename}</option>)}
              </select>
            </label>
          )}
          {p.can("task.create") && <label className="check"><input type="checkbox" name="requires" /> {L("Requires a response from the client")}</label>}
        </Form>
      )}
    </section>
  );
}

function DownloadButton(p: P & { documentId: string; version?: number; label: string }) {
  return (
    <Act run={async () => {
      const doc = p.version ? { currentVersion: p.version } : await p.session.call("GET", path(p, "/documents/" + p.documentId));
      const { url } = await p.session.call("GET", path(p, `/documents/${p.documentId}/versions/${doc.currentVersion}/download`));
      window.location.assign(url);
    }}>{L(p.label)}</Act>
  );
}

const types: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", txt: "text/plain" };
function Documents(p: P) {
  const docs = useData<Any[]>(() => p.session.call("GET", path(p, "/documents")), [p.matterId], 5000);
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{L("Evidence vault")}</h2>
        <p className="note">{L("Stored privately in AWS. Files are checked for size and type; no antivirus engine is connected in this demo. Being stored here does not make a file authentic, admissible or privileged.")}</p>
        {(docs.data ?? []).map((d) => (
          <div key={d.documentId} className="lb-card">
            <strong>{d.originalFilename}</strong> <Chip tone={d.visibility === "SHARED" ? undefined : "private"}>{d.visibility === "SHARED" ? L("Shared") : L("Lawyer only")}</Chip> <Chip>{words(d.category)}</Chip> <Chip>{L("Review: {status}", { status: words(d.reviewStatus) })}</Chip>
            <p><small>{L("Uploaded by {name}", { name: d.uploaderName })} · {when(d.uploadedAt)}</small></p>
            <ul className="lb-list">
              {d.versions.map((v: Any) => (
                <li key={v.version}>v{v.version} · {words(v.status)}{v.rejectionReason ? " (" + words(v.rejectionReason) + ")" : ""} {v.size ? "· " + Math.ceil(v.size / 1024) + " KB" : ""} {v.checksum && <small title={v.checksum}>· {v.checksum.slice(0, 19)}…</small>}
                  {v.status === "AVAILABLE" && <DownloadButton {...p} documentId={d.documentId} version={v.version} label="Download" />}
                </li>
              ))}
            </ul>
            <div className="flex">
              {p.can("document.share") && d.visibility !== "SHARED" && <Act run={async () => { if (confirm(L("Share this document with the client?"))) { await p.session.call("POST", path(p, `/documents/${d.documentId}/share`)); docs.reload(); } }}>{L("Share with client")}</Act>}
              {p.can("document.review") && ["REVIEWED", "NEEDS_CLARIFICATION"].map((s) => <Act key={s} run={async () => { await p.session.call("POST", path(p, `/documents/${d.documentId}/review`), { reviewStatus: s }); docs.reload(); }}>{L("Mark {status}", { status: words(s).toLowerCase() })}</Act>)}
            </div>
          </div>
        ))}
        {docs.data?.length === 0 && <p>{L("No documents you can see yet.")}</p>}
      </section>
      {p.can("document.upload") && (
        <section className="box">
          <h2>{L("Upload")}</h2>
          <Form label="Upload" submit={async (f) => {
            const file = f.get("file") as File;
            if (!file?.size) throw Error(L("Choose a file"));
            const type = types[file.name.split(".").pop()!.toLowerCase()];
            if (!type) throw Error(L("Use PDF, PNG, JPG, WebP or TXT"));
            const s = await p.session.call("POST", path(p, "/documents"), {
              filename: file.name, mimeType: type, size: file.size, category: str(f, "category"),
              description: str(f, "description"), visibility: p.lawyer ? str(f, "visibility") : undefined, documentId: str(f, "documentId"),
            });
            await p.session.upload(s.uploadUrl, file, type);
            docs.reload();
          }}>
            <label>{L("File (PDF, PNG, JPG, WebP or TXT · up to 10 MB)")}<input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt" required /></label>
            <label>{L("Category")}<select name="category">{["RECEIPT", "EVIDENCE", "LEGAL_NOTICE", "AGREEMENT", "ORDER", "CORRESPONDENCE", ...(p.lawyer ? ["RESEARCH", "DRAFT"] : []), "OTHER"].map((c) => <option key={c} value={c}>{words(c)}</option>)}</select></label>
            <label>{L("Description")}<input name="description" maxLength={300} /></label>
            {p.lawyer ? (
              <label>{L("Who can see it")}<select name="visibility" defaultValue="LAWYER_PRIVATE"><option value="LAWYER_PRIVATE">{L("Lawyer only (private)")}</option><option value="SHARED">{L("Shared with the client")}</option></select></label>
            ) : <small>{L("Your uploads are shared with your lawyer in this matter.")}</small>}
            <label>{L("New version of")}<select name="documentId" defaultValue=""><option value="">{L("— a new document —")}</option>{(docs.data ?? []).map((d) => <option key={d.documentId} value={d.documentId}>{d.originalFilename}</option>)}</select></label>
          </Form>
        </section>
      )}
    </div>
  );
}

function Findings(p: P) {
  const notes = useData<Any[]>(() => p.session.call("GET", path(p, "/notes")), [p.matterId], 8000);
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{p.lawyer ? L("Findings and private notes") : L("Updates from your lawyer")}</h2>
        {(notes.data ?? []).map((n) => (
          <div key={n.noteId} className={"lb-card " + (n.visibility === "SHARED_WITH_CLIENT" ? "" : "lb-private")}>
            <Chip tone={n.visibility === "SHARED_WITH_CLIENT" ? "ok" : "private"}>{n.visibility === "SHARED_WITH_CLIENT" ? L("Shared with client") : n.visibility === "TEAM_PRIVATE" ? L("Private · legal team") : L("Private · only you")}</Chip>
            {n.amends && <Chip>{L("Amends an earlier finding")}</Chip>}
            <p>{n.content}</p>
            <small>{n.authorName} · {when(n.publishedAt ?? n.createdAt)}</small>
            {p.can("finding.publish") && n.visibility !== "SHARED_WITH_CLIENT" && n.authorId === p.me.userId && (
              <Act run={async () => { if (confirm(L("Publish this note to the client? Published findings cannot be edited."))) { await p.session.call("POST", path(p, `/notes/${n.noteId}/publish`), { confirm: true }); notes.reload(); } }}>{L("Publish to client")}</Act>
            )}
          </div>
        ))}
        {notes.data?.length === 0 && <p>{L("Nothing yet.")}</p>}
      </section>
      {p.can("note.create.private") && (
        <section className="box">
          <h2>{L("New note")}</h2>
          <Form label="Save" submit={async (f) => {
            const visibility = str(f, "visibility");
            if (visibility === "SHARED_WITH_CLIENT" && !confirm(L("This finding will be visible to the client and cannot be edited. Publish?"))) return;
            await p.session.call("POST", path(p, "/notes"), { content: str(f, "content"), visibility, confirm: visibility === "SHARED_WITH_CLIENT" ? true : undefined });
            notes.reload();
          }}>
            <label>{L("Note")}<textarea name="content" required maxLength={5000} /></label>
            <label>{L("Visibility")}<select name="visibility" defaultValue="LAWYER_PRIVATE"><option value="LAWYER_PRIVATE">{L("Private · only me")}</option><option value="TEAM_PRIVATE">{L("Private · legal team")}</option><option value="SHARED_WITH_CLIENT">{L("Shared finding · visible to client")}</option></select></label>
          </Form>
        </section>
      )}
    </div>
  );
}

function Tasks(p: P) {
  const tasks = useData<Any[]>(() => p.session.call("GET", path(p, "/tasks")), [p.matterId], 6000);
  const docs = useData<Any[]>(() => p.session.call("GET", path(p, "/documents")), [p.matterId], 10000);
  const available = (docs.data ?? []).filter((d) => d.status === "AVAILABLE");
  const move = (t: Any, status: string, extra: Any = {}) => async () => { await p.session.call("POST", path(p, `/tasks/${t.taskId}/status`), { status, ...extra }); tasks.reload(); };
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{L("Tasks and document requests")}</h2>
        <p className="note">{L("Task due dates are workflow dates, not statutory or court deadlines.")}</p>
        {(tasks.data ?? []).map((t) => {
          const mine = t.assignee === p.me.userId;
          return (
            <div key={t.taskId} className="lb-card">
              <strong>{t.title}</strong> <Chip tone={t.status === "COMPLETED" ? "ok" : "warn"}>{words(t.status)}</Chip> {t.kind === "DOCUMENT_REQUEST" && <Chip>{L("Document request")}</Chip>} {t.overdue && <Chip tone="warn">{L("Overdue")}</Chip>}
              {t.instructions && <p>{t.instructions}</p>}
              <p><small>{L("For {name} · from {by}", { name: t.assigneeName, by: t.createdByName })}{t.dueDate ? " · " + L("due {date}", { date: t.dueDate }) : ""} · {L("{level} priority", { level: words(t.priority) })}</small></p>
              {t.clarification && t.status === "NEEDS_CLARIFICATION" && <p className="note">{L("Clarification needed: {note}", { note: t.clarification })}</p>}
              {t.submission && <p><small>{L("Submitted {time}", { time: when(t.submission.at) })}{t.submission.note ? ": " + t.submission.note : ""}{t.submission.documentIds.length ? " · " + L("{n} document(s)", { n: t.submission.documentIds.length }) : ""}</small></p>}
              <div className="flex">
                {mine && t.status === "OPEN" && <Act run={move(t, "IN_PROGRESS")}>{L("Start")}</Act>}
                {mine && ["OPEN", "IN_PROGRESS", "NEEDS_CLARIFICATION"].includes(t.status) && (
                  <details className="lb-submit">
                    <summary className="btn main">{L("Submit work")}</summary>
                    <Form label="Submit" submit={async (f) => move(t, "SUBMITTED", { note: str(f, "note"), documentIds: f.getAll("docs").map(String).filter(Boolean) })()}>
                      {available.length ? (
                        <label>{L("Documents")}<select name="docs" multiple size={3}>{available.map((d) => <option key={d.documentId} value={d.documentId}>{d.originalFilename}</option>)}</select></label>
                      ) : (
                        <p className="note">{L("Upload the file in Documents first, then attach it here.")}</p>
                      )}
                      <label>{L("Note")}<input name="note" maxLength={1000} /></label>
                    </Form>
                  </details>
                )}
                {p.can("task.review") && t.status === "SUBMITTED" && <Act main run={move(t, "COMPLETED")}>{L("Accept as complete")}</Act>}
                {p.can("task.review") && t.status === "SUBMITTED" && <Act run={async () => { const note = prompt(L("What needs clarifying?")); if (note) await move(t, "NEEDS_CLARIFICATION", { note })(); }}>{L("Ask for clarification")}</Act>}
                {p.can("task.review") && !["COMPLETED", "CANCELLED"].includes(t.status) && <Act run={move(t, "CANCELLED")}>{L("Cancel")}</Act>}
              </div>
            </div>
          );
        })}
        {tasks.data?.length === 0 && <p>{L("No tasks.")}</p>}
      </section>
      {p.can("task.create") && (
        <section className="box">
          <h2>{L("Assign a task")}</h2>
          <Form label="Assign" submit={async (f) => {
            await p.session.call("POST", path(p, "/tasks"), { title: str(f, "title"), instructions: str(f, "instructions"), assignee: str(f, "assignee"), dueDate: str(f, "dueDate"), kind: str(f, "kind"), priority: str(f, "priority"), documentName: f.get("kind") === "DOCUMENT_REQUEST" ? str(f, "title") : undefined });
            tasks.reload();
          }}>
            <label>{L("Kind")}<select name="kind"><option value="DOCUMENT_REQUEST">{L("Request a document")}</option><option value="TASK">{L("General task")}</option></select></label>
            <label>{L("Title")}<input name="title" required maxLength={160} placeholder={L("Purchase invoice")} /></label>
            <label>{L("Instructions")}<textarea name="instructions" maxLength={2000} /></label>
            <label>{L("Assign to")}<select name="assignee">{p.members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName} ({words(m.role).toLowerCase()})</option>)}</select></label>
            <label>{L("Due date (optional)")}<input type="date" name="dueDate" /></label>
            <label>{L("Priority")}<select name="priority" defaultValue="NORMAL">{["LOW", "NORMAL", "HIGH", "URGENT"].map((x) => <option key={x} value={x}>{words(x)}</option>)}</select></label>
          </Form>
        </section>
      )}
    </div>
  );
}

function Dates(p: P) {
  const dates = useData<Any[]>(() => p.session.call("GET", path(p, "/dates")), [p.matterId], 10000);
  const manager = p.can("deadline.manage");
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{L("Hearings and dates")}</h2>
        <p className="note">{L("Each date shows who entered it and where it came from. A date entered here is not verified by a court system unless its source says so.")}</p>
        {(dates.data ?? []).map((d) => (
          <div key={d.dateId} className="lb-card">
            <strong>{words(d.category)} · {d.date}{d.time ? " " + d.time : ""} IST</strong> {d.status === "CANCELLED" && <Chip tone="warn">{L("Cancelled")}</Chip>} {d.visibility === "TEAM" && <Chip tone="private">{L("Lawyer only")}</Chip>}
            <p>{d.description}</p>
            <p><Chip>{L(sourceLabel[d.source])}</Chip> <Chip tone={d.verification === "UNVERIFIED" ? "warn" : "ok"}>{d.verification === "UNVERIFIED" ? L("Not verified") : L("Verified by the lawyer")}</Chip> <small>{L("Entered by {name} ({role})", { name: d.enteredByName, role: words(d.enteredByRole).toLowerCase() })}{d.sourceReference ? " · " + d.sourceReference : ""}</small></p>
            <small>{L("Reminders {days} days before (in-app).", { days: d.reminderDays.join(", ") })}</small>
            {d.history.length > 0 && <details><summary>{L("Earlier values ({n})", { n: d.history.length })}</summary><ul>{d.history.map((h: Any, i: number) => <li key={i}>{h.date} {h.time ?? ""} · {L("changed {time}", { time: when(h.changedAt) })} · {h.reason}</li>)}</ul></details>}
            {(manager || d.enteredBy === p.me.userId) && d.status === "ACTIVE" && (
              <div className="flex">
                <Act run={async () => { const date = prompt(L("New date (YYYY-MM-DD)"), d.date); const reason = date && prompt(L("Reason for the change")); if (date && reason) { await p.session.call("PATCH", path(p, "/dates/" + d.dateId), { date, reason }); dates.reload(); } }}>{L("Change date")}</Act>
                <Act run={async () => { const reason = prompt(L("Reason for cancelling")); if (reason) { await p.session.call("PATCH", path(p, "/dates/" + d.dateId), { cancel: true, reason }); dates.reload(); } }}>{L("Cancel")}</Act>
              </div>
            )}
          </div>
        ))}
        {dates.data?.length === 0 && <p>{L("No dates yet.")}</p>}
      </section>
      <section className="box">
        <h2>{L("Add a date")}</h2>
        <Form label="Save date" submit={async (f) => {
          await p.session.call("POST", path(p, "/dates"), { category: str(f, "category"), date: str(f, "date"), time: str(f, "time"), description: str(f, "description"), source: manager ? str(f, "source") : "CLIENT_PROVIDED", verification: manager ? str(f, "verification") : "UNVERIFIED", visibility: manager ? str(f, "visibility") : undefined, sourceReference: str(f, "sourceReference") });
          dates.reload();
        }}>
          <label>{L("Kind")}<select name="category">{["HEARING", "FILING", "SUBMISSION", "CONSULTATION", "OTHER"].map((x) => <option key={x} value={x}>{words(x)}</option>)}</select></label>
          <label>{L("Date")}<input type="date" name="date" required /></label>
          <label>{L("Time (IST, optional)")}<input type="time" name="time" /></label>
          <label>{L("Description")}<input name="description" required maxLength={300} /></label>
          {manager ? (
            <>
              <label>{L("Source")}<select name="source">{["COURT_DOCUMENT", "LAWYER_CONFIRMED", "CLIENT_PROVIDED", "UNVERIFIED"].map((x) => <option key={x} value={x}>{L(sourceLabel[x])}</option>)}</select></label>
              <label>{L("Verification")}<select name="verification"><option value="UNVERIFIED">{L("Not verified")}</option><option value="LAWYER_VERIFIED">{L("I have verified it")}</option></select></label>
              <label>{L("Who can see it")}<select name="visibility"><option value="SHARED">{L("Shared with the client")}</option><option value="TEAM">{L("Lawyer only")}</option></select></label>
            </>
          ) : <small>{L("Dates you add are marked “Provided by the client · Not verified”.")}</small>}
          <label>{L("Source reference (optional)")}<input name="sourceReference" maxLength={200} placeholder={L("Notice of hearing, page 1")} /></label>
        </Form>
      </section>
    </div>
  );
}

function Appointments(p: P) {
  const appts = useData<Any[]>(() => p.session.call("GET", path(p, "/appointments")), [p.matterId], 6000);
  const respond = (a: Any, body: Any) => async () => { await p.session.call("POST", path(p, `/appointments/${a.appointmentId}/respond`), body); appts.reload(); };
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{L("Consultations")}</h2>
        {(appts.data ?? []).map((a) => (
          <div key={a.appointmentId} className="lb-card">
            <strong>{when(a.start)}</strong> · {L("{n} min", { n: a.durationMinutes })} <Chip tone={a.status === "CONFIRMED" ? "ok" : "warn"}>{words(a.status)}</Chip>
            {a.note && <p>{a.note}</p>}
            <details><summary>{L("History")}</summary><ul>{a.history.map((h: Any, i: number) => <li key={i}>{words(h.action)} · {when(h.start)} · {when(h.at)}</li>)}</ul></details>
            <div className="flex">
              {["PROPOSED", "COUNTER_PROPOSED"].includes(a.status) && a.proposedBy !== p.me.userId && <Act main run={respond(a, { action: "ACCEPT" })}>{L("Accept this time")}</Act>}
              {a.status !== "CANCELLED" && (
                <Form label="Suggest another time" submit={async (f) => respond(a, { action: "COUNTER", start: toIst(str(f, "start")!) })()}>
                  <label>{L("New time (IST)")}<input type="datetime-local" name="start" required /></label>
                </Form>
              )}
              {a.status !== "CANCELLED" && <Act run={respond(a, { action: "CANCEL" })}>{L("Cancel")}</Act>}
            </div>
          </div>
        ))}
        {appts.data?.length === 0 && <p>{L("No appointments.")}</p>}
      </section>
      {p.can("appointment.propose") && (
        <section className="box">
          <h2>{L("Propose a consultation")}</h2>
          <Form label="Propose" submit={async (f) => { await p.session.call("POST", path(p, "/appointments"), { start: toIst(str(f, "start")!), durationMinutes: Number(f.get("duration")), note: str(f, "note") }); appts.reload(); }}>
            <label>{L("Time (IST)")}<input type="datetime-local" name="start" required /></label>
            <label>{L("Length")}<select name="duration">{[30, 45, 60].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label>{L("Note")}<input name="note" maxLength={500} placeholder={L("Phone call")} /></label>
          </Form>
        </section>
      )}
    </div>
  );
}

function Drafts(p: P) {
  const drafts = useData<Any[]>(() => p.session.call("GET", path(p, "/drafts")), [p.matterId], 6000);
  const move = (d: Any, action: string, version?: number) => async () => { await p.session.call("POST", path(p, `/drafts/${d.draftId}/transition`), { action, version }); drafts.reload(); };
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{L("Drafts")}</h2>
        {(drafts.data ?? []).map((d) => {
          const latest = d.versions.at(-1);
          return (
            <div key={d.draftId} className="lb-card">
              <strong>{d.title}</strong> <Chip tone={d.status === "LAWYER_FINALISED" ? "ok" : "warn"}>{words(d.status)}</Chip>
              {d.versions.map((v: Any) => (
                <details key={v.version} open={v === latest}>
                  <summary>{L("Version {n}", { n: v.version })} {v.final && <Chip tone="ok">{L("Final")}</Chip>} {p.lawyer && !v.shared && <Chip tone="private">{L("Internal")}</Chip>} {v.shared && !v.final && <Chip>{L("Shared for review")}</Chip>} <small>{when(v.createdAt)}</small></summary>
                  <pre tabIndex={0} className="lb-draft">{v.body}</pre>
                  {d.comments.filter((c: Any) => c.version === v.version).map((c: Any) => (
                    <p key={c.commentId} className="note">{c.kind === "APPROVAL" ? "✔ " + c.approvalMeaning : "💬 " + c.text} <small>— {c.authorName}, {when(c.createdAt)}</small></p>
                  ))}
                </details>
              ))}
              {p.lawyer ? (
                <div className="flex">
                  {d.status === "DRAFT" && <Act run={move(d, "REVIEW")}>{L("Mark internal review")}</Act>}
                  {["DRAFT", "INTERNAL_REVIEW", "CLIENT_COMMENTED", "CLIENT_APPROVED"].includes(d.status) && !latest.shared && <Act main run={move(d, "SHARE", latest.version)}>{L("Share v{n} with client", { n: latest.version })}</Act>}
                  {!["LAWYER_FINALISED", "ARCHIVED"].includes(d.status) && <Act run={async () => { if (confirm(L("Finalise version {n}? It becomes the final document.", { n: latest.version }))) await move(d, "FINALISE", latest.version)(); }}>{L("Finalise v{n}", { n: latest.version })}</Act>}
                  {d.status === "LAWYER_FINALISED" && <Act run={move(d, "ARCHIVE")}>{L("Archive")}</Act>}
                  {!["LAWYER_FINALISED", "ARCHIVED"].includes(d.status) && (
                    <Form label="Save new version" submit={async (f) => { await p.session.call("POST", path(p, `/drafts/${d.draftId}/versions`), { body: str(f, "body") }); drafts.reload(); }}>
                      <label>{L("Revised text")}<textarea name="body" required rows={6} defaultValue={latest.body} /></label>
                    </Form>
                  )}
                </div>
              ) : ["SHARED_FOR_CLIENT_REVIEW", "CLIENT_COMMENTED"].includes(d.status) && (
                <>
                  <Form label="Send comment" submit={async (f) => { await p.session.call("POST", path(p, `/drafts/${d.draftId}/comments`), { version: d.sharedVersion, text: str(f, "text") }); drafts.reload(); }}>
                    <label>{L("Comment on version {n}", { n: d.sharedVersion })}<textarea name="text" required maxLength={2000} /></label>
                  </Form>
                  <p className="note">{L("Confirming tells your lawyer the facts in this version are accurate. It is not a signature and does not execute any document.")}</p>
                  <Act main run={async () => { await p.session.call("POST", path(p, `/drafts/${d.draftId}/comments`), { version: d.sharedVersion, approve: true }); drafts.reload(); }}>{L("Confirm facts are accurate")}</Act>
                </>
              )}
            </div>
          );
        })}
        {drafts.data?.length === 0 && <p>{p.lawyer ? L("No drafts yet.") : L("Your lawyer has not shared a draft yet.")}</p>}
      </section>
      {p.can("draft.create") && (
        <section className="box">
          <h2>{L("New draft")}</h2>
          <p className="note">{L("Drafts stay internal until you share a version.")}</p>
          <Form label="Save draft" submit={async (f) => { await p.session.call("POST", path(p, "/drafts"), { title: str(f, "title"), body: str(f, "body") }); drafts.reload(); }}>
            <label>{L("Title")}<input name="title" required maxLength={160} defaultValue="Reply to legal notice" /></label>
            <label>{L("Text")}<textarea name="body" required rows={8} /></label>
          </Form>
        </section>
      )}
    </div>
  );
}

function Timeline(p: P) {
  const events = useData<Any[]>(() => p.session.call("GET", path(p, "/timeline")), [p.matterId], 8000);
  const names = Object.fromEntries(p.members.map((m) => [m.userId, m.displayName]));
  return (
    <section className="box">
      <h2>{L("Timeline")}</h2>
      <ol className="lb-list">
        {(events.data ?? []).map((e) => (
          <li key={e.eventId}>
            <strong>{words(e.eventType)}</strong> {e.visibility === "TEAM" && <Chip tone="private">{L("Lawyer only")}</Chip>} {e.detail && <Chip>{words(e.detail)}</Chip>}
            <small> · {e.source === "SYSTEM" ? L("System") : names[e.actorId] ?? L("Former member")} · {when(e.timestamp)}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

// The code is a one-time secret: masked by default, revealed briefly on request,
// copied without display, and dropped from memory when done or after two minutes.
function InviteCode({ invite, done }: { invite: Any; done: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(done, 120000);
    return () => clearTimeout(t);
  }, [invite]);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(false), 15000);
    return () => clearTimeout(t);
  }, [shown]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(invite.code));
      toast.success(L("Code copied. Share it only with the person you invited."));
    } catch {
      toast.error(L("Copy failed. Use Show and share it directly."));
    }
  };
  return (
    <div className="lb-invite" role="status">
      <p>
        {L("Invitation code")}{" "}
        <code className="lb-code" aria-label={shown ? undefined : L("Hidden code")}>{shown ? String(invite.code) : "•••• •••• ••••"}</code>{" "}
        <small>{L("expires {time}", { time: when(invite.expiresAt) })}</small>
      </p>
      <div className="flex">
        <button type="button" className="btn" onClick={copy}>{L("Copy code")}</button>
        <button type="button" className="btn" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? L("Hide") : L("Show")}</button>
        <button type="button" className="btn" onClick={done}>{L("Done")}</button>
      </div>
      <p className={invite.inviteeEmail ? "note" : "note lb-warn"}>
        {invite.inviteeEmail
          ? L("Only {email} can use this code. It is shown here once and is not stored in readable form.", { email: String(invite.inviteeEmail) })
          : L("Anyone who has this code can join this matter until it expires. Prefer adding their email, and share the code privately.")}
      </p>
    </div>
  );
}

function People(p: P & { all: Any[] }) {
  const invites = useData<Any[]>(() => (p.can("member.invite") ? p.session.call("GET", path(p, "/invitations")) : Promise.resolve([])), [p.matterId], 10000);
  const [code, setCode] = useState<Any | null>(null);
  return (
    <div className="report secondary">
      <section className="box">
        <h2>{L("People")}</h2>
        {p.all.map((m) => (
          <div key={m.userId} className="lb-card">
            <strong>{m.displayName}</strong> · {words(m.role).toLowerCase()} {m.owner && <Chip>{L("Owner")}</Chip>} {m.membershipStatus !== "ACTIVE" && <Chip tone="warn">{words(m.membershipStatus)} {when(m.revokedAt)}</Chip>}
            {m.membershipStatus === "ACTIVE" && !m.owner && (p.can("member.revoke") || m.userId === p.me.userId) && (
              <Act run={async () => { if (confirm(m.userId === p.me.userId ? L("Leave this matter?") : L("Remove {name}'s access to this matter?", { name: m.displayName }))) { await p.session.call("DELETE", path(p, "/members/" + m.userId)); p.refresh(); } }}>{m.userId === p.me.userId ? L("Leave matter") : L("Revoke access")}</Act>
            )}
          </div>
        ))}
      </section>
      {p.can("member.invite") && (
        <section className="box">
          <h2>{p.lawyer ? L("Invite a client or co-counsel") : L("Invite a lawyer")}</h2>
          <Form label="Create invitation" submit={async (f) => setCode(await p.session.call("POST", path(p, "/invitations"), { email: str(f, "email"), role: p.lawyer ? str(f, "role") : undefined }))}>
            <label>{L("Their email (optional, restricts the invitation to that account)")}<input name="email" type="email" /></label>
            {p.lawyer && <label>{L("Join as")}<select name="role"><option value="CLIENT">{L("Client")}</option><option value="LAWYER">{L("Lawyer")}</option></select></label>}
          </Form>
          {code && <InviteCode invite={code} done={() => setCode(null)} />}
          <h3>{L("Invitations")}</h3>
          <ul className="lb-list">
            {(invites.data ?? []).map((i) => (
              <li key={i.invitationId}>{i.inviteeEmail ?? L("Code only")} · {words(i.role).toLowerCase()} · <Chip>{words(i.status)}</Chip> <small>{L("expires {time}", { time: when(i.expiresAt) })}</small>
                {i.status === "SENT" && <Act run={async () => { await p.session.call("POST", path(p, `/invitations/${i.invitationId}/revoke`)); invites.reload(); }}>{L("Revoke")}</Act>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Audit(p: P) {
  const rows = useData<Any[]>(() => p.session.call("GET", path(p, "/audit")), [p.matterId]);
  const names = Object.fromEntries(p.members.map((m) => [m.userId, m.displayName]));
  return (
    <section className="box">
      <h2>{L("Audit history")}</h2>
      <p className="note">{L("Metadata only: who did what, when, and whether it was allowed. No message or document content.")}</p>
      <ul className="lb-list">
        {(rows.data ?? []).map((a) => (
          <li key={a.auditEventId}>{words(a.action)} · {words(a.targetType)} <Chip tone={a.outcome === "DENIED" ? "warn" : undefined}>{words(a.outcome)}</Chip> <small>{names[a.actorId] ?? (a.actorId === "SYSTEM" ? L("System") : L("Another account"))} · {when(a.timestamp)}</small></li>
        ))}
      </ul>
    </section>
  );
}

// Authenticator-app enrolment. The secret is shown once and never stored here.
function QR({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 2 });
  return (
    <svg className="lb-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={L("QR code for your authenticator app")} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      {data.flatMap((row, y) => row.map((on, x) => (on ? <rect key={y * size + x} x={x} y={y} width={1} height={1} fill="#000" /> : null)))}
    </svg>
  );
}
function Security({ session }: { session: BridgeSession }) {
  const status = useData<boolean>(() => session.mfaEnabled(), []);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  return (
    <section className="box lb-security">
      <h2>{L("Two-step verification")} {status.data && <Chip tone="ok">{L("On")}</Chip>}</h2>
      {status.data === false && !setup && (
        <>
          <p>{L("Add a code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) each time you sign in.")}{session.lawyer ? " " + L("Strongly recommended for lawyer accounts.") : ""}</p>
          <Act main run={async () => setSetup(await session.startTotp())}>{L("Turn on")}</Act>
        </>
      )}
      {setup && (
        <>
          <p>{L("Scan this code with your authenticator app, or enter the key by hand. Then type the 6-digit code it shows.")}</p>
          <QR text={setup.uri} />
          <p><small>{L("Key:")} </small><code className="lb-code">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code></p>
          <Form label="Confirm code" submit={async (f) => { await session.confirmTotp(str(f, "code")!); setSetup(null); status.reload(); toast.success(L("Two-step verification is on")); }}>
            <label>{L("Code")}<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required /></label>
          </Form>
          <button className="btn" onClick={() => setSetup(null)}>{L("Cancel")}</button>
        </>
      )}
      {status.data && (
        <>
          <p>{L("You will be asked for a code from your authenticator app when you sign in.")}</p>
          <Act run={async () => { if (confirm(L("Turn off two-step verification?"))) { await session.disableTotp(); status.reload(); } }}>{L("Turn off")}</Act>
        </>
      )}
      {status.error && <p className="lb-error">{status.error}</p>}
    </section>
  );
}
