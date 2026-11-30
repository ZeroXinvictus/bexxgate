"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Icon } from "@/components/Icon";

const DialogContext = createContext<{ close: () => void }>({ close: () => {} });

export function useDialog() {
  return useContext(DialogContext);
}

export interface DialogProps {
  trigger: ReactNode;
  triggerClassName?: string;
  title: string;
  description?: string;
  children: ReactNode;
  size?: "md" | "lg";
  triggerAriaLabel?: string;
}

export function Dialog({
  trigger,
  triggerClassName,
  title,
  description,
  children,
  size = "md",
  triggerAriaLabel,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onClose = () => setOpen(false);
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const close = useCallback(() => {
    ref.current?.close();
  }, []);

  return (
    <>
      <button
        type="button"
        className={triggerClassName || "btn btn-primary btn-sm"}
        onClick={() => ref.current?.showModal()}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={triggerAriaLabel}
      >
        {trigger}
      </button>

      <dialog
        ref={ref}
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={[
          "m-auto w-[calc(100vw-32px)] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-lg border border-line-subtle bg-surface-card p-0 text-ink-800 shadow-e4",
          "backdrop:bg-[rgba(13,23,38,0.42)]",
          size === "lg" ? "max-w-2xl" : "max-w-lg",
        ].join(" ")}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line-subtle bg-surface-card px-5 py-4">
          <div>
            <h2 id={titleId} className="font-display text-[17px] font-semibold text-ink-900">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-[12px] leading-relaxed text-ink-500">
                {description}
              </p>
            )}
          </div>
          <button type="button" onClick={close} aria-label="Close dialog" className="btn btn-ghost btn-sm -mr-1">
            <Icon name="x" size={17} />
          </button>
        </div>
        <DialogContext.Provider value={{ close }}>
          <div className="px-5 py-4">{children}</div>
        </DialogContext.Provider>
      </dialog>
    </>
  );
}
