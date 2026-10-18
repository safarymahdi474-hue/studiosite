// Endpoint used only by the Pinterest bot service (Bearer token = IDEAS_IMPORT_TOKEN).
import { timingSafeEqual } from "node:crypto";
import { env } from "../../../../lib/server-env";
import { sniffImage } from "../../../../lib/image";

export const dynamic = "force-dynamic";

const json = (body: any, status = 200) => Response.json(body, { status });

function authed(req: Request) {
  const token = process.env.IDEAS_IMPORT_TOKEN || "";
  if (token.length < 16) return false;
  const h = req.headers.get("authorization") || "";
  const given = Buffer.from(h.startsWith("Bearer ") ? h.slice(7) : "");
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const count = (v: any) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : null);

// Which of these Pinterest pin ids do we already know (including hidden ones)?
export async function GET(req: Request) {
  if (!authed(req)) return json({ error: "unauthorized" }, 401);
  const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").filter((s) => /^\d{5,25}$/.test(s)).slice(0, 200);
  if (!ids.length) return json({ known: [] });
  const rows = (
    await env.DB.prepare(`SELECT source_id FROM ideas WHERE source='pinterest' AND source_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()
  ).results;
  return json({ known: rows.map((r: any) => r.source_id) });
}

export async function POST(req: Request) {
  if (!authed(req)) return json({ error: "unauthorized" }, 401);
  try {
    const b: any = await req.json();

    if (b.type === "report") {
      const r = {
        at: Date.now(),
        keywords: count(b.keywords) ?? 0,
        pinsSeen: count(b.pinsSeen) ?? 0,
        checked: count(b.checked) ?? 0,
        statsFound: count(b.statsFound) ?? 0,
        sent: count(b.sent) ?? 0,
        blocked: !!b.blocked,
        error: String(b.error || "").slice(0, 200),
      };
      await env.DB.prepare("INSERT INTO idea_meta(key,value) VALUES('pinterest_report',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(r)).run();
      return json({ ok: true });
    }

    const m = String(b.pin_url || "").match(/^https:\/\/([a-z]{2,3}\.)?pinterest\.[a-z.]{2,10}\/pin\/(\d{5,25})/);
    const category = String(b.category || "");
    if (!m || !["bag", "shoe", "hat", "watch"].includes(category)) return json({ error: "invalid" }, 400);
    const pinId = m[2];
    const urls: string[] = (Array.isArray(b.image_urls) ? b.image_urls : []).map(String).filter((u: string) => /^https:\/\/i\.pinimg\.com\/[A-Za-z0-9/_\-.]+$/.test(u)).slice(0, 3);
    if (!urls.length) return json({ error: "invalid" }, 400);

    if (await env.DB.prepare("SELECT 1 x FROM ideas WHERE source='pinterest' AND source_id=?").bind(pinId).first()) return json({ error: "exists" }, 409);

    let img: { bytes: Uint8Array; mime: string } | null = null;
    for (const u of urls) {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(25_000) });
        if (!r.ok) continue;
        const bytes = new Uint8Array(await r.arrayBuffer());
        const mime = sniffImage(bytes);
        if (!mime || bytes.length < 60_000 || bytes.length > 15 * 1024 * 1024) continue; // small file = low quality
        img = { bytes, mime };
        break;
      } catch {
        /* try next */
      }
    }
    if (!img) return json({ error: "image" }, 422);

    const id = crypto.randomUUID();
    await env.BUCKET.put(id, img.bytes);
    try {
      await env.DB.prepare(
        "INSERT INTO ideas(id,source,source_id,post_url,title,likes,saves,comments,mime,category,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
      )
        .bind(id, "pinterest", pinId, `https://www.pinterest.com/pin/${pinId}/`, String(b.title || "").trim().slice(0, 200), count(b.reactions), count(b.saves), count(b.comments), img.mime, category, Date.now())
        .run();
    } catch {
      await env.BUCKET.delete(id);
      return json({ error: "exists" }, 409);
    }
    return json({ ok: true }, 201);
  } catch {
    return json({ error: "invalid" }, 400);
  }
}
