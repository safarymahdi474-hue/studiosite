import { env } from "../../../../lib/server-env";
import { member } from "../../../../lib/members";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const u = await member();
    if (u.status !== "active") return new Response("", { status: 403 });
    const url = new URL(req.url);
    const id = url.searchParams.get("id") || "";
    const row: any = await env.DB.prepare("SELECT mime FROM ideas WHERE id=? AND hidden=0").bind(id).first();
    if (!row) return new Response("", { status: 404 });
    const f = await env.BUCKET.get(id);
    if (!f) return new Response("", { status: 404 });
    const headers: Record<string, string> = {
      "Content-Type": row.mime,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    };
    if (url.searchParams.get("dl")) {
      const ext = row.mime === "image/png" ? "png" : row.mime === "image/webp" ? "webp" : "jpg";
      headers["Content-Disposition"] = `attachment; filename="idea-${id.slice(0, 8)}.${ext}"`;
    }
    return new Response(f.body, { headers });
  } catch (e: any) {
    return new Response("", { status: e?.message === "401" ? 401 : 400 });
  }
}
