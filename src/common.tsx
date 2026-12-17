import { useEffect, useRef } from "react";
import { X, Phone, ArrowUpRight } from "lucide-react";
import { type Fields, type Kind } from "./engine";
import { type Paper } from "./reader";
import { type T } from "./languages";
export type State = {
  paper: Paper;
  fields: Fields;
  kind: Kind;
  uncertain: boolean;
  anchor: boolean;
  confirmed: boolean;
  fictional: boolean;
};
export function Aid({ t }: { t: T }) {
  return (
    <div className="aid">
      <h3>{t("help")}</h3>
      <p>{t("aid")}</p>
      <div className="flex">
        <a className="btn main" href="tel:15100">
          <Phone />
          15100
        </a>
        <a href="https://nalsa.gov.in/" target="_blank" rel="noreferrer">
          NALSA <ArrowUpRight />
        </a>
      </div>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    el.current?.showModal();
    return () => el.current?.close();
  }, []);
  return (
    <dialog
      ref={el}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="bar">
          <strong>{title}</strong>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
