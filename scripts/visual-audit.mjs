import fs from "fs";
import path from "path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const BASE = process.env.SHOT_BASE || "http://127.0.0.1:3100";
const OUT = process.env.SHOT_DIR || "/tmp/bexx-shots";
const USER = process.env.ADMIN_USER || "admin";
const PASS = process.env.ADMIN_PASSWORD || "testpass";

fs.mkdirSync(OUT, { recursive: true });

const pages = [
  { path: "/", name: "landing", auth: false, widths: [360, 768, 1280, 1920] },
  { path: "/login", name: "login", auth: false, widths: [360, 1280] },
  { path: "/dashboard?hours=24", name: "overview", auth: true, widths: [360, 768, 1280, 1920] },
  { path: "/dashboard/providers", name: "providers", auth: true, widths: [360, 1280] },
  { path: "/dashboard/combos", name: "combos", auth: true, widths: [360, 1280] },
  { path: "/dashboard/keys", name: "keys", auth: true, widths: [360, 1280] },
  { path: "/dashboard/logs", name: "logs", auth: true, widths: [360, 768, 1280] },
  { path: "/dashboard/playground", name: "playground", auth: true, widths: [360, 1280] },
  { path: "/dashboard/settings", name: "settings", auth: true, widths: [360, 1280] },
 { path: "/dashboard/settings?tab=appearance", name: "settings-appearance", auth: true, widths: [360, 1280] },
 { path: "/dashboard/settings?tab=backup", name: "settings-backup", auth: true, widths: [360, 1280] },
 { path: "/dashboard/settings?tab=security", name: "settings-security", auth: true, widths: [360, 1280] },
 { path: "/dashboard/proxies", name: "proxies", auth: true, widths: [360, 1280] },
 { path: "/dashboard/media", name: "media", auth: true, widths: [360, 1280] },
 { path: "/dashboard/prompts", name: "prompts", auth: true, widths: [360, 1280] },
 { path: "/dashboard/tools", name: "tools", auth: true, widths: [360, 1280] },
 { path: "/dashboard/playground?tab=compare", name: "playground-compare", auth: true, widths: [360, 1280] },
 { path: "/dashboard/playground?tab=tester", name: "playground-tester", auth: true, widths: [360, 1280] },
  { path: "/forbidden", name: "forbidden", auth: false, widths: [360, 1280] },
  { path: "/definitely-not-a-page", name: "notfound", auth: false, widths: [360, 1280] },
];

const executablePath = process.env.CHROME_PATH || "";
const browser = await chromium.launch(
 executablePath ? { executablePath } : { channel: process.env.PW_CHANNEL || "chrome" }
);
const report = [];

for (const spec of pages) {
  for (const width of spec.widths) {
    const context = await browser.newContext({
      viewport: { width, height: width <= 768 ? 820 : 900 },
      hasTouch: width <= 768,
      isMobile: width <= 768,
      deviceScaleFactor: 1,
 reducedMotion: process.env.REDUCED_MOTION === "1" ? "reduce" : "no-preference",
    });
    if (spec.auth) {
      const res = await context.request.post(`${BASE}/api/admin/login`, {
        data: { username: USER, password: PASS },
      });
      if (!res.ok()) console.error(`login failed for ${spec.name}: ${res.status()}`);
    }
    const page = await context.newPage();
    const consoleErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err.message}`));

    const url = `${BASE}${spec.path}`;
    let status = 0;
    try {
      const res = await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
      status = res ? res.status() : 0;
      await page.evaluate(async () => {
        const root = document.documentElement;
        const prior = root.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        const total = Math.max(document.body.scrollHeight, root.scrollHeight);
        const step = Math.max(240, window.innerHeight * 0.75);
        for (let y = 0; y < total; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 70));
        }
        window.scrollTo(0, total);
        await new Promise((r) => setTimeout(r, 900));
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 250));
        root.style.scrollBehavior = prior;
      });
      await page.waitForTimeout(700);
    } catch (err) {
      consoleErrors.push(`goto failed: ${err.message}`);
    }

    const metrics = await page.evaluate(() => {
      const de = document.documentElement;
      const overflow = de.scrollWidth - window.innerWidth;
      const offenders = [];
      if (overflow > 1) {
        for (const el of Array.from(document.querySelectorAll("body *"))) {
          const r = el.getBoundingClientRect();
          if (r.right > window.innerWidth + 1 && r.width > 0) {
            offenders.push({
              tag: el.tagName.toLowerCase(),
              cls: String(el.className || "").slice(0, 90),
              right: Math.round(r.right),
            });
            if (offenders.length >= 5) break;
          }
        }
      }
      const smallTargets = [];
      for (const el of Array.from(document.querySelectorAll("a, button, input, select, textarea, [role=button]"))) {
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        if (style.display === "inline") continue;
        if (el.tagName === "INPUT" && ["checkbox", "radio", "range"].includes(el.type)) continue;
        if (String(el.className || "").includes("sr-only")) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.width < 44 || r.height < 44) {
          smallTargets.push({
            tag: el.tagName.toLowerCase(),
            label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40),
            w: Math.round(r.width),
            h: Math.round(r.height),
          });
        }
      }
      return { overflow, offenders, smallTargets: smallTargets.slice(0, 12), title: document.title };
    });

    let axe = [];
    try {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      axe = results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        sample: v.nodes[0]?.target?.join(" "),
      }));
    } catch (err) {
      axe = [{ id: "axe-failed", impact: "unknown", nodes: 1, sample: err.message }];
    }

    let focus = { tested: 0, withoutRing: [] };
    if (width >= 768) {
      await page.evaluate(() => document.body.focus());
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press("Tab");
        const info = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const s = getComputedStyle(el);
          return {
            tag: el.tagName.toLowerCase(),
            label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30),
            outlineWidth: s.outlineWidth,
            outlineStyle: s.outlineStyle,
            boxShadow: s.boxShadow,
          };
        });
        if (!info) continue;
        focus.tested += 1;
        const hasRing =
          (info.outlineStyle !== "none" && info.outlineWidth !== "0px") ||
          (info.boxShadow && info.boxShadow !== "none");
        if (!hasRing) focus.withoutRing.push(info);
      }
    }

    const slug = spec.path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "root";
    const file = path.join(OUT, `${width}-${spec.name}-${slug}.png`);
    await page.screenshot({ path: file, fullPage: true });

    if (width === 360 && spec.name !== "login") {
      const menu = page.locator('button[aria-label="Open navigation"]');
      if (await menu.count()) {
        await menu.first().click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(OUT, `360-${spec.name}-nav.png`), fullPage: false });
        await page.keyboard.press("Escape");
      }
    }

    report.push({
      page: spec.name,
      width,
      status,
      title: metrics.title,
      overflow: metrics.overflow,
      offenders: metrics.offenders,
      smallTargets: width <= 768 ? metrics.smallTargets : [],
      consoleErrors,
      axe,
      focus,
      shot: file,
    });

    await context.close();
  }
}

await browser.close();
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));

let problems = 0;
for (const row of report) {
  const flags = [];
  const realErrors = row.consoleErrors.filter(
    (e) =>
 !(row.status === 404 && e.includes("Failed to load resource")) &&
 !(row.page === "notfound" && e.includes("Failed to load resource"))
  );
  if (row.overflow > 1) flags.push(`overflow ${row.overflow}px`);
  if (realErrors.length) flags.push(`${realErrors.length} console error(s)`);
  if (row.axe.length) flags.push(`axe: ${row.axe.map((a) => a.id).join(", ")}`);
  if (row.smallTargets.length) flags.push(`${row.smallTargets.length} small target(s)`);
  if (row.focus.withoutRing.length) flags.push(`${row.focus.withoutRing.length} focus w/o ring`);
  if (flags.length) problems += 1;
  console.log(
    `${flags.length ? "WARN" : "ok  "} ${row.width}px ${row.page.padEnd(11)} status=${row.status} ${flags.join(" | ")}`
  );
}
console.log(`\n${report.length} page/width combinations, ${problems} with findings. Report: ${path.join(OUT, "report.json")}`);
