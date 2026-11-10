// Atelier Pinterest bot: searches Pinterest for the keywords in config/ideas-keywords.txt,
// keeps rarely-saved pins, and sends image + link to the site's /api/ideas/import endpoint.
import fs from "node:fs";
import { chromium } from "playwright";
import { parseKeywords, interleave, toOriginal, extractStats, extractPinIds, normalizeCookies } from "./lib.mjs";

const SITE = (process.env.SITE_URL || "").replace(/\/$/, "");
const TOKEN = process.env.IDEAS_IMPORT_TOKEN || "";
const num = (v, d) => (Number(v) > 0 ? Number(v) : d);
const MAX_SAVES = num(process.env.IDEAS_MAX_SAVES, 50);
const MAX_REACTIONS = num(process.env.IDEAS_MAX_REACTIONS, 20);
const MAX_COMMENTS = num(process.env.IDEAS_MAX_COMMENTS, 5);
const KEYWORDS_PER_RUN = num(process.env.KEYWORDS_PER_RUN, 8);
const MAX_PINS_PER_RUN = num(process.env.MAX_PINS_PER_RUN, 60);
const PINS_PER_KEYWORD = num(process.env.PINS_PER_KEYWORD, 6);
const HOURS = num(process.env.IDEAS_INTERVAL_HOURS, 12);
const ALLOW_UNKNOWN = process.env.ALLOW_UNKNOWN_STATS === "1";
const RUN_MAX_MINUTES = num(process.env.RUN_MAX_MINUTES, 25);
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const log = (...a) => console.log(new Date().toISOString(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (a, b) => a + Math.random() * (b - a);
const withTimeout = (p, ms, label) => {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error("timeout:" + label)), ms); })]).finally(() => clearTimeout(t));
};
// Skip heavy resources (videos autoplay on Pinterest) so the browser stays light.
const blockHeavy = (page, types) => page.route("**/*", (route) => (types.includes(route.request().resourceType()) ? route.abort() : route.continue()));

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

/** One-line description of what the browser is actually showing (for logs and the panel report). */
async function describe(page) {
  try {
    const d = await page.evaluate(() => ({
      title: document.title || "",
      pins: document.querySelectorAll('a[href*="/pin/"]').length,
      imgs: document.querySelectorAll('img[src*="pinimg.com"]').length,
      text: (document.body?.innerText || "").replace(/\s+/g, " ").slice(0, 140),
    }));
    return `${page.url().slice(0, 70)} | ${d.title.slice(0, 40)} | pins=${d.pins} imgs=${d.imgs} | ${d.text}`;
  } catch (e) {
    return "describe failed: " + String(e.message).slice(0, 60);
  }
}

async function dismissOverlays(page) {
  await page.keyboard.press("Escape").catch(() => {});
  await page.getByRole("button", { name: /^(accept all|accept|got it|not now|close|agree)$/i }).first().click({ timeout: 1500 }).catch(() => {});
}

/** How the first big image is wrapped in the DOM (shown in the log when no pins are found). */
async function domShape(page) {
  try {
    return await page.evaluate(() => {
      const img = [...document.querySelectorAll('img[src*="pinimg.com"]')].find((i) => i.getBoundingClientRect().width >= 100);
      if (!img) return "no big img";
      const chain = [];
      let el = img;
      for (let i = 0; i < 6 && el; i++, el = el.parentElement) {
        const attrs = [...el.attributes].filter((a) => /^(href|data-test-id|data-test-pin-id|role|aria-label|id)$/.test(a.name)).map((a) => a.name + "=" + String(a.value).slice(0, 40)).join(" ");
        chain.push(el.tagName.toLowerCase() + "[" + attrs + "]");
      }
      return chain.join(" < ");
    });
  } catch { return "domShape failed"; }
}

/** Last resort: click the first big images and read the pin id from the URL that opens. */
async function clickDiscover(page, limit = 10) {
  const ids = new Set();
  const url = page.url();
  for (let i = 0; i < limit; i++) {
    try {
      const big = [];
      for (const h of await page.$$('img[src*="pinimg.com"]')) {
        if (await h.evaluate((el) => el.naturalWidth >= 150 && el.getBoundingClientRect().width >= 100)) big.push(h);
      }
      if (!big[i]) break;
      await big[i].scrollIntoViewIfNeeded();
      await big[i].click({ timeout: 4000 });
      await page.waitForURL(/\/pin\/\d+/, { timeout: 6000 });
      const m = page.url().match(/\/pin\/(\d{5,25})/);
      if (m) ids.add(m[1]);
      await page.goBack({ waitUntil: "domcontentloaded" });
      await sleep(jitter(1500, 2500));
      await page.waitForSelector('img[src*="pinimg.com"]', { timeout: 8000 }).catch(() => {});
    } catch {
      try { if (page.url() !== url) await page.goto(url, { waitUntil: "domcontentloaded" }); } catch {}
    }
  }
  return [...ids];
}

/** Returns the pin ids found on the search page. */
async function collect(page, q, hasCookies) {
  await page.goto(`https://www.pinterest.com/search/pins/?q=${encodeURIComponent(q)}&rs=typed`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForSelector('img[src*="pinimg.com"]', { timeout: 15_000 }).catch(() => {});
  await sleep(2000);
  if (isBlocked(page.url())) throw new Error("blocked");
  await dismissOverlays(page);
  const gated = await page.evaluate(() => !!document.querySelector('[data-test-id="gated-pin-image"]') || /you are signed out/i.test(document.body?.innerText || ""));
  if (gated) throw new Error(hasCookies ? "login-failed" : "gated");
  const ids = new Set();
  const grab = () => page.evaluate(() => {
    const out = new Set();
    for (const el of document.querySelectorAll("[data-test-pin-id]")) out.add(el.getAttribute("data-test-pin-id") || "");
    for (const a of document.querySelectorAll('a[href*="/pin/"]')) { const m = (a.getAttribute("href") || "").match(/\/pin\/(\d{5,25})/); if (m) out.add(m[1]); }
    return [...out];
  });
  for (let i = 0; i < 8; i++) {
    for (const id of await grab()) if (/^\d{5,25}$/.test(id)) ids.add(id);
    await page.mouse.wheel(0, 2500);
    await sleep(jitter(1500, 3000));
  }
  let how = "dom";
  if (!ids.size) { for (const id of extractPinIds(await page.content())) ids.add(id); how = "html"; }
  if (!ids.size) { log("  ساختار صفحه:", await domShape(page)); for (const id of await clickDiscover(page)) ids.add(id); how = "click"; }
  return { ids: [...ids], how, seen: await describe(page) };
}

let activeBrowser = null;

async function closeBrowser() {
  const b = activeBrowser;
  activeBrowser = null;
  if (!b) return;
  let t;
  await Promise.race([
    b.close().catch(() => {}),
    new Promise(() => { t = setTimeout(() => { log("بستن مرورگر گیر کرد؛ ری‌استارت سرویس"); process.exit(1); }, 15_000); }),
  ]);
  clearTimeout(t);
}

async function inspectPin(pp, id, wantDescribe) {
  const resp = await pp.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
  if ((resp && resp.status() === 429) || isBlocked(pp.url())) throw new Error("blocked");
  await sleep(2500);
  const info = await pp.evaluate(() => ({
    og: document.querySelector('meta[property="og:image"]')?.content || "",
    img: [...document.querySelectorAll('img[src*="i.pinimg.com"]')].map((i) => i.currentSrc || i.src).find((s) => /pinimg\.com\/(?:\d+x|originals)\//.test(s)) || "",
    title: document.querySelector('meta[property="og:title"]')?.content || document.title || "",
  }));
  const st = extractStats(await pp.content(), id);
  return { info, st, seen: wantDescribe ? await describe(pp) : "" };
}

async function run(rep) {
  const deadline = Date.now() + RUN_MAX_MINUTES * 60_000;
  let firstSearch = "", firstPin = "", hasCookies = false, failStreak = 0;
  const groups = parseKeywords(fs.readFileSync("config/ideas-keywords.txt", "utf8"));
  const picks = interleave(groups).slice(0, KEYWORDS_PER_RUN);
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
  activeBrowser = browser;
  const ctx = await browser.newContext({ locale: "en-US", viewport: { width: 1366, height: 900 }, userAgent: UA });
  if (process.env.PINTEREST_COOKIES_JSON) {
    try {
      const cookies = normalizeCookies(JSON.parse(process.env.PINTEREST_COOKIES_JSON));
      await ctx.addCookies(cookies);
      hasCookies = cookies.length > 0;
      log("کوکی‌های پینترست بارگذاری شد:", cookies.length);
    } catch { log("PINTEREST_COOKIES_JSON نامعتبر است و نادیده گرفته شد."); }
  }

  for (const { cat, kw } of picks) {
    if (rep.checked >= MAX_PINS_PER_RUN || Date.now() > deadline) break;
    rep.keywords++;
    log("جستجو:", kw, `(${cat})`);
    const page = await ctx.newPage();
    let res;
    try {
      await blockHeavy(page, ["media", "font"]);
      res = await withTimeout(collect(page, kw, hasCookies), 180_000, "search");
    } finally {
      await page.close().catch(() => {});
    }
    const { ids, how, seen } = res;
    log("  صفحه:", seen, `| روش پیدا کردن: ${how} | تعداد: ${ids.length}`);
    if (!firstSearch) firstSearch = seen;
    rep.pinsSeen += ids.length;
    const known = new Set();
    for (let i = 0; i < ids.length; i += 100) {
      const r = await api("/api/ideas/import?ids=" + ids.slice(i, i + 100).join(","));
      if (r.status === 401) throw new Error("IDEAS_IMPORT_TOKEN اشتباه است یا روی سایت تنظیم نشده.");
      for (const k of r.body.known || []) known.add(k);
    }

    // Each keyword gets its own quota, so one keyword can never use up the whole run.
    // Deeper search results are usually less popular, so start from the end of the list.
    let checkedHere = 0, sentHere = 0;
    for (const id of ids.filter((x) => !known.has(x)).reverse()) {
      if (rep.checked >= MAX_PINS_PER_RUN || checkedHere >= PINS_PER_KEYWORD || Date.now() > deadline) break;
      await sleep(jitter(2500, 5000));
      let got;
      const pp = await ctx.newPage().catch(() => null);
      try {
        if (!pp) throw new Error("newPage failed");
        await blockHeavy(pp, ["image", "media", "font"]);
        got = await withTimeout(inspectPin(pp, id, !firstPin), 90_000, "pin");
        failStreak = 0;
      } catch (e) {
        if (e.message === "blocked") throw e;
        log("  خطا در پین", id, String(e.message).slice(0, 100));
        if (++failStreak >= 5) throw new Error("مرورگر پشت‌سرهم خطا داد؛ اجرا متوقف شد.");
        continue;
      } finally {
        if (pp) await pp.close().catch(() => {});
      }
      rep.checked++;
      checkedHere++;
      const { info, st, seen } = got;
      if (seen && !firstPin) firstPin = seen;
      log("پین", id, JSON.stringify(st));
      if (st.saves !== null) rep.statsFound++;
      const original = toOriginal(info.og) || toOriginal(info.img);
      if (!original) { log("  عکس پیدا نشد:", id); continue; }
      const unknown = st.saves === null;
      const low = (st.saves ?? 0) <= MAX_SAVES && (st.reactions ?? 0) <= MAX_REACTIONS && (st.comments ?? 0) <= MAX_COMMENTS;
      if (!low || (unknown && !ALLOW_UNKNOWN)) continue;
      const r = await api("/api/ideas/import", {
        method: "POST",
        body: JSON.stringify({ pin_url: `https://www.pinterest.com/pin/${id}/`, image_urls: [original], title: info.title, category: cat, saves: st.saves, reactions: st.reactions, comments: st.comments }),
      });
      if (r.status === 201) { rep.sent++; sentHere++; log("ارسال شد:", id); } else log("رد شد:", id, r.status, r.body.error || "");
    }
    log(`  خلاصه «${kw}» (${cat}): بررسی ${checkedHere}، ارسال ${sentHere}`);
  }
  if (!rep.pinsSeen) rep.error = "پینی دیده نشد: " + firstSearch;
  else if (rep.checked && !rep.statsFound) rep.error = "آمار خوانده نشد: " + firstPin;
}

async function runOnce() {
  const rep = { keywords: 0, pinsSeen: 0, checked: 0, statsFound: 0, sent: 0, blocked: false, error: "" };
  try {
    await withTimeout(run(rep), (RUN_MAX_MINUTES + 5) * 60_000, "run");
  } catch (e) {
    const m = String(e.message || e);
    if (m === "blocked") rep.blocked = true;
    else if (m === "gated") rep.error = "پینترست پین‌ها را برای کاربر وارد‌نشده قفل می‌کند. متغیر PINTEREST_COOKIES_JSON را بگذارید.";
    else if (m === "login-failed") rep.error = "کوکی‌های پینترست کار نکردند (منقضی یا نامعتبر). دوباره از حساب لاگین‌شده بگیرید.";
    else if (m === "timeout:run") rep.error = "اجرا بیش از حد طول کشید و متوقف شد.";
    else rep.error = m.slice(0, 200);
    log("خطا:", rep.blocked ? "پینترست دسترسی را مسدود کرد" : rep.error);
  } finally {
    await closeBrowser();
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
  await runOnce();
  await sleep(HOURS * 3600_000);
}
