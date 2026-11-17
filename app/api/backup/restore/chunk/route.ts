import { member } from "../../../../../lib/members";
import { sameOrigin } from "../../../../../lib/same-origin";
import { appendChunk, backupError } from "../../../../../lib/backup";

export const dynamic = "force-dynamic";

const MAX_CHUNK = 16 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) throw Error("403");
    const u = await member();
    if (u.status !== "active" || !u.roles.split(",").includes("admin")) throw Error("403");
    if (req.headers.get("x-confirm") !== "restore") throw Error("bad-archive");
    const url = new URL(req.url);
    if (Number(req.headers.get("content-length") || 0) > MAX_CHUNK) throw Error("bad-archive");
    const data = Buffer.from(await req.arrayBuffer());
    if (!data.length || data.length > MAX_CHUNK) throw Error("bad-archive");
    const max = (Number(process.env.BACKUP_MAX_MB) > 0 ? Number(process.env.BACKUP_MAX_MB) : 4096) * 1024 * 1024;
    const r = appendChunk(url.searchParams.get("id") || "", Number(url.searchParams.get("offset")), data, max);
    if (r !== "ok") throw Error(r === "too-big" ? "too-big" : "mismatch");
    return Response.json({ ok: true });
  } catch (e: any) {
    const [status, error] = backupError(e?.message);
    return Response.json({ error }, { status });
  }
}
