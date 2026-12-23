import { member } from "../../../lib/members";
import { env } from "../../../lib/server-env";
import { download } from "../../../lib/billing";

export async function GET(req: Request) {
  try {
    const u = await member();
    if (u.status !== "active" || !u.roles.split(",").includes("admin"))
      return new Response(null, { status: 403 });
    const params = new URL(req.url).searchParams;
    const kind = params.get("kind") || "",
      id = params.get("id") || "";
    if (
      !["customer", "artist", "group"].includes(kind) ||
      !/^[a-zA-Z0-9-]{1,64}$/.test(id)
    )
      return new Response(null, { status: 400 });
    const bytes = download(env.DB.db, kind, id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="VUNO-' + kind + "-" + id + '.xlsx"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return new Response(null, {
      status: e instanceof Error && e.message === "401" ? 401 : 404,
    });
  }
}
