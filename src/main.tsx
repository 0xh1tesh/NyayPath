import { advanceBridge, type BridgeEvents } from "./bridge";
import { evaluateSample, unchangedSample } from "./sample";
import type { MatterSeed } from "./LiveBridge";
import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Globe2,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  FileUp,
  FileText,
  Camera,
  Mic,
  ShieldCheck,
  CloudUpload,
  ArrowUpRight,
  ChevronRight,
  ShoppingBag,
  Landmark,
  House,
  LockKeyhole,
  X,
  Square,
  LoaderCircle,
  Phone,
  Menu,
  BookOpen,
} from "lucide-react";
import { locales, languages, translate, type T } from "./languages";
import { Aid, Modal, type State } from "./common";
import { ids, type Update } from "./engine";
import { readDoc, sampleDoc, typed, type Paper } from "./reader";
import { dictate, silence, captureSpeech } from "./audio";
import { Review, Report, Briefcase, Watcher } from "./views";
import { Landing } from "./Landing";
import { Toaster } from "sonner";
import "@fontsource/eb-garamond/latin-500.css";
import "@fontsource/eb-garamond/latin-600.css";
import "@fontsource/eb-garamond/latin-500-italic.css";
import "@fontsource/lato/latin-400.css";
import "@fontsource/lato/latin-700.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-telugu/telugu-400.css";
import "@fontsource/noto-sans-tamil/tamil-400.css";
import "@fontsource/noto-sans-kannada/kannada-400.css";
import "@fontsource/noto-sans-bengali/bengali-400.css";
import "@fontsource/noto-sans-malayalam/malayalam-400.css";
import "./style.css";
type Section = "home" | "reader" | "brief" | "updates";
function CameraView({
  t,
  close,
  read,
  pick,
}: {
  t: T;
  close: () => void;
  read: (file: File) => void;
  pick: () => void;
}) {
  const [ready, setReady] = useState(false),
    [failed, fail] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stream: MediaStream | undefined,
      active = true;
    async function connect() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
          },
          audio: false,
        });
        if (!active || !video.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current.srcObject = stream;
      } catch {
        if (active) fail(true);
      }
    }
    connect();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  function capture() {
    const v = video.current!;
    const frame = document.createElement("canvas");
    frame.width = v.videoWidth;
    frame.height = v.videoHeight;
    frame.getContext("2d")!.drawImage(v, 0, 0);
    frame.toBlob((blob) => {
      if (!video.current) return;
      if (!blob) {
        fail(true);
        return;
      }
      close();
      read(new File([blob], "notice.png", { type: blob.type }));
    }, "image/png");
  }
  return (
    <Modal title={t("photo")} close={close}>
      {failed ? (
        <p role="alert">{t("cameraError")}</p>
      ) : (
        <video
          autoPlay
          playsInline
          muted
          ref={video}
          style={{ width: "100%", maxHeight: "55vh" }}
          onCanPlay={() => setReady(true)}
        />
      )}
      <div className="flex">
        {!failed && (
          <button disabled={!ready} className="btn main" onClick={capture}>
            <Camera />
            {t("capture")}
          </button>
        )}
        <button
          className="btn"
          onClick={() => {
            close();
            pick();
          }}
        >
          {t("pickPhoto")}
        </button>
      </div>
    </Modal>
  );
}
function Intake({
  t,
  lang,
  open,
}: {
  t: T;
  lang: number;
  open: (p: Paper) => void;
}) {
  const [showCamera, setCamera] = useState(false);
  const [voiceText, setVoiceText] = useState(false);
  const [tab, setTab] = useState(0),
    [text, setText] = useState(""),
    [problem, error] = useState(""),
    [busy, setBusy] = useState(""),
    [drag, setDrag] = useState(false),
    [recording, setRec] = useState(false);
  const upload = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null),
    abort = useRef<AbortController | null>(null),
    rec = useRef<Awaited<ReturnType<typeof captureSpeech>> | null>(null),
    timer = useRef<number>(0);
  function cancel() {
    abort.current?.abort();
    window.clearTimeout(timer.current);
    rec.current?.stop();
    setBusy("");
    setRec(false);
    error("");
  }
  useEffect(() => cancel, []);
  async function scan(file?: File) {
    if (!file) return;
    cancel();
    const c = (abort.current = new AbortController());
    setBusy("…");
    try {
      const paper = await readDoc(
        file,
        lang,
        (n) => {
          if (!c.signal.aborted) setBusy(n + "%");
        },
        c.signal,
      );
      if (!c.signal.aborted) open(paper);
    } catch (e) {
      if (!c.signal.aborted)
        error(
          e instanceof Error && ["size", "format"].includes(e.message)
            ? "file"
            : "failed",
        );
    } finally {
      if (!c.signal.aborted) setBusy("");
    }
  }
  async function record() {
    cancel();
    const c = (abort.current = new AbortController());
    let stream: MediaStream | undefined;
    try {
      setBusy("…");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (c.signal.aborted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = (rec.current = await captureSpeech(stream, async (audio) => {
        window.clearTimeout(timer.current);

        if (c.signal.aborted) return;
        setRec(false);
        setBusy("…");
        try {
          const result = await dictate(audio, lang, c.signal);
          if (!c.signal.aborted) {
            setVoiceText(true);
            setText(result);
            setTab(1);
          }
        } catch {
          if (!c.signal.aborted) error("failed");
        } finally {
          if (!c.signal.aborted) setBusy("");
        }
      }));
      if (c.signal.aborted) {
        r.stop();
        return;
      }
      setRec(true);
      setBusy("");
      timer.current = window.setTimeout(() => {
        r.stop();
      }, 25000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (!c.signal.aborted) {
        error("failed");
        setBusy("");
      }
    }
  }
  return (
    <>
      <section className="hero">
        <div>
          <h1>
            {t("a")}
            <br />
            <em>{t("b")}</em>
          </h1>
          <p>{t("intro")}</p>
        </div>
        <img src="/court.png" alt="" />
      </section>
      <section className="desk">
        <div className="inputzone">
          <div className="tabs">
            {[FileUp, FileText, Mic].map((Icon, i) => (
              <button
                key={i}
                aria-pressed={tab === i}
                onClick={() => {
                  cancel();
                  setTab(i);
                }}
              >
                <Icon />
                {t(["upload", "paste", "voice"][i])}
              </button>
            ))}
          </div>
          {busy ? (
            <div className="drop">
              <LoaderCircle className="spin" />
              <strong role="status">
                {t("busy")} {busy === "…" ? "" : busy}
              </strong>
              <button className="btn" onClick={cancel}>
                {t("cancel")}
              </button>
            </div>
          ) : tab === 0 ? (
            <div
              className={"drop " + (drag ? "drag" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                scan(e.dataTransfer.files[0]);
              }}
            >
              <CloudUpload className="cloud" />
              <strong>{t("drop")}</strong>
              <span className="meta">{t("file")}</span>
              <div className="flex">
                <button
                  className="btn main"
                  onClick={() => upload.current?.click()}
                >
                  <FileUp />
                  {t("choose")}
                </button>
                <button className="btn" onClick={() => setCamera(true)}>
                  <Camera />
                  {t("photo")}
                </button>
              </div>
              {showCamera && (
                <CameraView
                  t={t}
                  close={() => setCamera(false)}
                  read={scan}
                  pick={() => camera.current?.click()}
                />
              )}
              <input
                ref={upload}
                type="file"
                hidden
                accept=".pdf,.png,.jpeg,.jpg,.webp"
                onChange={(e) => {
                  scan(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <input
                ref={camera}
                type="file"
                hidden
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  scan(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          ) : tab === 1 ? (
            <div className="paste">
              {voiceText && <small>{t("transcript")}</small>}
              <textarea
                maxLength={30000}
                aria-label={t("type")}
                placeholder={t("type")}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button
                className="btn main"
                disabled={!text.trim()}
                onClick={() => open(typed(text))}
              >
                {t("next")}
                <ArrowRight />
              </button>
            </div>
          ) : (
            <div className="drop">
              <Mic className={"cloud " + (recording ? "red" : "")} />
              <p>{t("dictate")}</p>
              <button
                className="btn main"
                onClick={() => (recording ? rec.current?.stop() : record())}
              >
                {recording ? <Square /> : <Mic />}
                {t(recording ? "stop" : "record")}
              </button>
            </div>
          )}
          {problem && <p role="alert">{t(problem)}</p>}
          <div className="privacy">
            <LockKeyhole />
            {t("privacy")}
          </div>
        </div>
        <aside className="examples">
          <h2>{t("samples")}</h2>
          {[ShoppingBag, Landmark, House].map((Icon, i) => (
            <button
              className="sample"
              key={i}
              onClick={() => open(sampleDoc(i))}
            >
              <span className={"tile tile" + i}>
                <Icon />
              </span>
              <span>
                <strong>{t(["refund", "cheque", "rent"][i])}</strong>
                <small>{t(["heater", "payment", "beyond"][i])}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </aside>
      </section>
    </>
  );
}
// Returning from Google sign-in: reopen the live Bridge. Mirrors oauthReturn() in bridgeClient.
const oauthBack = () => new URLSearchParams(location.search).has("state") && !!sessionStorage.getItem("bridge-oauth");
const savedLang = () => {
  const n = Number(sessionStorage.getItem("nyaypath-lang"));
  return Number.isInteger(n) && n > 0 && n < languages.length ? n : 0;
};
function App() {
  const [lang, setLang] = useState(savedLang),
    [section, setSection] = useState<Section>(() => (oauthBack() ? "brief" : "home")),
    [state, setState] = useState<State | null>(null),
    [result, setResult] = useState(false),
    [aid, showAid] = useState(false),
    [menu, setMenu] = useState(false);
  const [matter, setMatter] = useState(0);
  const [bridge, setBridge] = useState<Record<number, BridgeEvents>>({});
  const [packets, setPackets] = useState<Record<number, string>>({});
  const [live, setLive] = useState(oauthBack);
  const [seed, setSeed] = useState<MatterSeed>();
  const [updates, setUpdates] = useState<Update>(() => {
    try {
      return JSON.parse(sessionStorage.getItem("demo-updates") || "{}");
    } catch {
      return {};
    }
  });
  const t = translate(lang);
  const handoffSample =
    state && result ? unchangedSample(state, updates) : null;
  function openHandoff() {
    if (!state || (handoffSample !== 0 && handoffSample !== 1)) return;
    const { amount, notice, received, incident } = state.fields;
    const packet = [
      [t("amount"), amount ? "₹" + amount : ""],
      [t("notice"), notice],
      [t("received"), received],
      [t("incident"), incident],
    ]
      .filter(([, value]) => value)
      .map(([label, value]) => label + " — " + value)
      .join("\n");
    setPackets((current) => ({ ...current, [handoffSample]: packet }));
    setMatter(handoffSample);
    setLive(false);
    go("brief");
  }
  // Only confirmed fields of an unchanged built-in sample and rule references
  // leave the browser, and only after the user signs in and creates the matter.
  function openLive() {
    if (!state || (handoffSample !== 0 && handoffSample !== 1)) return;
    const decision = evaluateSample(handoffSample);
    setSeed({
      title: ["Consumer Refund Dispute", "Cheque Bounce Notice"][handoffSample],
      matterType: ["CONSUMER_DISPUTE", "CHEQUE_BOUNCE"][handoffSample],
      description: "Opened from a confirmed fictional NyayPath sample notice.",
      analysis: {
        analysisId: "SAMPLE-" + handoffSample,
        documentType: String(state.kind).slice(0, 40),
        analysisStatus: "SAMPLE",
        confirmedFields: ids
          .filter((key) => state.fields[key])
          .map((key) => ({
            fieldId: String(key),
            value: String(state.fields[key]).slice(0, 200),
            confirmationStatus: "USER_CONFIRMED",
          })),
        ruleEvaluation: {
          status: "COMPLETED",
          ruleVersion: String(decision.trace.version ?? "").slice(0, 40),
          route: String(decision.trace.route ?? "").slice(0, 40),
          flags: decision.flags.map(String),
        },
        sourceReferences: decision.sourceKeys.map(String),
      },
    });
    setLive(true);
    go("brief");
  }

  useEffect(() => {
    document.documentElement.lang = locales[lang];
    sessionStorage.setItem("nyaypath-lang", String(lang));
    silence();
  }, [lang]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector("main")?.focus({ preventScroll: true });
    silence();
  }, [section, !!state, result]);
  function go(where: Section) {
    setSection(where);
    setMenu(false);
  }
  function reset() {
    setState(null);
    setResult(false);
    go("reader");
  }
  const nav = (["reader", "brief", "updates"] as Section[]).map((k) => (
    <button
      key={k}
      className={section === k ? "active" : ""}
      onClick={() => go(k)}
    >
      {t(k)}
    </button>
  ));
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <div className="wrap head">
          <button className="brand" onClick={() => go("home")}>
            <img src="/mark.svg" alt="" />
            NyayPath
          </button>
          <nav>{nav}</nav>
          <div className="tools">
            <label className="language">
              <Globe2 />
              {languages[lang]}
              <ChevronDown />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLang(+e.target.value)}
              >
                {languages.map((l, i) => (
                  <option key={l} value={i}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="help"
              aria-label={t("help")}
              onClick={() => showAid(true)}
            >
              <Phone />
              <span>{t("help")}</span>
            </button>
            <button
              className="hamb"
              aria-expanded={menu}
              aria-label="Menu"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && <div className="mobileNav">{nav}</div>}
      </header>
      <main id="main" className="wrap" tabIndex={-1}>
        {section === "home" ? (
          <Landing
            t={t}
            read={() => go("reader")}
            bridge={() => {
              setLive(true);
              go("brief");
            }}
          />
        ) : section === "reader" ? (
          !state ? (
            <Intake
              t={t}
              lang={lang}
              open={(paper) =>
                setState({
                  paper,
                  fields: paper.info.data,
                  kind: paper.info.kind,
                  fictional: paper.sample,
                  anchor: paper.sample && !paper.info.sensitive,
                  uncertain: false,
                  confirmed: false,
                })
              }
            />
          ) : (
            <>
              <div className="bar steps">
                <button onClick={() => (result ? setResult(false) : reset())}>
                  <ArrowLeft />
                  {t(result ? "edit" : "back")}
                </button>
                <span>
                  {state.fictional ? t("sample") : t("local")} ·{" "}
                  {result ? "3" : "2"} / 3
                </span>
                <button onClick={reset}>
                  {t("new")}
                  <X />
                </button>
              </div>
              {result ? (
                <>
                  <Report {...{ state, updates, t, lang }} />
                  {(handoffSample === 0 || handoffSample === 1) && (
                    <div className="flex">
                      <button className="btn main" onClick={openHandoff}>
                        {t("bridgeOpen")}
                      </button>
                      <button className="btn" onClick={openLive}>
                        {t("bridgeOpenLive")}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <Review
                  {...{ state, setState, t }}
                  next={() => setResult(true)}
                />
              )}
            </>
          )
        ) : section === "brief" ? (
          <Briefcase
            t={t}
            lang={lang}
            idx={matter}
            pick={setMatter}
            history={bridge[matter] ?? []}
            samplePacket={packets[matter]}
            live={live}
            setLive={setLive}
            seed={seed}
            update={(role, event) =>
              setBridge((current) => {
                const history = current[matter] ?? [];
                const next = advanceBridge(history, role, event);
                return next === history
                  ? current
                  : { ...current, [matter]: next };
              })
            }
          />
        ) : (
          <Watcher
            t={t}
            updates={updates}
            save={(u) => {
              setUpdates(u);
              sessionStorage.setItem("demo-updates", JSON.stringify(u));
            }}
          />
        )}
      </main>
      <Toaster position="bottom-center" toastOptions={{ className: "lb-toast" }} />
      <footer className="wrap">
        <span>
          <ShieldCheck />
          {t("disclaimer")}
        </span>
        <button onClick={() => showAid(true)}>
          <BookOpen />
          {t("help")}
          <ArrowUpRight />
        </button>
      </footer>
      {aid && (
        <Modal title="NALSA · DLSA" close={() => showAid(false)}>
          <Aid t={t} />
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
