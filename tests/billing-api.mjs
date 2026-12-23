// Integration test for Node 24. Real route handlers and temp SQLite; mock only session and password module.
import { registerHooks } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "vuno-finance-"));
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "./session")
      return {
        shortCircuit: true,
        url: "data:text/javascript,export const getSessionUser=async()=>({userId:globalThis.testUser})",
      };
    if (spec.endsWith("/auth-core"))
      return {
        shortCircuit: true,
        url: "data:text/javascript,export const hashPassword=()=>{throw Error()}",
      };
    return next(
      spec.startsWith(".") && !spec.endsWith(".ts") ? spec + ".ts" : spec,
      ctx,
    );
  },
});
const { env } = await import("../lib/server-env.ts");
const { GET, POST } = await import("../app/api/data/route.ts");
const { GET: file } = await import("../app/api/invoices/route.ts");
const db = env.DB.db;
db.exec(
  "INSERT INTO users(id,name,email,roles,status) VALUES ('u','admin','admin','admin','active'),('a','artist','a','artist','active'); INSERT INTO employers(id,name) VALUES('e','company'); INSERT INTO projects(id,title,employer_id,creator_id,artist_id,status) VALUES('p','design','e','u','a','working')",
);
const post = (b) =>
  POST(
    new Request("https://test/api/data", {
      method: "POST",
      headers: { origin: "https://test", host: "test" },
      body: JSON.stringify(b),
    }),
  );
const get = async () =>
  await (await GET(new Request("https://test/api/data"))).json();
globalThis.testUser = "a";
assert.equal(
  (await post({ action: "deliver", id: "p", price: "123.45", note: "test" }))
    .status,
  200,
);
assert.equal((await post({ action: "approve", id: "p" })).status, 403);
globalThis.testUser = "u";
assert.equal((await post({ action: "approve", id: "p" })).status, 200);
assert.notEqual((await post({ action: "approve", id: "p" })).status, 200);
const state = await get();
for (const [list, action] of [
  ["invoices", "close"],
  ["artistInvoices", "artist_invoice_close"],
]) {
  const { id, total, count } = state[list][0];
  assert.equal(total, 12345);
  assert.equal(count, 1);
  const b = { id, total, count, action };
  const results = await Promise.all([post(b), post(b)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const data = await results.find((r) => r.ok).json();
  const req = new Request(
    "https://test/api/invoices?" + new URLSearchParams(data.file),
  );
  const response = await file(req);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition"), /xlsx/);
  assert.deepEqual(
    [...new Uint8Array(await response.arrayBuffer()).slice(0, 4)],
    [80, 75, 3, 4],
  );
  globalThis.testUser = "a";
  assert.equal((await file(req)).status, 403);
  globalThis.testUser = "u";
  const rows = (await get())[list];
  assert.equal(rows.length, 2);
  assert.equal(rows[0].total, 0);
  assert.equal(rows[1].total, 12345);
}
const item = {
  action: "artist_item_add",
  artist_id: "a",
  price: "9.55",
  title: "extra",
  requestId: crypto.randomUUID(),
};
assert.equal((await post(item)).status, 200);
assert.equal((await post(item)).status, 409);
assert.equal((await get()).artistInvoices[0].total, 955);
db.close();
console.log(
  "PASS: delivery, approval, downloads, admin-only, concurrent closes and manual retry",
);
