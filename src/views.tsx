import { BridgeWorkspace } from "./BridgeWorkspace";
import { LiveBridge, type MatterSeed } from "./LiveBridge";
import { type BridgeEvent, type BridgeEvents, type BridgeRole } from "./bridge";
import { useState, useEffect, useRef } from "react";
import { checkSample, type Check as CloudCheck } from "./cloud";
import { unchangedSample } from "./sample";
import {
  ArrowRight,
  ZoomIn,
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  Volume2,
  Square,
  Copy,
  Download,
  CalendarDays,
  Check,
  BookOpen,
  History,
  ShieldCheck,
} from "lucide-react";
import { type T, dateText } from "./languages";
import {
  notification,
  ids,
  primary,
  forums,
  type Kind,
  type Update,
  type Matter,
  errors,
  assess,
  rules,
  cases,
  shift,
  isDate,
} from "./engine";
import { type State, Aid, Modal } from "./common";
import { silence, speak } from "./audio";
function Source({ rule }: { rule: keyof typeof rules }) {
  return (
    <a href={rules[rule].href} rel="noreferrer" target="_blank">
      {rules[rule].title} <ExternalLink />
    </a>
  );
}
export function Review({
  state: s,
  setState: set,
  t,
  next,
}: {
  state: State;
  setState: (v: State) => void;
  t: T;
  next: () => void;
}) {
  const [page, turn] = useState(0),
    [zoom, show] = useState(false),
    [attempt, submit] = useState(false);
  const { paper: p, fields: d, kind } = s;
  const invalid = errors(d);
  const summary = useRef<HTMLDivElement>(null);
  const edit = (delta: Partial<State>) =>
    set({ ...s, ...delta, confirmed: false });
  const keys = ids.filter((k) => k !== "forum" || kind === "consumer");
  const pages =
    p.images.length > 1 ? (
      <div className="flex">
        {p.images.map((_, n) => (
          <button
            type="button"
            key={n}
            aria-label={"Page " + (n + 1)}
            className={n === page ? "btn main" : "btn"}
            onClick={() => turn(n)}
          >
            {n + 1}
          </button>
        ))}
      </div>
    ) : null;
  return (
    <>
      <h1 className="title">{t("verify")}</h1>
      <p>{t("hint")}</p>
      <section className="review">
        <div className="paper box">
          <div className="bar">
            <strong>{t("original")}</strong>
            {p.images.length > 0 && (
              <button onClick={() => show(true)}>
                <ZoomIn />
                {t("zoom")}
              </button>
            )}
          </div>
          {p.images.length ? (
            <>
              <button
                className="sourceimg"
                aria-label={t("zoom")}
                onClick={() => show(true)}
              >
                <img alt={t("original")} src={p.images[page]} />
              </button>
              {pages}
              <details>
                <summary>{t("raw")} · OCR</summary>
                <pre tabIndex={0}>{p.text || t("failed")}</pre>
              </details>
            </>
          ) : (
            <pre tabIndex={0}>{p.text}</pre>
          )}
          <small>{p.name || t("paste")}</small>
        </div>
        <form
          className="box form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(true);
            if (invalid.length || !s.confirmed) {
              setTimeout(() => summary.current?.focus(), 0);
              return;
            }
            next();
          }}
        >
          {attempt && (invalid.length > 0 || !s.confirmed) && (
            <div role="alert" tabIndex={-1} ref={summary}>
              {t(invalid.length ? "invalid" : "confirmed")}{" "}
              {invalid.map((id) => (
                <a href={"#" + id} key={id}>
                  {t(id)}{" "}
                </a>
              ))}
            </div>
          )}
          <small>
            {t(p.info.confidence === "low" ? "low" : "confirmType")}
          </small>
          <label>
            {t("kind")}
            <select
              value={kind}
              disabled={p.info.sensitive}
              onChange={(e) =>
                edit({ kind: e.target.value as Kind, anchor: false })
              }
            >
              {primary.map((k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
          {p.images.length > 0 && <small>{t("unreadable")}</small>}
          {!p.sample && kind !== "other" && (
            <label className="check">
              <input
                type="checkbox"
                checked={s.fictional}
                onChange={(e) =>
                  edit({ fictional: e.target.checked, anchor: false })
                }
              />
              {t("simulation")}
            </label>
          )}
          {keys.map((key) => {
            const crop = p.crops[key];
            const change = (v: string) =>
              edit({
                fields: { ...d, [key]: v },
                ...(key === "incident" ? { anchor: false } : {}),
              });
            const date = ["incident", "received", "notice"].includes(key);
            return (
              <div key={key}>
                <div className="labelrow">
                  <label htmlFor={key}>
                    {t(key === "amount" && kind === "cheque" ? "face" : key)}
                  </label>
                  {p.images.length > 0 && (
                    <button
                      type="button"
                      className="tiny"
                      onClick={() => {
                        turn(crop?.page ?? page);
                        show(true);
                      }}
                    >
                      <ZoomIn />
                      {crop ? "p. " + (crop.page + 1) : t("original")}
                    </button>
                  )}
                </div>
                <div className="field">
                  {crop?.image ? (
                    <button
                      className="crop"
                      type="button"
                      onClick={() => {
                        turn(crop.page);
                        show(true);
                      }}
                    >
                      <img src={crop.image} alt={crop.quote} />
                    </button>
                  ) : crop ? (
                    <span className="quote">{crop.quote}</span>
                  ) : null}
                  {key === "forum" ? (
                    <select
                      id={key}
                      value={d[key]}
                      onChange={(e) => change(e.target.value)}
                    >
                      <option value="">—</option>
                      {forums.map((x) => (
                        <option key={x} value={x}>
                          {t(x)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={key}
                      value={d[key]}
                      type={date ? "date" : "text"}
                      disabled={key === "incident" && s.uncertain}
                      maxLength={120}
                      inputMode={
                        key === "amount"
                          ? "decimal"
                          : key === "days"
                            ? "numeric"
                            : undefined
                      }
                      aria-invalid={invalid.includes(key)}
                      placeholder="—"
                      onChange={(e) => change(e.target.value)}
                    />
                  )}
                </div>
                {key === "incident" && (
                  <>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={s.uncertain}
                        onChange={(e) =>
                          edit({ uncertain: e.target.checked, anchor: false })
                        }
                      />
                      {t("uncertain")}
                    </label>
                    {kind === "consumer" &&
                      s.fictional &&
                      d.incident &&
                      !s.uncertain && (
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={s.anchor}
                            onChange={(e) => edit({ anchor: e.target.checked })}
                          />
                          {t("anchor")}
                        </label>
                      )}
                  </>
                )}
              </div>
            );
          })}
          <label className="check confirm">
            <input
              type="checkbox"
              checked={s.confirmed}
              onChange={(e) => set({ ...s, confirmed: e.target.checked })}
            />
            {t("confirmed")}
          </label>
          <button className="btn main full">
            {t("results")}
            <ArrowRight />
          </button>
        </form>
      </section>
      {zoom && (
        <Modal title={t("original")} close={() => show(false)}>
          {pages}
          <div className="zoom">
            <img alt={t("original")} src={p.images[page]} />
          </div>
        </Modal>
      )}
    </>
  );
}
function CopyText({ value, t }: { value: string; t: T }) {
  const [copied, set] = useState(false);
  useEffect(() => set(false), [value]);
  return (
    <div className="flex">
      <button
        className="btn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set(true);
            setTimeout(() => set(false), 2000);
          } catch {
            window.prompt(t("copy"), value);
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
        {t(copied ? "copied" : "copy")}
      </button>
      <a
        className="btn"
        download="NyayPath.txt"
        href={"data:text/plain;charset=utf-8," + encodeURIComponent(value)}
      >
        <Download />
        {t("download")}
      </a>
    </div>
  );
}
export function Report({
  state: s,
  updates,
  t,
  lang,
}: {
  state: State;
  updates: Update;
  t: T;
  lang: number;
}) {
  const { fields: d, kind: k } = s;
  const r = assess(k, d, updates, s.fictional, s.uncertain, s.anchor);
  const sample = unchangedSample(s, updates);
  const [status, setStatus] = useState<CloudCheck>("local");
  useEffect(() => {
    setStatus("local");
    if (sample === null) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    let active = true;
    setStatus("cloudWait");
    checkSample(
      sample,
      assess(s.kind, s.fields, updates, s.fictional, s.uncertain, s.anchor),
      controller.signal,
    )
      .then((value) => {
        if (active) setStatus(value);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [sample, s, updates]);
  const cheque = k === "cheque",
    ok = !r.reason;
  const lines = ids
    .filter((key) => d[key] && !(key === "incident" && s.uncertain))
    .map((key) => {
      const entry =
        key === "amount"
          ? "₹" +
            Number(d[key]).toLocaleString("en-IN", { maximumFractionDigits: 2 })
          : key === "forum"
            ? t(d[key])
            : isDate(d[key])
              ? dateText(d[key], lang)
              : d[key];
      return [t(key === "amount" && cheque ? "face" : key), entry];
    });
  const draft = [
    t("draft"),
    t("demo"),
    "",
    ...lines.map((x) => x.join(" — ")),
    "",
    t("reply"),
  ].join("\n");
  const general = r.reason === "unreviewed";
  const about = t(
    ok || general
      ? cheque
        ? "exCheque"
        : s.paper.sample && s.paper.info.kind === k
          ? "exConsumer"
          : "consumerTopic"
      : r.reason,
  );
  const period = t(cheque ? "paymentDate" : "period");
  const guidance = t(cheque ? "window" : "limit")
    .replace("{days}", String(rules.cheque.days))
    .replace("{years}", String(rules.consumer.years));
  const [playing, setPlay] = useState(false),
    [failure, setFail] = useState(false);
  useEffect(() => {
    setPlay(false);
    setFail(false);
    return silence;
  }, [lang]);
  function read() {
    if (playing) {
      silence();
      setPlay(false);
      return;
    }
    const script = [
      t("demo"),
      about,
      ok && d.days && t("demand") + " " + d.days + " " + t("day"),
      ok && r.deadline && period + " " + dateText(r.deadline, lang),
      ok && guidance,
      ...r.flags.map(t),
      ok ? t("verifyLaw") : t("aid"),
    ]
      .filter(Boolean)
      .join(". ");
    setPlay(true);
    setFail(false);
    speak(script, lang, () => setPlay(false)).catch(() => {
      setPlay(false);
      setFail(true);
    });
  }
  return (
    <>
      <div className="bar">
        <h1 className="title">
          {t(ok ? "summary" : general ? "info" : "refer")}
        </h1>
        {lang < 2 && (
          <button className="btn" onClick={read}>
            {playing ? <Square /> : <Volume2 />}
            {t(playing ? "stop" : "listen")}
          </button>
        )}
      </div>
      {failure && <p role="alert">{t("failed")}</p>}
      <p className="note">{t("demo")}</p>
      {sample !== null && status !== "local" && (
        <small role="status">{t(status)}</small>
      )}
      <div className="report">
        <div className="stack">
          <section className="box">
            <h2>{t(k)}</h2>
            <p>{about}</p>
            {general && (
              <>
                <p>{t("unreviewed")}</p>
                <p>
                  <Source rule={cheque ? "cheque" : "consumer"} />
                </p>
              </>
            )}
            {d.days && (
              <p>
                {t("demand")}{" "}
                <strong>
                  {d.days} {t("day")}
                </strong>
              </p>
            )}
            {ok && (
              <>
                <div className="highlight">
                  <small>{period}</small>
                  <h2>
                    {r.deadline ? dateText(r.deadline, lang) : t("noDate")}
                  </h2>
                  <p>{guidance}</p>
                  <Source rule={cheque ? "cheque" : "consumer"} />
                </div>
                {r.band && (
                  <p>
                    {t("band")} · <strong>{t(r.band)}</strong>
                    <br />
                    <Source rule="forum" />
                  </p>
                )}
                {r.era && (
                  <p>
                    {t("incident")} · {r.era} <Source rule="era" />
                  </p>
                )}
                <details>
                  <summary>{t("simple")}</summary>
                  <p>{t("plain")}</p>
                </details>
              </>
            )}
          </section>
          {r.flags.map((key) => (
            <section key={key} className="box warn">
              <h3>
                <AlertTriangle />
                {t("check")}
              </h3>
              <p>
                {t(key)} {t("verifyLaw")}
              </p>
              <Source
                rule={
                  key === "short"
                    ? "cheque"
                    : key === "mismatch"
                      ? "forum"
                      : "era"
                }
              />
            </section>
          ))}
          {!ok && (
            <section className="box">
              <Aid t={t} />
            </section>
          )}
          {k !== "other" && (
            <section className="box">
              <h2>{t("todo")}</h2>
              {[cheque ? "bank" : "goods", "proof", "verifyLaw"].map((i) => (
                <label className="check" key={i}>
                  <input type="checkbox" />
                  {t(i)}
                </label>
              ))}
            </section>
          )}
          {(ok || general) && (
            <section className="box">
              <h2>{t("draft")}</h2>
              <pre tabIndex={0}>{draft}</pre>
              <CopyText value={draft} t={t} />
            </section>
          )}
        </div>
        <aside className="stack">
          <section className="box">
            <h2>{t("facts")}</h2>
            {lines.map(([a, b]) => (
              <div key={a} className="pair">
                <span>{a}</span>
                <strong>{b}</strong>
              </div>
            ))}
            <CopyText
              value={lines.map((x) => x.join(" — ")).join("\n")}
              t={t}
            />
          </section>
          <section className="box">
            <details open>
              <summary>{t("sources")}</summary>
              {r.sourceKeys.map((key) => (
                <p key={key}>
                  <Source rule={key} />
                  <small>
                    {dateText(rules[key].from, lang)} →{" "}
                    {key === k && r.trace.through
                      ? dateText(r.trace.through, lang)
                      : "…"}
                  </small>
                </p>
              ))}
              <pre tabIndex={0}>{JSON.stringify(r.trace, null, 2)}</pre>
            </details>
          </section>
          {ok && (
            <>
              <section className="box">
                <h3>
                  <BookOpen />
                  {t("precedents")}
                </h3>
                {cases
                  .filter((c) => c.kind === k)
                  .map((c, i) => (
                    <details key={c.title} open={i < 2} lang="en">
                      <summary>{c.title}</summary>
                      <small>Supreme Court of India · {c.topic}</small>
                      <p>{c.note}</p>
                      <a href={c.href} target="_blank" rel="noreferrer">
                        Judgment <ExternalLink />
                      </a>
                    </details>
                  ))}
              </section>
              <section className="box">
                <Aid t={t} />
              </section>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
const matters = [
  [
    "10:30",
    "Rao v. WinterCare",
    "Consumer refund",
    "Forum to verify",
    "Seller to file the warranty terms.",
    "Bring the invoice and repair note.",
    "District Commission",
  ],
  [
    "12:15",
    "Malhotra v. Shah",
    "Cheque bounce",
    "Payment period",
    "Service of notice disputed.",
    "Bring the return memo and postal receipt.",
    "Magistrate Court",
  ],
  [
    "15:00",
    "Devi v. Hearth Home",
    "Consumer refund",
    "Pre-July 2024",
    "Parties requested time for settlement.",
    "Bring the written offer.",
    "State Commission",
  ],
];
const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
}).format(new Date());
export function Briefcase({
  t,
  lang,
  idx,
  pick,
  history,
  update,
  samplePacket,
  live,
  setLive,
  seed,
}: {
  t: T;
  lang: number;
  idx: number;
  pick: (idx: number) => void;
  history: BridgeEvents;
  update: (role: BridgeRole, event: BridgeEvent) => void;
  samplePacket?: string;
  live: boolean;
  setLive: (live: boolean) => void;
  seed?: MatterSeed;
}) {
  const switcher = (
    <div className="lb-tabs" role="tablist" aria-label={t("bridgeMode")}>
      <button role="tab" aria-selected={!live} className={live ? "" : "on"} onClick={() => setLive(false)}>
        {t("bridgeModeDemo")}
      </button>
      <button role="tab" aria-selected={live} className={live ? "on" : ""} onClick={() => setLive(true)}>
        {t("bridgeModeLive")}
      </button>
    </div>
  );
  if (live)
    return (
      <>
        <h1 className="title">{t("brief")}</h1>
        {switcher}
        <LiveBridge seed={seed} lang={lang} />
      </>
    );
  const item = matters[idx];
  const date = dateText(shift(today, 28 + idx), lang);
  const message = t("update") + " " + date + ".";
  return (
    <>
      <h1 className="title">{t("brief")}</h1>
      {switcher}
      <p>
        {t("sample")} · {dateText(today, lang)} · IST
      </p>
      <div className="report secondary">
        <div className="box" lang="en">
          <h2>Today’s matters</h2>
          {matters.map(([time, name, type], i) => (
            <button
              className={"matter " + (idx === i ? "chosen" : "")}
              key={name}
              onClick={() => pick(i)}
            >
              <strong>{time}</strong>
              <span>
                {name}
                <small>{type}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
        <section className="box">
          <h2>{item[1]}</h2>
          <p>
            {item[6]} · {item[3]}
          </p>
          <h3>
            <CalendarDays />
            {date}
          </h3>
          <h4>Last order · p. 1</h4>
          <p>
            Hearing adjourned.
            <br />
            {item[4]}
            <br />
            {item[5]}
          </p>
          <details>
            <summary>View fictional source</summary>
            <pre tabIndex={0}>
              {item[1]} · {item[6]}
              {"\n"}Hearing adjourned to {date}. {item[4]} {item[5]}
            </pre>
          </details>
        </section>
      </div>
      <BridgeWorkspace
        key={idx}
        {...{ t, history, update, samplePacket, message }}
      />
    </>
  );
}
export function Watcher({
  t,
  updates,
  save,
}: {
  t: T;
  updates: Update;
  save: (u: Update) => void;
}) {
  const [kind, pick] = useState<Matter>("consumer"),
    [start, set] = useState("2026-12-01");
  const ticket = updates[kind];
  const eligible = isDate(start) && start > rules[kind].from;
  return (
    <>
      <h1 className="title">{t("updates")}</h1>
      <p>{t("local")} · Simulated alerts only. No live monitoring.</p>
      <div className="report secondary" lang="en">
        <section className="box form">
          <h2>Simulate a law change</h2>
          <p>
            Flag a rule for review. Test the sample before and after the
            selected date to see how historical versions stay available.
          </p>
          <label>
            Scenario
            <select
              value={kind}
              onChange={(e) => pick(e.target.value as Matter)}
            >
              <option value="consumer">{t("consumer")}</option>
              <option value="cheque">{t("cheque")}</option>
            </select>
          </label>
          <label>
            Proposed effective date
            <input
              type="date"
              value={start}
              min={shift(rules[kind].from, 1)}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button
            disabled={!eligible || !!ticket}
            className="btn main"
            onClick={async () =>
              save({ ...updates, [kind]: await notification(kind, start) })
            }
          >
            <History />
            Run change check
          </button>
          {ticket && (
            <button
              className="btn"
              onClick={() => {
                const rest = { ...updates };
                delete rest[kind];
                save(rest);
              }}
            >
              Reset this simulation
            </button>
          )}
        </section>
        <div className="stack">
          {(["consumer", "cheque"] as Matter[]).map((k) => (
            <section key={k} className={"box " + (updates[k] ? "warn" : "")}>
              <h3>
                {updates[k] ? <AlertTriangle /> : <ShieldCheck />}
                {t(k)}
              </h3>
              <p>
                <Source rule={k} />
              </p>
              <div>
                {rules[k].from} →{" "}
                {updates[k] ? shift(updates[k]!.start, -1) : "Open"}
              </div>
              {updates[k] && (
                <div role="status">
                  <h4>Under review · {updates[k]!.start}</h4>Ticket{" "}
                  {rules[k].id}-{updates[k]!.fingerprint} · Outputs paused for
                  affected dates. Human approval required.
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
