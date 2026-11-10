import { Readable } from "node:stream";
import { member } from "../../../../lib/members";
import { sameOrigin } from "../../../../lib/same-origin";
import { restoreFromStream } from "../../../../lib/backup";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, [number, string]> = {
  "bad-archive": [400, "فایل بکاپ معتبر نیست یا ناقص است."],
  newer: [400, "این بکاپ از نسخه‌ی جدیدتری از سایت است و روی این نسخه بازگردانی نمی‌شود."],
  "no-admin": [400, "بکاپ هیچ مدیر فعالی با رمز عبور ندارد؛ برای جلوگیری از قفل شدن سایت بازگردانی انجام نشد."],
  "too-big": [413, "حجم بکاپ از حد مجاز بیشتر است (متغیر BACKUP_MAX_MB)."],
  busy: [409, "عملیات دیگری در حال اجراست."],
  "401": [401, "ابتدا وارد شوید."],
  "403": [403, "فقط مدیر می‌تواند بکاپ را بازگردانی کند."],
};

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) throw Error("403");
    const u = await member();
    if (u.status !== "active" || !u.roles.split(",").includes("admin")) throw Error("403");
    if (req.headers.get("x-confirm") !== "restore" || !req.body) throw Error("bad-archive");
    const max = (Number(process.env.BACKUP_MAX_MB) > 0 ? Number(process.env.BACKUP_MAX_MB) : 4096) * 1024 * 1024;
    const r = await restoreFromStream(Readable.fromWeb(req.body as any), max);
    return Response.json({ ok: true, ...r.counts });
  } catch (e: any) {
    const [status, error] = MESSAGES[e?.message] || [500, "بازگردانی ناموفق بود؛ اطلاعات فعلی سایت دست‌نخورده ماند."];
    return Response.json({ error }, { status });
  }
}
