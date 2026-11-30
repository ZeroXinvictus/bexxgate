"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const { t } = useLocale();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const missing = username.trim().length === 0 || password.length === 0;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (missing || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password, remember }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message || "Sign in failed. Check the server log.");
        return;
      }
      router.replace(next || "/dashboard");
      router.refresh();
    } catch {
      setError("The server did not answer. Confirm the process is running.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="username" className="field-label">
          {t("auth.username")}
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          className="input"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={touched && username.trim() === "" ? "true" : undefined}
          aria-describedby={touched && username.trim() === "" ? "username-error" : undefined}
          disabled={busy}
          placeholder="admin"
        />
        {touched && username.trim() === "" && (
          <p
            id="username-error"
            className="mt-1 text-[11.5px]"
            style={{ color: "var(--danger-700)" }}
          >
            Enter the admin user from ADMIN_USER.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="password" className="field-label">
          {t("auth.password")}
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            className="input pr-11"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={touched && password.length === 0 ? "true" : undefined}
            aria-describedby={touched && password.length === 0 ? "password-error" : undefined}
            disabled={busy}
            placeholder="ADMIN_PASSWORD"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="btn btn-ghost btn-sm absolute right-0.5 top-1/2 min-h-[36px] min-w-[36px] -translate-y-1/2"
            aria-label={show ? t("auth.hide_password") : t("auth.show_password")}
            aria-pressed={show}
            tabIndex={-1}
          >
            <Icon name={show ? "eye-off" : "eye"} size={15} />
          </button>
        </div>
        {touched && password.length === 0 && (
          <p
            id="password-error"
            className="mt-1 text-[11.5px]"
            style={{ color: "var(--danger-700)" }}
          >
            Enter the admin password.
          </p>
        )}
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[12.5px] text-ink-700">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          disabled={busy}
          className="h-4 w-4 rounded-xs border border-line-strong accent-[color:var(--brand-600)]"
        />
        <span>{t("auth.remember_me")}</span>
      </label>

      <div aria-live="polite" className="min-h-[18px]">
        {error && (
          <p
            className="flex items-start gap-2 rounded-sm border px-2.5 py-2 text-[12px]"
            style={{ borderColor: "#f2c8c3", background: "var(--danger-50)", color: "var(--danger-700)" }}
          >
            <Icon name="circle-exclamation-point" size={14} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </div>

      <button type="submit" className="btn btn-primary w-full" disabled={busy}>
        {busy ? (
          <>
            <Icon name="loader-circle" size={15} className="animate-spin" />
            {t("auth.checking")}
          </>
        ) : (
          <>
            {t("auth.sign_in")}
            <Icon name="arrow-right" size={15} />
          </>
        )}
      </button>

      <p className="text-[11.5px] leading-relaxed text-ink-500">
        The first admin is seeded from ADMIN_USER and ADMIN_PASSWORD, then managed from Settings,
        Security. Sessions last 12 hours, or 30 days with keep me signed in.
      </p>
    </form>
  );
}
