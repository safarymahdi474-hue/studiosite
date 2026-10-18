// Atelier Pinterest bot: searches Pinterest for the keywords in config/ideas-keywords.txt,
// keeps rarely-saved pins, and sends image + link to the site's /api/ideas/import endpoint.
import fs from "node:fs";
import { chromium } from "playwright";
import { parseKeywords, interleave, toOriginal, extractStats } from "./lib.mjs";

const SITE = (process.env.SITE_URL || "").replace(/\/$/, "");
const TOKEN = process.env.IDEAS_IMPORT_TOKEN || "";
const num = (v, d) => (Number(v) > 0 ? Number(v) : d);
const MAX_SAVES = num(process.env.IDEAS_MAX_SAVES, 50);
const MAX_REACTIONS = num(process.env.IDEAS_MAX_REACTIONS, 20);
const MAX_COMMENTS = num(process.env.IDEAS_MAX_COMMENTS, 5);
const KEYWORDS_PER_RUN = num(process.env.KEYWORDS_PER_RUN, 6);
const MAX_PINS_PER_RUN = num(process.env.MAX_PINS_PER_RUN, 40);
const HOURS = num(process.env.IDEAS_INTERVAL_HOURS, 12);
const ALLOW_UNKNOWN = process.env.ALLOW_UNKNOWN_STATS === "1";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const log = (...a) => console.log(new Date().toISOString(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (a, b) => a + Math.random() * (b - a);

async function api(path, options = {}) {
  const r = await fetch(SITE + path, {
    ...options,
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(90_000),
  });
  let body = {};
  try { body = await r.json(); } catch {}
  return { status: r.status, body };
}

const isBlocked = (url) => /pinterest\.[a-z.]+\/(login|auth)\b/.test(url);

async function collect(page, q) {
  await page.goto(`https://www.pinterest.com/search/pins/?q=${encodeURIComponent(q)}&rs=typed`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await sleep(4000);
  if (isBlocked(page.url())) throw new Error("blocked");
  const found = new Map();
  for (let i = 0; i < 8; i++) {
    const items = await page.evaluate(() =>
      [...document.querySelectorAll('a[href*="/pin/"]')]
        .map((a) => {
          const m = (a.getAttribute("href") || "").match(/\/pin\/(\d+)/);
          const img = a.querySelector('img[src*="pinimg.com"]');
          return m && img ? { id: m[1], src: img.src } : null;
        })
        .filter(Boolean)
    );
    for (const it of items) if (!found.has(it.id)) found.set(it.id, it.src);
    await page.mouse.wheel(0, 2500);
    await sleep(jitter(1500, 3000));
  }
  return found;
}

async function run() {
  const rep = { keywords: 0, pinsSeen: 0, checked: 0, statsFound: 0, sent: 0, blocked: false, error: "" };
  let browser;
  try {
    const groups = parseKeywords(fs.readFileSync("config/ideas-keywords.txt", "utf8"));
    const picks = interleave(groups).slice(0, KEYWORDS_PER_RUN);
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const ctx = await browser.newContext({ locale: "en-US", viewport: { width: 1366, height: 900 }, userAgent: UA });
    if (process.env.PINTEREST_COOKIES_JSON) {
      try { await ctx.addCookies(JSON.parse(process.env.PINTEREST_COOKIES_JSON)); } catch { log("PINTEREST_COOKIES_JSON نامعتبر است و نادیده گرفته شد."); }
    }
    const page = await ctx.newPage();

    for (const { cat, kw } of picks) {
      if (rep.checked >= MAX_PINS_PER_RUN) break;
      rep.keywords++;
      log("جستجو:", kw, `(${cat})`);
      const found = await collect(page, kw);
      rep.pinsSeen += found.size;
      const ids = [...found.keys()];
      const known = new Set();
      for (let i = 0; i < ids.length; i += 100) {
        const r = await api("/api/ideas/import?ids=" + ids.slice(i, i + 100).join(","));
        if (r.status === 401) throw new Error("IDEAS_IMPORT_TOKEN اشتباه است یا روی سایت تنظیم نشده.");
        for (const k of r.body.known || []) known.add(k);
      }
      for (const id of ids.filter((x) => !known.has(x))) {
        if (rep.checked >= MAX_PINS_PER_RUN) break;
        const original = toOriginal(found.get(id));
        if (!original) continue;
        await sleep(jitter(2500, 5000));
        const resp = await page.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
        if ((resp && resp.status() === 429) || isBlocked(page.url())) throw new Error("blocked");
        await sleep(2500);
        rep.checked++;
        const html = await page.content();
        const st = extractStats(html, id);
        const title = await page.evaluate(() => document.querySelector('meta[property="og:title"]')?.content || document.title || "");
        log("پین", id, JSON.stringify(st));
        if (st.saves !== null) rep.statsFound++;
        const unknown = st.saves === null;
        const low = (st.saves ?? 0) <= MAX_SAVES && (st.reactions ?? 0) <= MAX_REACTIONS && (st.comments ?? 0) <= MAX_COMMENTS;
        if (!low || (unknown && !ALLOW_UNKNOWN)) continue;
        const r = await api("/api/ideas/import", {
          method: "POST",
          body: JSON.stringify({ pin_url: `https://www.pinterest.com/pin/${id}/`, image_urls: [original], title, category: cat, saves: st.saves, reactions: st.reactions, comments: st.comments }),
        });
        if (r.status === 201) { rep.sent++; log("ارسال شد:", id); } else log("رد شد:", id, r.status, r.body.error || "");
      }
    }
  } catch (e) {
    if (e.message === "blocked") rep.blocked = true; else rep.error = String(e.message || e).slice(0, 200);
    log("خطا:", rep.blocked ? "پینترست دسترسی را مسدود کرد" : rep.error);
  } finally {
    if (browser) await browser.close().catch(() => {});
    await api("/api/ideas/import", { method: "POST", body: JSON.stringify({ type: "report", ...rep }) }).catch(() => {});
    log("پایان اجرا:", JSON.stringify(rep));
  }
}

if (!SITE || TOKEN.length < 16) {
  log("SITE_URL و IDEAS_IMPORT_TOKEN (حداقل ۱۶ نویسه) باید تنظیم شوند.");
  await sleep(2 ** 31 - 1);
}
await sleep(10_000);
for (;;) {
  await run();
  await sleep(HOURS * 3600_000);
}
