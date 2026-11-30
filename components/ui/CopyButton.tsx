"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";

export function CopyButton({
  value,
  label = "Copy",
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setFailed(false);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFailed(true);
      setTimeout(() => setFailed(false), 3000);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={className || "btn btn-secondary btn-sm"}
      aria-live="polite"
    >
      <Icon name={copied ? "check" : "copy"} size={13} />
      {failed ? "Select manually" : copied ? "Copied" : label}
    </button>
  );
}
