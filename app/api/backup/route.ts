import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { DATA_DIR } from "../../../lib/server-env";
import { member } from "../../../lib/members";
import { backupInfo, createBackupFile, withBusy } from "../../../lib/backup";

export const dynamic = "force-dynamic";

async function admin() {
  const u = await member();
  if (u.status !== "active" || !u.roles.split(",").includes("admin")) throw Error("403");
}

export async function GET(req: Request) {
  try {
    await admin();
    if (new URL(req.url).searchParams.get("info")) return Response.json(backupInfo());
    const dir = path.join(DATA_DIR, "tmp");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `backup-${Date.now()}-${crypto.randomUUID()}.tar.gz`);
    try {
      await withBusy(() => createBackupFile(file));
    } catch (e) {
      fs.rmSync(file, { force: true });
      throw e;
    }
    const size = fs.statSync(file).size;
    const stream = fs.createReadStream(file);
    stream.on("close", () => fs.rm(file, { force: true }, () => {}));
    const name = `atelier-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.tar.gz`;
    return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
      headers: {
        "Content-Type": "application/gzip",
        "Content-Length": String(size),
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e: any) {
    const m = e?.message;
    const status = m === "401" ? 401 : m === "403" ? 403 : m === "busy" ? 409 : 500;
    const error = status === 401 ? "ابتدا وارد شوید." : status === 403 ? "فقط مدیر به بکاپ دسترسی دارد." : status === 409 ? "عملیات دیگری در حال اجراست." : "ساخت بکاپ ناموفق بود.";
    return Response.json({ error }, { status });
  }
}
