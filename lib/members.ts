import { env } from "./server-env";
import { getSessionUser } from "./session";

const q = (s: string, ...v: any[]) => env.DB.prepare(s).bind(...v);
const has = (u: any, r: string) => u.roles.split(",").includes(r);

export async function member() {
  const s = await getSessionUser();
  if (!s) throw Error("401");
  const u: any = await q("SELECT * FROM users WHERE id=?", s.userId).first();
  if (!u) throw Error("401");
  return u;
}

export async function access(u: any, id: string) {
  const p: any = await q("SELECT * FROM projects WHERE id=?", id).first();
  if (!p || (!has(u, "admin") && p.creator_id !== u.id && p.artist_id !== u.id && !(has(u, "artist") && p.status === "ready"))) throw Error("403");
  return p;
}
