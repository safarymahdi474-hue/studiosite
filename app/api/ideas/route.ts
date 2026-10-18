import { env } from "../../../lib/server-env";
import { member } from "../../../lib/members";
import { sameOrigin } from "../../../lib/same-origin";
import { botConfigured, botState, runIdeasBot } from "../../../lib/ideas-bot";

export const dynamic = "force-dynamic";

const has = (u: any, r: string) => u.roles.split(",").includes(r);
const canManage = (u: any) => has(u, "admin") || has(u, "staff");
const q = (s: string, ...v: any[]) => env.DB.prepare(s).bind(...v);

function fail(e: any) {
  const m = e?.message;
  const status = m === "401" ? 401 : m === "403" ? 403 : m === "exists" ? 409 : 400;
  const error =
    m === "exists" ? "این پست قبلاً اضافه شده است." : status === 401 ? "ابتدا وارد شوید." : status === 403 ? "دسترسی ندارید." : "درخواست معتبر نیست.";
  return Response.json({ error }, { status });
}

async function active() {
  const u = await member();
  if (u.status !== "active") throw Error("403");
  return u;
}

function sniff(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function GET() {
  try {
    const u = await active();
    const rows = (
      await q(
        "SELECT i.id,i.source,i.post_url,i.title,i.views,i.likes,i.downloads,i.category,i.status,i.used_at,i.created_at,x.name used_by_name FROM ideas i LEFT JOIN users x ON x.id=i.used_by WHERE i.hidden=0 ORDER BY i.created_at DESC LIMIT 500"
      ).all()
    ).results;
    const st = botState();
    return Response.json({ ideas: rows, canManage: canManage(u), bot: { configured: botConfigured(), running: st.running, last: st.last } });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) throw Error("403");
    const u = await active();

    // Manual add (multipart): post link + image file.
    if ((req.headers.get("content-type") || "").startsWith("multipart/form-data")) {
      if (!canManage(u)) throw Error("403");
      const fd = await req.formData();
      const file = fd.get("file");
      if (!(file instanceof File) || file.size < 1 || file.size > 10 * 1024 * 1024) throw Error("invalid");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = sniff(bytes);
      if (!mime) throw Error("invalid");
      const link = new URL(String(fd.get("url") || "").trim());
      if (!/^https?:$/.test(link.protocol)) throw Error("invalid");
      link.hash = "";
      if (/(^|\.)pinterest\./i.test(link.hostname)) link.search = "";
      const category = String(fd.get("category") || "");
      if (!["bag", "shoe", "hat", "watch"].includes(category)) throw Error("invalid");
      const title = String(fd.get("title") || "").trim().slice(0, 200);
      const sid = (link.hostname.toLowerCase() + link.pathname.replace(/\/$/, "") + link.search).slice(0, 500);
      if (await q("SELECT 1 x FROM ideas WHERE source='manual' AND source_id=?", sid).first()) throw Error("exists");
      const id = crypto.randomUUID();
      await env.BUCKET.put(id, bytes);
      try {
        await q(
          "INSERT INTO ideas(id,source,source_id,post_url,title,mime,category,added_by,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
          id, "manual", sid, link.toString(), title, mime, category, u.id, Date.now()
        ).run();
      } catch (e) {
        await env.BUCKET.delete(id);
        throw e;
      }
      return Response.json({ ok: true });
    }

    const b: any = await req.json();
    const id = typeof b.id === "string" ? b.id : "";
    if (b.action === "use") {
      await q("UPDATE ideas SET status='used',used_by=?,used_at=? WHERE id=? AND hidden=0 AND status='new'", u.id, Date.now(), id).run();
    } else if (b.action === "unuse") {
      if (!canManage(u)) throw Error("403");
      await q("UPDATE ideas SET status='new',used_by=NULL,used_at=NULL WHERE id=?", id).run();
    } else if (b.action === "hide") {
      if (!canManage(u)) throw Error("403");
      await q("UPDATE ideas SET hidden=1 WHERE id=?", id).run();
      await env.BUCKET.delete(id); // row stays hidden, so the same post is never added again
    } else if (b.action === "fetch") {
      if (!canManage(u)) throw Error("403");
      const r = await runIdeasBot();
      return Response.json({ ok: !r.error, ...r });
    } else throw Error("invalid");
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
