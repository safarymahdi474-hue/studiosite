// Pure helpers (no browser needed) so they can be tested on their own.

/** Parse config/ideas-keywords.txt -> { bag:[...], shoe:[...], hat:[...], watch:[...] } */
export function parseKeywords(text) {
  const out = { bag: [], shoe: [], hat: [], watch: [] };
  let cat = "";
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^\[(\w+)\]$/);
    if (m) { cat = m[1].toLowerCase(); continue; }
    if (Object.hasOwn(out, cat)) for (const kw of line.split(",")) { const k = kw.trim().slice(0, 100); if (k && !out[cat].includes(k)) out[cat].push(k); }
  }
  return out;
}

/** Shuffle inside each category, then interleave so every run touches all four. */
export function interleave(groups, rnd = Math.random) {
  const lists = Object.entries(groups).map(([cat, kws]) => kws.map((kw) => ({ cat, kw })).sort(() => rnd() - 0.5));
  lists.sort(() => rnd() - 0.5); // which category goes first changes every run
  const out = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

/** Thumbnail URL (…/236x/…) -> full-size URL (…/originals/…). Only i.pinimg.com is accepted. */
export function toOriginal(src) {
  try {
    const u = new URL(src);
    if (u.hostname !== "i.pinimg.com") return null;
    if (u.pathname.startsWith("/originals/")) return "https://i.pinimg.com" + u.pathname;
    const p = u.pathname.replace(/^\/(?:\d+x\d*|\d+x)\//, "/originals/");
    return p === u.pathname ? null : "https://i.pinimg.com" + p;
  } catch { return null; }
}

/** The JSON object { ... } that encloses position `at` (simple brace matching). */
function enclosing(html, at) {
  let depth = 0, start = -1;
  for (let i = at - 1; i >= Math.max(0, at - 200000); i--) {
    const c = html[i];
    if (c === "}") depth++;
    else if (c === "{") { if (depth === 0) { start = i; break; } depth--; }
  }
  if (start < 0) return "";
  depth = 0;
  for (let i = start; i < Math.min(html.length, start + 400000); i++) {
    const c = html[i];
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return html.slice(start, i + 1); }
  }
  return "";
}

/**
 * Read saves / reactions / comments of the MAIN pin from the page's embedded JSON.
 * A pin page also embeds related pins, so only the JSON object that has this pin's own id
 * (and carries its counters) is used. Returns null for any number that cannot be found.
 */
export function extractStats(html, id) {
  const re = new RegExp('"id"\\s*:\\s*"' + id + '"', "g");
  let m, tries = 0;
  while ((m = re.exec(html)) && tries++ < 20) {
    const obj = enclosing(html, m.index);
    if (!/"repin_count"|"saves"/.test(obj)) continue; // a reference stub, not the full pin
    const num = (r) => { const x = obj.match(r); return x ? Number(x[1]) : null; };
    let reactions = null;
    const rc = obj.match(/"reaction_counts"\s*:\s*\{([^}]*)\}/);
    if (rc) { reactions = 0; for (const n of rc[1].matchAll(/:\s*(\d+)/g)) reactions += Number(n[1]); }
    return {
      saves: num(/"repin_count"\s*:\s*(\d+)/) ?? num(/"saves"\s*:\s*(\d+)/),
      reactions,
      comments: num(/"comment_count"\s*:\s*(\d+)/),
    };
  }
  return { saves: null, reactions: null, comments: null };
}

/**
 * Pin ids found anywhere in the page: /pin/<id> links, and embedded JSON objects of "type":"pin"
 * (only the object's own top-level id, so nested ids such as the pinner's are ignored).
 */
export function extractPinIds(html) {
  const ids = new Set();
  for (const m of html.matchAll(/\/pin\/(\d{8,25})/g)) ids.add(m[1]);
  let n = 0;
  for (const m of html.matchAll(/"type"\s*:\s*"pin"/g)) {
    if (n++ > 500) break;
    const obj = enclosing(html, m.index);
    if (!obj) continue;
    let flat = obj.slice(1, -1), prev;
    do { prev = flat; flat = flat.replace(/\{[^{}]*\}/g, '""'); } while (flat !== prev);
    const id = flat.match(/"id"\s*:\s*"(\d{8,25})"/);
    if (id) ids.add(id[1]);
  }
  return [...ids];
}

/**
 * Turns a browser cookie export (Cookie-Editor / EditThisCookie array, or Playwright storage state)
 * into cookies Playwright accepts. Only pinterest cookies are kept.
 */
export function normalizeCookies(input) {
  const list = Array.isArray(input) ? input : Array.isArray(input?.cookies) ? input.cookies : [];
  const out = [];
  for (const c of list) {
    if (!c || typeof c.name !== "string" || typeof c.value !== "string" || !/pinterest\./i.test(String(c.domain || ""))) continue;
    const ss = String(c.sameSite || "").toLowerCase();
    const sameSite = ss === "no_restriction" || ss === "none" ? "None" : ss === "lax" ? "Lax" : ss === "strict" ? "Strict" : undefined;
    const exp = Number(c.expirationDate ?? c.expires);
    const cookie = { name: c.name, value: c.value, domain: c.domain, path: c.path || "/", httpOnly: !!c.httpOnly, secure: !!c.secure || sameSite === "None" };
    if (sameSite) cookie.sameSite = sameSite;
    if (Number.isFinite(exp) && exp > 0 && !c.session) cookie.expires = Math.floor(exp);
    out.push(cookie);
  }
  return out;
}
