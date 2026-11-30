"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";

export function SignOutButton({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      router.replace("/login?signedOut=1");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      className="btn btn-ghost btn-sm w-full justify-start"
      aria-label="Sign out of the admin dashboard"
    >
      <Icon name="log-out" size={15} />
      {!compact && <span>{busy ? "Signing out" : "Sign out"}</span>}
    </button>
  );
}
