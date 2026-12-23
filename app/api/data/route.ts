import { closePeriods } from "../../../lib/billing";
import { env } from "../../../lib/server-env";
import { member, access } from "../../../lib/members";
import { sameOrigin } from "../../../lib/same-origin";
import { hashPassword } from "../../../lib/auth-core";
import { parseUsd } from "../../../lib/money";
const CATEGORIES = [
  "photo_set",
  "studio",
  "multi_concept",
  "multi_shot",
  "single_shot",
];
const db = () => env.DB!;
const uid = () => crypto.randomUUID();
const q = (s: string, ...v: any[]) =>
  db()
    .prepare(s)
    .bind(...v);
const has = (u: any, r: string) => u.roles.split(",").includes(r);
function requireRole(u: any, r: string) {
  if (!has(u, "admin") && !has(u, r)) throw Error("403");
}
function bad(e: any) {
  if (e.message?.includes("UNIQUE constraint failed: artist_invoice_items.id"))
    return Response.json(
      { error: "این ردیف قبلاً ثبت شده است." },
      { status: 409 },
    );
  if (
    [
      "duplicate-project",
      "stale-period",
      "conflicting-project",
      "locked-line",
    ].includes(e.message)
  )
    return Response.json(
      {
        error:
          e.message === "stale-period"
            ? "دوره تغییر کرده یا قبلاً بسته شده است. اطلاعات را تازه کنید."
            : "این پروژه قبلاً ثبت شده یا مبلغ و آرتیست آن با ردیف قبلی سازگار نیست.",
      },
      { status: 409 },
    );
  if (e.message === "exists")
    return Response.json(
      { error: "این ایمیل قبلاً ثبت شده است." },
      { status: 409 },
    );
  const s = e.message === "401" ? 401 : e.message === "403" ? 403 : 400;
  return Response.json(
    {
      error:
        s === 403
          ? "اجازه انجام این عملیات را ندارید."
          : s === 401
            ? "ابتدا وارد حساب شوید."
            : "درخواست معتبر نیست یا وضعیت رکورد تغییر کرده است.",
    },
    { status: s },
  );
}
export async function GET(req: Request) {
  try {
    const u = await member();
    if (u.status !== "active") return Response.json({ user: u });
    if (new URL(req.url).searchParams.get("lite"))
      return Response.json({
        user: u,
        notifications: (
          await q(
            "SELECT * FROM notifications WHERE user_id=? ORDER BY created DESC",
            u.id,
          ).all()
        ).results,
      });
    const admin = has(u, "admin");
    const projects = (
      await q(
        `SELECT p.*,e.name employer_name,u.name artist_name FROM projects p JOIN employers e ON e.id=p.employer_id LEFT JOIN users u ON u.id=p.artist_id WHERE ? OR p.creator_id=? OR p.artist_id=? OR (? AND p.status='ready') ORDER BY p.created DESC`,
        admin ? 1 : 0,
        u.id,
        u.id,
        has(u, "artist") ? 1 : 0,
      ).all()
    ).results;
    const all = async (s: string, ...v: any[]) =>
      (await q(s, ...v).all()).results;
    return Response.json({
      user: u,
      projects,
      employers:
        admin || has(u, "staff")
          ? await all("SELECT * FROM employers ORDER BY created DESC")
          : [],
      users: admin ? await all("SELECT * FROM users") : [],
      requests: await all(
        `SELECT r.*,u.name user_name,p.title FROM requests r JOIN users u ON u.id=r.user_id JOIN projects p ON p.id=r.project_id WHERE ? OR r.user_id=?`,
        admin ? 1 : 0,
        u.id,
      ),
      invoices: admin
        ? await all(
            "SELECT i.*,coalesce(i.archived_name,e.name) employer_name,COALESCE(SUM(x.amount),0) total,COUNT(x.id) count FROM invoices i JOIN employers e ON e.id=i.employer_id LEFT JOIN invoice_items x ON x.invoice_id=i.id GROUP BY i.id ORDER BY i.closed IS NOT NULL,i.created DESC,i.rowid DESC",
          )
        : [],
      board: await all(
        "SELECT id,name,hearts FROM users WHERE status='active' AND (','||roles||',') LIKE '%,artist,%' AND (','||roles||',') NOT LIKE '%,admin,%' ORDER BY hearts ASC,name",
      ),
      penalty:
        (
          (await q(
            "SELECT value FROM app_settings WHERE key='penalty'",
          ).first()) as any
        )?.value || "",
      artistInvoices: admin
        ? await all(
            "SELECT i.*,coalesce(i.archived_name,u.name) artist_name,COALESCE(SUM(x.amount),0) total,COUNT(x.id) count FROM artist_invoices i JOIN users u ON u.id=i.artist_id LEFT JOIN artist_invoice_items x ON x.invoice_id=i.id GROUP BY i.id ORDER BY i.closed IS NOT NULL,i.created DESC,i.rowid DESC",
          )
        : [],
      artistItems: admin
        ? await all(
            "SELECT x.*,p.title project_title FROM artist_invoice_items x LEFT JOIN projects p ON p.id=x.project_id ORDER BY x.created DESC",
          )
        : [],
      library: await all(
        "SELECT l.*,u.name user_name FROM library l JOIN users u ON u.id=l.user_id",
      ),
      audit: admin
        ? await all(
            "SELECT a.*,u.name FROM audit a JOIN users u ON u.id=a.user_id ORDER BY a.created DESC LIMIT 100",
          )
        : [],
      notifications: await all(
        "SELECT * FROM notifications WHERE user_id=? ORDER BY created DESC",
        u.id,
      ),
      files: await all(
        "SELECT f.* FROM files f JOIN projects p ON p.id=f.project_id WHERE ? OR p.creator_id=? OR p.artist_id=?",
        admin ? 1 : 0,
        u.id,
        u.id,
      ),
    });
  } catch (e) {
    return bad(e);
  }
}
export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) throw Error("403");
    const u = await member();
    if (u.status !== "active") throw Error("403");
    const b: any = await req.json();
    const str = (k: string, max = 4000) => {
      if (typeof b[k] !== "string" || !b[k].trim() || b[k].length > max)
        throw Error("invalid");
      return b[k].trim();
    };
    const id = typeof b.id === "string" ? b.id : "";
    const a = str("action", 40);
    const log = q(
      "INSERT INTO audit(id,user_id,action,target,detail) VALUES(?,?,?,?,?)",
      uid(),
      u.id,
      a,
      id,
      typeof b.note === "string" ? b.note.slice(0, 4000) : "",
    );
    let ops: any[] = [];
    let projectId: string | undefined;
    if (a === "employer") {
      requireRole(u, "staff");
      ops = [
        q(
          "INSERT INTO employers(id,name,phone,notes) VALUES(?,?,?,?)",
          uid(),
          str("name", 150),
          String(b.phone || "").slice(0, 60),
          String(b.notes || "").slice(0, 4000),
        ),
      ];
    } else if (a === "project") {
      requireRole(u, "staff");
      projectId = uid();
      if (!["urgent", "high", "normal", "low"].includes(b.priority))
        throw Error("invalid");
      if (b.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(b.deadline))
        throw Error("invalid");
      if (!CATEGORIES.includes(b.category)) throw Error("invalid");
      ops = [
        q(
          "INSERT INTO projects(id,title,description,employer_id,creator_id,priority,deadline,category) VALUES(?,?,?,?,?,?,?,?)",
          projectId,
          str("title", 200),
          str("description"),
          str("employer_id", 100),
          u.id,
          b.priority,
          b.deadline || null,
          b.category,
        ),
      ];
    } else if (a === "request") {
      requireRole(u, "artist");
      const p = await access(u, id);
      if (p.status !== "ready") throw Error("invalid");
      ops = [
        q(
          "INSERT INTO requests(id,project_id,user_id) SELECT ?,id,? FROM projects WHERE id=? AND status='ready' AND artist_id IS NULL",
          uid(),
          u.id,
          id,
        ),
      ];
    } else if (a === "assign") {
      requireRole(u, "admin");
      const r: any = await q(
        "SELECT * FROM requests WHERE id=? AND status='pending'",
        id,
      ).first();
      if (!r) throw Error("invalid");
      ops = [
        q(
          "UPDATE projects SET artist_id=?,status='working' WHERE id=? AND status='ready' AND artist_id IS NULL",
          r.user_id,
          r.project_id,
        ),
        q(
          "UPDATE requests SET status=CASE WHEN user_id=(SELECT artist_id FROM projects WHERE id=?) THEN 'approved' ELSE 'rejected' END WHERE project_id=? AND status='pending'",
          r.project_id,
          r.project_id,
        ),
        q(
          "INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)",
          uid(),
          r.user_id,
          "نتیجه درخواست پروژه شما مشخص شد.",
        ),
      ];
    } else if (a === "deliver") {
      const p = await access(u, id);
      if (
        p.artist_id !== u.id ||
        !["working", "revision"].includes(p.status) ||
        parseUsd(b.price ?? b.amount) === null
      )
        throw Error("403");
      ops = [
        q(
          "UPDATE projects SET status='review',amount=? WHERE id=? AND artist_id=? AND status IN ('working','revision')",
          parseUsd(b.price ?? b.amount),
          id,
          u.id,
        ),
        q(
          "INSERT INTO deliveries(id,project_id,user_id,note) VALUES(?,?,?,?)",
          uid(),
          id,
          u.id,
          str("note"),
        ),
      ];
    } else if (a === "approve") {
      requireRole(u, "admin");
      const p = await access(u, id);
      if (p.status !== "review" || p.amount <= 0 || !p.artist_id)
        throw Error("invalid");
      ops = [
        q(
          "UPDATE projects SET status='done' WHERE id=? AND status='review' AND amount=? AND artist_id=?",
          id,
          p.amount,
          p.artist_id,
        ),
        q(
          "INSERT INTO notifications(id,user_id,message) SELECT ?,?,? WHERE changes()=1",
          uid(),
          p.artist_id,
          "تحویل پروژه تأیید شد.",
        ),
      ];
    } else if (a === "revision") {
      requireRole(u, "admin");
      const p = await access(u, id);
      if (p.status !== "review") throw Error("invalid");
      ops = [
        q(
          "UPDATE projects SET status='revision' WHERE id=? AND status='review'",
          id,
        ),
        q(
          "INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)",
          uid(),
          p.artist_id,
          str("note"),
        ),
      ];
    } else if (
      ["close", "artist_invoice_close", "artist_group_close"].includes(a)
    ) {
      requireRole(u, "admin");
      const group = a === "artist_group_close";
      const file = closePeriods(
        db().db,
        a === "close" ? "customer" : "artist",
        group ? b.periods : [{ id, total: b.total, count: b.count }],
        u.id,
        group,
      );
      return Response.json({ ok: true, file });
    } else if (a === "user") {
      requireRole(u, "admin");
      if (
        id === u.id ||
        !["active", "rejected"].includes(b.status) ||
        !Array.isArray(b.roles) ||
        !b.roles.length ||
        b.roles.some((r: string) => !["admin", "staff", "artist"].includes(r))
      )
        throw Error("invalid");
      ops = [
        q(
          "UPDATE users SET status=?,roles=? WHERE id=?",
          b.status,
          b.roles.join(","),
          id,
        ),
      ];
    } else if (a === "library") {
      requireRole(u, "artist");
      if (
        !["prompt", "character", "clothing"].includes(b.kind) ||
        !["کفش", "کیف", "کلاه", "ساعت", "لباس", "کاراکتر"].includes(b.category)
      )
        throw Error("invalid");
      ops = [
        q(
          "INSERT INTO library(id,kind,title,category,prompt,user_id) VALUES(?,?,?,?,?,?)",
          uid(),
          b.kind,
          str("title", 200),
          b.category,
          str("prompt", 12000),
          u.id,
        ),
      ];
    } else if (a === "copy") {
      ops = [q("UPDATE library SET copies=copies+1 WHERE id=?", id)];
    } else if (a === "read") {
      ops = [
        q("UPDATE notifications SET read=1 WHERE id=? AND user_id=?", id, u.id),
      ];
    } else if (a === "whip") {
      requireRole(u, "admin");
      const t: any = await q("SELECT * FROM users WHERE id=?", id).first();
      if (
        !t ||
        !has(t, "artist") ||
        has(t, "admin") ||
        t.status !== "active" ||
        t.hearts <= 0
      )
        throw Error("invalid");
      const token = uid();
      ops = [
        q(
          "UPDATE users SET hearts=hearts-1,whips=whips+1,whip_token=? WHERE id=? AND hearts>0",
          token,
          id,
        ),
        q(
          "INSERT INTO notifications(id,user_id,message) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM users WHERE id=? AND whip_token=?)",
          uid(),
          id,
          "شما شلاق خوردید.",
          id,
          token,
        ),
        q(
          "INSERT INTO notifications(id,user_id,message) SELECT lower(hex(randomblob(16))),a.id,? FROM users a WHERE a.status='active' AND a.id<>? AND EXISTS(SELECT 1 FROM users WHERE id=? AND whip_token=?)",
          "آرتیست " + t.name + " شلاق خورد.",
          id,
          id,
          token,
        ),
        q(
          "INSERT INTO notifications(id,user_id,message) SELECT lower(hex(randomblob(16))),a.id,? FROM users a WHERE a.status='active' AND (','||a.roles||',') LIKE '%,admin,%' AND EXISTS(SELECT 1 FROM users WHERE id=? AND hearts=0 AND whip_token=?)",
          "آرتیست " +
            t.name +
            " همه قلب‌هایش را از دست داد. برای ریست، به بخش مدیریت اعضا بروید.",
          id,
          token,
        ),
      ];
    } else if (a === "reset_hearts") {
      requireRole(u, "admin");
      const t: any = await q("SELECT * FROM users WHERE id=?", id).first();
      if (!t || !has(t, "artist") || has(t, "admin")) throw Error("invalid");
      ops = [
        q("UPDATE users SET hearts=10 WHERE id=?", id),
        q(
          "INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)",
          uid(),
          id,
          "قلب‌های شما بازیابی شد.",
        ),
      ];
    } else if (a === "whip_ack") {
      ops = [q("UPDATE users SET whips=0 WHERE id=?", u.id)];
    } else if (a === "add_admin") {
      requireRole(u, "admin");
      const email = str("email", 254).toLowerCase();
      const pw = typeof b.password === "string" ? b.password : "";
      if (
        !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email) ||
        pw.length < 8 ||
        pw.length > 200
      )
        throw Error("invalid");
      if (await q("SELECT 1 x FROM users WHERE lower(email)=?", email).first())
        throw Error("exists");
      const nid = uid();
      ops = [
        q(
          "INSERT INTO users(id,name,email,roles,status) VALUES(?,?,?,'admin,staff','active')",
          nid,
          str("name", 100),
          email,
        ),
        q(
          "INSERT INTO credentials(user_id,password_hash) VALUES(?,?)",
          nid,
          hashPassword(pw),
        ),
      ];
    } else if (a === "set_penalty") {
      requireRole(u, "admin");
      const t = typeof b.text === "string" ? b.text.trim().slice(0, 300) : "";
      ops = [
        q(
          "INSERT INTO app_settings(key,value) VALUES('penalty',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
          t,
        ),
      ];
    } else if (a === "artist_item_add") {
      requireRole(u, "admin");
      const artist: any = await q(
        "SELECT * FROM users WHERE id=?",
        typeof b.artist_id === "string" ? b.artist_id : "",
      ).first();
      if (!artist || !has(artist, "artist") || artist.status !== "active")
        throw Error("invalid");
      const price = parseUsd(b.price);
      if (price === null) throw Error("invalid");
      const pid =
        typeof b.project_id === "string" && b.project_id ? b.project_id : null;
      if (
        pid &&
        !(await q(
          "SELECT 1 x FROM projects WHERE id=? AND artist_id=? AND status=? AND amount=?",
          pid,
          artist.id,
          "done",
          price,
        ).first())
      )
        throw Error("invalid");
      ops = [
        q(
          "INSERT OR IGNORE INTO artist_invoices(id,artist_id) VALUES(?,?)",
          uid(),
          artist.id,
        ),
        q(
          "INSERT INTO artist_invoice_items(id,invoice_id,project_id,title,amount) SELECT ?,id,?,?,? FROM artist_invoices WHERE artist_id=? AND status='open'",
          typeof b.requestId === "string" && /^[a-f0-9-]{36}$/.test(b.requestId)
            ? b.requestId
            : uid(),
          pid,
          str("title", 200),
          price,
          artist.id,
        ),
      ];
    } else if (a === "artist_item_delete") {
      requireRole(u, "admin");
      ops = [
        q(
          "DELETE FROM artist_invoice_items WHERE id=? AND automatic=0 AND invoice_id IN (SELECT id FROM artist_invoices WHERE status='open')",
          id,
        ),
      ];
    } else throw Error("invalid");
    await db().batch(a === "whip_ack" ? ops : [...ops, log]);
    return Response.json({ ok: true, projectId });
  } catch (e) {
    return bad(e);
  }
}
