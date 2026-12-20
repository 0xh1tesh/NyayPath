import { useState } from "react";
import { type BridgeEvent, type BridgeEvents, type BridgeRole } from "./bridge";
import { type T } from "./languages";

const activityLabels: Record<BridgeEvent, string> = {
  invite: "bridgePending",
  accept: "bridgeLinked",
  request: "bridgeRequested",
  provide: "bridgeProvided",
  publish: "bridgePublished",
  draft: "bridgeDraftShared",
  approve: "bridgeDraftApproved",
};

export function BridgeWorkspace({
  t,
  history,
  update,
  message,
  samplePacket,
}: {
  t: T;
  history: BridgeEvents;
  update: (role: BridgeRole, action: BridgeEvent) => void;
  message: string;
  samplePacket?: string;
}) {
  const [role, setRole] = useState<BridgeRole>("client");
  const step = history.at(-1);
  const linked = history.includes("accept");

  return (
    <section className="box form" aria-label={t("bridgeTitle")}>
      <h2>{t("bridgeTitle")}</h2>
      <p>{t("bridgeDemo")}</p>
      <label>
        {t("bridgeView")}
        <select
          value={role}
          onChange={(event) =>
            setRole(
              event.currentTarget.value === "lawyer" ? "lawyer" : "client",
            )
          }
        >
          <option value="client">{t("bridgeClient")}</option>
          <option value="lawyer">{t("bridgeLawyer")}</option>
        </select>
      </label>
      <ol aria-label={t("bridgeTimeline")} aria-live="polite">
        {history.map((event) => (
          <li key={event}>{t(activityLabels[event])}</li>
        ))}
      </ol>
      {!step && <p>{t("bridgeUnlinked")}</p>}
      {!step && role === "client" && (
        <button className="btn main" onClick={() => update(role, "invite")}>
          {t("bridgeInvite")}
        </button>
      )}
      {step === "invite" && role === "lawyer" && (
        <button className="btn main" onClick={() => update(role, "accept")}>
          {t("bridgeAccept")}
        </button>
      )}
      {linked && (
        <section>
          <h3>{t("bridgeShared")}</h3>
          <p>{message}</p>
          {samplePacket && (
            <details>
              <summary>{t("bridgePacket")}</summary>
              <pre tabIndex={0}>{samplePacket}</pre>
            </details>
          )}
        </section>
      )}
      {linked && role === "lawyer" && (
        <details>
          <summary>{t("bridgeNote")}</summary>
          <p>{t("bridgeNoteText")}</p>
        </details>
      )}
      {step === "accept" && role === "lawyer" && (
        <button className="btn main" onClick={() => update(role, "request")}>
          {t("bridgeRequest")}
        </button>
      )}
      {step === "request" && role === "client" && (
        <button className="btn main" onClick={() => update(role, "provide")}>
          {t("bridgeProvide")}
        </button>
      )}
      {history.includes("provide") && (
        <section>
          <h3>{t("bridgeEvidence")}</h3>
          <p>{t("bridgeEvidenceText")}</p>
        </section>
      )}
      {step === "provide" && role === "lawyer" && (
        <button className="btn main" onClick={() => update(role, "publish")}>
          {t("bridgePublish")}
        </button>
      )}
      {history.includes("publish") && (
        <section>
          <h3>{t("bridgeFindings")}</h3>
          <p>{t("bridgeFindingText")}</p>
        </section>
      )}
      {step === "publish" && role === "lawyer" && (
        <button className="btn main" onClick={() => update(role, "draft")}>
          {t("bridgeSendDraft")}
        </button>
      )}
      {history.includes("draft") && (
        <section>
          <h3>{t("draft")}</h3>
          <p>{t("reply")}</p>
          {step === "draft" && role === "client" && (
            <button
              className="btn main"
              onClick={() => update(role, "approve")}
            >
              {t("bridgeApproveDraft")}
            </button>
          )}
        </section>
      )}
    </section>
  );
}
