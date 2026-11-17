import { Readable } from "node:stream";
import { member } from "../../../../lib/members";
import { sameOrigin } from "../../../../lib/same-origin";
import { backupError, restoreFromStream, restoreJobStatus, startRestoreJob } from "../../../../lib/backup";

export const dynamic = "force-dynamic";

const maxBytes = () => (Number(process.env.BACKUP_MAX_MB) > 0 ? Number(process.env.BACKUP_MAX_MB) : 4096) * 1024 * 1024;

async function admin(req: Request) {
  if (!sameOrigin(req)) throw Error("403");
  const u = await member();
  if (u.status !== "active" || !u.roles.split(",").includes("admin")) throw Error("403");
  if (req.headers.get("x-confirm") !== "restore") throw Error("bad-archive");
}

// Progress of a running restore. The job id is a random secret, so no login is needed:
// after a successful restore the old session may no longer exist.
export async function GET(req: Request) {
  const st = restoreJobStatus(new URL(req.url).searchParams.get("job") || "");
  if (!st) return Response.json({ error: "کار بازگردانی پیدا نشد." }, { status: 404 });
  return Response.json({ state: st.state, counts: st.counts, safety: st.safety, error: st.error ? backupError(st.error)[1] : undefined });
}

export async function POST(req: Request) {
  try {
    await admin(req);
    const upload = new URL(req.url).searchParams.get("upload");
    if (upload) return Response.json({ job: startRestoreJob(upload, maxBytes()) }, { status: 202 }); // chunked upload finished
    if (!req.body) throw Error("bad-archive"); // small files may still be streamed in one request
    const r = await restoreFromStream(Readable.fromWeb(req.body as any), maxBytes());
    return Response.json({ ok: true, ...r.counts });
  } catch (e: any) {
    const [status, error] = backupError(e?.message);
    return Response.json({ error }, { status });
  }
}
