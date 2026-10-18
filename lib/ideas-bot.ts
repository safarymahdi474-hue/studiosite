// Ad-idea bot: pulls fresh, low-popularity, high-resolution photos from Pixabay's official API
// (real views/likes/downloads numbers, free commercial license) and stores them locally.
// Search phrases come from config/ideas-keywords.txt (bags, shoes, hats, watches only).
import fs from "node:fs";
import path from "node:path";
import { env } from "./server-env";

type BotState = { running: boolean; last: null | { at: number; checked: number; added: number; error?: string } };
const g = globalThis as unknown as { __ideasBot?: BotState };
export const botState = (): BotState => (g.__ideasBot ||= { running: false, last: null });
export const botConfigured = () => !!process.env.PIXABAY_API_KEY;

const num = (v: string | undefined, d: number) => (Number(v) > 0 ? Number(v) : d);
const OK_MIME = ["image/jpeg", "image/png", "image/webp"];

// Short term used when a long phrase finds nothing (and as the default if the file is missing).
const BASE: Record<string, string> = { bag: "handbag", shoe: "sneakers", hat: "hat", watch: "wristwatch" };

function loadKeywords(): Record<string, string[]> {
  const out: Record<string, string[]> = { bag: [], shoe: [], hat: [], watch: [] };
  try {
    const text = fs.readFileSync(path.join(process.cwd(), "config", "ideas-keywords.txt"), "utf8");
    let cat = "";
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const m = line.match(/^\[(\w+)\]$/);
      if (m) {
        cat = m[1].toLowerCase();
        continue;
      }
      if (Object.hasOwn(out, cat)) {
        for (const kw of line.split(",")) {
          const k = kw.trim().slice(0, 100);
          if (k && !out[cat].includes(k)) out[cat].push(k);
        }
      }
    }
  } catch {
    /* missing file: fall back to the base terms below */
  }
  for (const c of Object.keys(out)) if (!out[c].length) out[c] = [BASE[c]];
  return out;
}

export async function runIdeasBot() {
  const key = process.env.PIXABAY_API_KEY;
  const st = botState();
  if (!key) return { checked: 0, added: 0, error: "کلید PIXABAY_API_KEY تنظیم نشده است." };
  if (st.running) return { checked: 0, added: 0, error: "ربات هم‌اکنون در حال اجراست." };
  st.running = true;
  const res: { checked: number; added: number; error?: string } = { checked: 0, added: 0 };
  try {
    const maxViews = num(process.env.IDEAS_MAX_VIEWS, 2500);
    const maxLikes = num(process.env.IDEAS_MAX_LIKES, 25);
    const maxDownloads = num(process.env.IDEAS_MAX_DOWNLOADS, 400);
    const target = num(process.env.IDEAS_PER_RUN, 20);
    const deadline = Date.now() + 60_000;

    // Shuffle inside each category, then interleave so every run covers all four.
    const lists = Object.entries(loadKeywords()).map(([cat, kws]) =>
      kws.map((kw) => [cat, kw] as const).sort(() => Math.random() - 0.5)
    );
    const pairs: (readonly [string, string])[] = [];
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) pairs.push(l[i]);

    const search = async (q: string, page: number): Promise<any[]> => {
      const url =
        `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}` +
        `&image_type=photo&order=latest&per_page=100&page=${page}&min_width=1600&safesearch=true`;
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error("http:" + r.status);
      const j: any = await r.json();
      return j.hits || [];
    };

    for (const [cat, kw] of pairs) {
      if (res.added >= target || Date.now() > deadline) break;
      const page = 1 + Math.floor(Math.random() * 3);
      let hits: any[];
      try {
        hits = await search(kw, page);
        if (!hits.length && kw !== BASE[cat]) hits = await search(BASE[cat], page);
      } catch (e: any) {
        res.error = String(e?.message).startsWith("http:") ? `Pixabay پاسخ ${String(e.message).slice(5)} داد.` : "خطا در ارتباط با Pixabay.";
        break;
      }
      for (const h of hits) {
        if (res.added >= target || Date.now() > deadline) break;
        res.checked++;
        try {
          if (!(h.views <= maxViews && h.likes <= maxLikes && h.downloads <= maxDownloads)) continue;
          if (!String(h.largeImageURL).startsWith("https://pixabay.com/") || !String(h.pageURL).startsWith("https://pixabay.com/")) continue;
          const seen = await env.DB.prepare("SELECT 1 x FROM ideas WHERE source='pixabay' AND source_id=?").bind(String(h.id)).first();
          if (seen) continue;
          const ir = await fetch(h.largeImageURL, { signal: AbortSignal.timeout(25_000) });
          const mime = (ir.headers.get("content-type") || "").split(";")[0].trim();
          if (!ir.ok || !OK_MIME.includes(mime)) continue;
          const bytes = new Uint8Array(await ir.arrayBuffer());
          if (bytes.length < 1000 || bytes.length > 15 * 1024 * 1024) continue;
          const id = crypto.randomUUID();
          await env.BUCKET.put(id, bytes);
          try {
            await env.DB.prepare(
              "INSERT INTO ideas(id,source,source_id,post_url,title,views,likes,downloads,mime,category,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
            )
              .bind(id, "pixabay", String(h.id), h.pageURL, String(h.tags || "").slice(0, 200), h.views, h.likes, h.downloads, mime, cat, Date.now())
              .run();
            res.added++;
          } catch {
            await env.BUCKET.delete(id);
          }
        } catch {
          /* skip this hit */
        }
      }
    }
  } catch {
    res.error = "خطا در اجرای ربات.";
  } finally {
    st.running = false;
    st.last = { at: Date.now(), ...res };
  }
  return res;
}
