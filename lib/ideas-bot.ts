// Ad-idea bot: pulls fresh, low-popularity, high-resolution photos from Pixabay's official API
// (real views/likes/downloads numbers, free commercial license) and stores them locally.
import { env } from "./server-env";

type BotState = { running: boolean; last: null | { at: number; checked: number; added: number; error?: string } };
const g = globalThis as unknown as { __ideasBot?: BotState };
export const botState = (): BotState => (g.__ideasBot ||= { running: false, last: null });
export const botConfigured = () => !!process.env.PIXABAY_API_KEY;

const num = (v: string | undefined, d: number) => (Number(v) > 0 ? Number(v) : d);
// Only these four product types are collected: bags, shoes, hats, watches.
const GROUPS: Record<string, string[]> = {
  bag: ["handbag", "leather bag", "backpack", "tote bag"],
  shoe: ["sneakers", "shoes", "boots", "high heels"],
  hat: ["hat", "baseball cap", "beanie", "fedora"],
  watch: ["wristwatch", "luxury watch", "smartwatch"],
};
const OK_MIME = ["image/jpeg", "image/png", "image/webp"];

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
    const pairs = Object.entries(GROUPS)
      .flatMap(([cat, kws]) => kws.map((kw) => [cat, kw] as const))
      .sort(() => Math.random() - 0.5);

    for (const [cat, kw] of pairs) {
      if (res.added >= target || Date.now() > deadline) break;
      const page = 1 + Math.floor(Math.random() * 3);
      const url =
        `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(kw)}` +
        `&image_type=photo&order=latest&per_page=100&page=${page}&min_width=1600&safesearch=true`;
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) {
        res.error = `Pixabay پاسخ ${r.status} داد.`;
        break;
      }
      const j: any = await r.json();
      for (const h of j.hits || []) {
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
