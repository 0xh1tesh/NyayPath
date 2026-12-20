// Landing page: what NyayPath is, how it works and where to start.
// GSAP is loaded lazily and only when the visitor allows motion; without it
// every element is already in its final, readable state.
import { useEffect, useRef } from "react";
import {
  AlarmClock,
  ArrowRight,
  Cloud,
  Cpu,
  Database,
  FileCheck2,
  Globe,
  HardDrive,
  KeyRound,
  Mic,
  Scale,
  ScanText,
  Smartphone,
  Waypoints,
  Workflow,
  BookOpenText,
  FileSearch,
  Handshake,
  Lock,
  MapPin,
  ScrollText,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import type { T } from "./languages";

const steps = [
  { icon: BookOpenText, title: "l_s1t", text: "l_s1" },
  { icon: FileSearch, title: "l_s2t", text: "l_s2" },
  { icon: ScrollText, title: "l_s3t", text: "l_s3" },
  { icon: Handshake, title: "l_s4t", text: "l_s4" },
];
const trust = [
  { icon: Lock, text: "l_t1" },
  { icon: UserCheck, text: "l_t2" },
  { icon: ShieldCheck, text: "l_t3" },
  { icon: MapPin, text: "l_t4" },
];
// Service names stay in English in every language; their roles are translated.
type Node = { icon: typeof Cloud; name: string; role: string; kind: "edge" | "compute" | "data" | "auth" };
const device: Node[] = [
  { icon: ScanText, name: "PDF.js + Tesseract", role: "a_ocr", kind: "compute" },
  { icon: Mic, name: "Whisper (WebAssembly)", role: "a_voice", kind: "compute" },
  { icon: Scale, name: "Rules engine", role: "a_rules", kind: "compute" },
];
const sample: Node[] = [
  { icon: Waypoints, name: "API Gateway", role: "a_api", kind: "edge" },
  { icon: Cpu, name: "Lambda", role: "a_quota", kind: "compute" },
  { icon: Workflow, name: "Step Functions", role: "a_sfn", kind: "compute" },
  { icon: Database, name: "DynamoDB", role: "a_trace", kind: "data" },
];
const bridgeFlow: Node[] = [
  { icon: KeyRound, name: "Cognito", role: "a_auth", kind: "auth" },
  { icon: Waypoints, name: "API Gateway + JWT", role: "a_jwt", kind: "edge" },
  { icon: Cpu, name: "Lambda", role: "a_fn", kind: "compute" },
];
const bridgeData: Node[] = [
  { icon: Database, name: "DynamoDB", role: "a_db", kind: "data" },
  { icon: HardDrive, name: "S3", role: "a_s3", kind: "data" },
];
const jobs: Node[] = [
  { icon: FileCheck2, name: "S3 → Lambda", role: "a_scan", kind: "compute" },
  { icon: AlarmClock, name: "EventBridge → Lambda", role: "a_remind", kind: "compute" },
];
function ArchNode({ n, t }: { n: Node; t: T }) {
  const Icon = n.icon;
  return (
    <li className={`ld-node ld-${n.kind}`}>
      <Icon aria-hidden="true" />
      <span>
        <strong lang="en">{n.name}</strong>
        <small>{t(n.role)}</small>
      </span>
    </li>
  );
}
function Flow({ nodes, t, label }: { nodes: Node[]; t: T; label: string }) {
  return (
    <ol className="ld-flow" aria-label={label}>
      {nodes.map((n) => (
        <ArchNode key={n.name + n.role} n={n} t={t} />
      ))}
    </ol>
  );
}

export function Landing({
  t,
  read,
  bridge,
}: {
  t: T;
  read: () => void;
  bridge: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    let revert = () => {};
    let gone = false;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
      ([{ gsap }, { ScrollTrigger }]) => {
        if (gone || !root.current) return;
        gsap.registerPlugin(ScrollTrigger);
        const ctx = gsap.context(() => {
          gsap.from(".ld-hero > div > *", { y: 24, opacity: 0, duration: 0.7, stagger: 0.09, ease: "power2.out" });
          gsap.from(".ld-paper", { y: 40, rotate: -4, opacity: 0, duration: 0.9, delay: 0.2, ease: "power3.out" });
          gsap.to(".ld-paper", {
            yPercent: -12,
            ease: "none",
            scrollTrigger: { trigger: ".ld-hero", start: "top top", end: "bottom top", scrub: true },
          });
          gsap.fromTo(
            ".ld-rail i",
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: "none",
              scrollTrigger: { trigger: ".ld-steps", start: "top 70%", end: "bottom 60%", scrub: true },
            },
          );
          ScrollTrigger.batch(".ld-step, .ld-trust li, .ld-zone, .ld-node, .ld-link", {
            start: "top 88%",
            once: true,
            onEnter: (items) =>
              gsap.from(items, { y: 28, opacity: 0, duration: 0.6, stagger: 0.08, ease: "power2.out" }),
          });
        }, root);
        revert = () => ctx.revert();
      },
    );
    return () => {
      gone = true;
      revert();
    };
  }, []);
  return (
    <div className="ld" ref={root}>
      <section className="ld-hero">
        <div>
          <p className="ld-kicker">{t("l_kicker")}</p>
          <h1>
            {t("l_title1")}
            <br />
            <em>{t("l_title2")}</em>
          </h1>
          <p className="ld-intro">{t("l_intro")}</p>
          <div className="ld-cta">
            <button className="btn main" onClick={read}>
              {t("l_read")}
              <ArrowRight />
            </button>
            <button className="btn" onClick={bridge}>
              {t("l_live")}
            </button>
          </div>
          <p className="ld-small">{t("l_fictional")}</p>
        </div>
        <figure className="ld-paper" aria-hidden="true">
          <div className="ld-sheet">
            <b>LEGAL NOTICE</b>
            <span />
            <span />
            <span className="short" />
            <mark>₹ 18,499 · 15 days</mark>
            <span />
            <span className="short" />
          </div>
          <div className="ld-card">
            <small>{t("l_cardLabel")}</small>
            <strong>{t("l_cardValue")}</strong>
          </div>
        </figure>
      </section>

      <section className="ld-section" aria-labelledby="ld-how">
        <h2 id="ld-how">{t("l_how")}</h2>
        <div className="ld-steps">
          <div className="ld-rail" aria-hidden="true">
            <i />
          </div>
          <ol>
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="ld-step">
              <span className="ld-num" aria-hidden="true">
                <Icon />
              </span>
              <div>
                <h3>
                  <span className="ld-index">{i + 1}.</span> {t(title)}
                </h3>
                <p>{t(text)}</p>
              </div>
            </li>
          ))}
          </ol>
        </div>
      </section>

      <section className="ld-section" aria-labelledby="ld-trust">
        <h2 id="ld-trust">{t("l_trust")}</h2>
        <ul className="ld-trust">
          {trust.map(({ icon: Icon, text }) => (
            <li key={text}>
              <Icon aria-hidden="true" />
              <span>{t(text)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="ld-section" aria-labelledby="ld-arch">
        <h2 id="ld-arch">{t("l_arch")}</h2>
        <p className="ld-lead">{t("a_lead")}</p>
        <div className="ld-arch">
          <div className="ld-zone ld-device">
            <h3>
              <Smartphone aria-hidden="true" />
              {t("l_laneDevice")}
            </h3>
            <Flow nodes={device} t={t} label={t("l_laneDevice")} />
            <p className="ld-never">
              <Lock aria-hidden="true" />
              {t("a_never")}
            </p>
          </div>
          <div className="ld-links" aria-hidden="true">
            <span className="ld-link">{t("a_cSample")}</span>
            <span className="ld-link">{t("a_cFacts")}</span>
          </div>
          <div className="ld-zone ld-aws">
            <h3>
              <Cloud aria-hidden="true" />
              <span lang="en">AWS · Mumbai (ap-south-1)</span>
            </h3>
            <p className="ld-host">
              <Globe aria-hidden="true" />
              <strong lang="en">Amplify Hosting</strong>
              <span>{t("a_host")}</span>
            </p>
            <div className="ld-lane">
              <h4>{t("l_laneSample")}</h4>
              <Flow nodes={sample} t={t} label={t("l_laneSample")} />
            </div>
            <div className="ld-lane">
              <h4>{t("l_laneBridge")}</h4>
              <div className="ld-bridge">
                <Flow nodes={bridgeFlow} t={t} label={t("l_laneBridge")} />
                <ul className="ld-stores">
                  {bridgeData.map((n) => (
                    <ArchNode key={n.name} n={n} t={t} />
                  ))}
                </ul>
              </div>
            </div>
            <div className="ld-lane">
              <h4>{t("a_jobs")}</h4>
              <ul className="ld-jobs">
                {jobs.map((n) => (
                  <ArchNode key={n.name} n={n} t={t} />
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="ld-final">
        <h2>{t("l_final")}</h2>
        <div className="ld-cta">
          <button className="btn main" onClick={read}>
            {t("l_read")}
            <ArrowRight />
          </button>
          <button className="btn" onClick={bridge}>
            {t("l_live")}
          </button>
        </div>
      </section>
    </div>
  );
}
