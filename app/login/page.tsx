import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth/session";
import { getServerT } from "@/lib/i18n/server";
import { LoginForm } from "@/components/auth/LoginForm";
import { RouteTrace } from "@/components/RouteTrace";
import { Icon } from "@/components/Icon";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string; signedOut?: string };
}) {
  const session = await verifySession(cookies().toString());
  if (session) redirect("/dashboard");

  const { t } = await getServerT();
  const next =
    typeof searchParams.next === "string" && searchParams.next.startsWith("/")
      ? searchParams.next
      : "/dashboard";

  const controls = [
    { term: t("nav.providers"), detail: t("login.providers_detail") },
    { term: t("nav.combos"), detail: t("login.combos_detail") },
    { term: t("nav.keys"), detail: t("login.keys_detail") },
    { term: t("nav.logs"), detail: t("login.logs_detail") },
  ];

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line-subtle bg-surface-card">
        <div className="shell-container flex h-14 items-center justify-between">
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-2.5" aria-label={t("nav.home")}>
            <RouteTrace variant="mark" className="h-4 w-6" />
            <span className="font-display text-[17px] font-semibold tracking-tight text-ink-900">
              BexxGate
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <LocaleSwitcher compact />
            <Link
              href="/"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 text-[12.5px] text-ink-600 hover:text-ink-900"
            >
              {t("login.back_to_site")}
            </Link>
          </div>
        </div>
      </header>

      <main
        id="main"
        className="shell-container grid gap-10 py-10 md:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
      >
        <section aria-labelledby="signin-title" data-aos="fade-up">
          <p className="section-label">{t("login.admin_console")}</p>
          <h1
            id="signin-title"
            className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink-900"
          >
            {t("auth.sign_in_title")}
          </h1>
          <p className="mt-2 max-w-[42ch] text-[13.5px] leading-relaxed text-ink-600">
            {t("auth.sign_in_subtitle")}
          </p>

          {searchParams.signedOut === "1" && (
            <p
              className="mt-4 flex items-center gap-2 rounded-sm border px-2.5 py-2 text-[12px]"
              style={{ borderColor: "#bfe4d7", background: "var(--success-50)", color: "var(--success-700)" }}
              role="status"
            >
              <Icon name="circle-check" size={14} className="shrink-0" />
              <span>{t("auth.signed_out")}</span>
            </p>
          )}

          <div className="card mt-6 p-5 shadow-e2 sm:p-6">
            <LoginForm next={next} />
          </div>
        </section>

        <aside className="min-w-0" aria-labelledby="signin-diagram" data-aos="fade-up" data-aos-delay="60">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line-subtle bg-surface-inset px-4 py-2.5">
              <h2 id="signin-diagram" className="section-label">
                {t("login.what_console_controls")}
              </h2>
              <span className="badge badge-neutral font-mono text-[10.5px]">
                {t("login.read_before_click")}
              </span>
            </div>
            <div className="p-4">
              <RouteTrace variant="login" />
            </div>
            <dl className="grid gap-px border-t border-line-subtle bg-line-subtle sm:grid-cols-2">
              {controls.map((item) => (
                <div key={item.term} className="bg-surface-card px-4 py-3">
                  <dt className="text-[12.5px] font-medium text-ink-900">{item.term}</dt>
                  <dd className="mt-0.5 text-[11.5px] leading-relaxed text-ink-500">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </aside>
      </main>
    </div>
  );
}
