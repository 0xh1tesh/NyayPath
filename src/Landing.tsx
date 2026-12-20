// Landing page: what NyayPath is, how it works and where to start.
// GSAP is loaded lazily and only when the visitor allows motion; without it
// every element is already in its final, readable state.
import { useEffect, useRef } from "react";
import {
  ArrowRight,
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
// Service names stay in English in every language.
const lanes: { label: string; nodes: string[] }[] = [
  { label: "l_laneDevice", nodes: ["PDF.js + Tesseract OCR", "Whisper (speech)", "Rules engine"] },
  { label: "l_laneSample", nodes: ["API Gateway (HTTP)", "Step Functions Express", "DynamoDB"] },
  { label: "l_laneBridge", nodes: ["Cognito", "API Gateway + Lambda", "DynamoDB · S3 · EventBridge"] },
];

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
          ScrollTrigger.batch(".ld-step, .ld-trust li, .ld-lane", {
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
        <p className="ld-lead">{t("l_archText")}</p>
        <div className="ld-lanes">
          {lanes.map((lane) => (
            <div key={lane.label} className="ld-lane">
              <h3>{t(lane.label)}</h3>
              <ol lang="en">
                {lane.nodes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ol>
            </div>
          ))}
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
