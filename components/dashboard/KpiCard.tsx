"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

type Format = "int" | "ms" | "usd" | "pct" | "tokens";

function formatValue(value: number, format: Format): string {
  switch (format) {
    case "ms":
      return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`;
    case "usd":
      return `$${value < 0.01 ? value.toFixed(4) : value.toFixed(2)}`;
    case "pct":
      return `${value.toFixed(1)}%`;
    case "tokens":
      return value >= 1_000_000
        ? `${(value / 1_000_000).toFixed(2)}M`
        : value >= 1000
          ? `${(value / 1000).toFixed(1)}k`
          : String(Math.round(value));
    default:
      return value.toLocaleString("en-US");
  }
}

export interface KpiCardProps {
  label: string;
  value: number;
  format?: Format;
  hint?: string;
  icon: string;
  tone?: "brand" | "neutral" | "success" | "warning" | "danger" | "info";
  footer?: string;
  emphasis?: boolean;
}

const toneStyle: Record<string, { bg: string; fg: string }> = {
  brand: { bg: "var(--brand-50)", fg: "var(--brand-700)" },
  neutral: { bg: "var(--surface-inset)", fg: "var(--ink-600)" },
  success: { bg: "var(--success-50)", fg: "var(--success-700)" },
  warning: { bg: "var(--warning-50)", fg: "var(--warning-700)" },
  danger: { bg: "var(--danger-50)", fg: "var(--danger-700)" },
  info: { bg: "var(--info-50)", fg: "var(--info-700)" },
};

export function KpiCard({
  label,
  value,
  format = "int",
  hint,
  icon,
  tone = "neutral",
  footer,
  emphasis,
}: KpiCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || value === 0) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    let done = false;
    const target = value;
    const start = performance.now();
    const duration = 520;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(target * eased);
      if (t < 1) frame = requestAnimationFrame(step);
      else done = true;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !done) {
          frame = requestAnimationFrame(step);
          observer.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  const t = toneStyle[tone];

  return (
    <div
      ref={ref}
      className={[
        "card flex flex-col justify-between p-4",
        emphasis ? "shadow-e2" : "shadow-e1",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-ink-500">{label}</p>
          <p
            className={[
              "mt-1.5 font-display font-semibold tracking-tight text-ink-900 numeric",
              emphasis ? "text-3xl" : "text-2xl",
            ].join(" ")}
          >
            {formatValue(display, format)}
          </p>
        </div>
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md"
          style={{ background: t.bg, color: t.fg }}
          aria-hidden="true"
        >
          <Icon name={icon} size={16} />
        </span>
      </div>
      <div className="mt-3">
        {hint && <p className="text-[11.5px] leading-snug text-ink-500">{hint}</p>}
        {footer && (
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-400">
            <Icon name="info" size={11} />
            {footer}
          </p>
        )}
      </div>
    </div>
  );
}
