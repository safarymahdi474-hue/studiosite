// Node 22.13+ with --experimental-strip-types. Uses no application database.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { closePeriods, download } from "../lib/billing.ts";
import { uniqueRows } from "../lib/unique.ts";
const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
for (const f of readdirSync("drizzle")
  .filter((n) => n.endsWith(".sql"))
  .sort())
  db.exec(readFileSync("drizzle/" + f, "utf8"));
const run = (s, ...v) => db.prepare(s).run(...v);
const all = (s, ...v) => db.prepare(s).all(...v);
db.exec(
  "INSERT INTO users(id,name,email,roles,status) VALUES ('u','مدیر','admin','admin','active'),('a','هنرمند','a','artist','active'),('b','دوم','b','artist','active'); INSERT INTO employers(id,name,phone) VALUES('e','مشتری & شرکت','01234')",
);
function post(id, amount, artist = "a") {
  run(
    "INSERT INTO projects(id,title,artist_id,employer_id,creator_id,amount,status) VALUES(?,?,?,'e','u',?,'review')",
    id,
    "=test <" + id + ">",
    artist,
    amount,
  );
  const sql =
    "UPDATE projects SET status='done' WHERE id=? AND status='review'";
  assert.equal(run(sql, id).changes, 1);
  assert.equal(run(sql, id).changes, 0);
}
function current(kind) {
  const prefix = kind === "artist" ? "artist_" : "";
  return all(
    "SELECT i.id,count(x.id) count,coalesce(sum(x.amount),0) total FROM " +
      prefix +
      "invoices i LEFT JOIN " +
      prefix +
      "invoice_items x ON i.id=x.invoice_id WHERE i.status='open' GROUP BY i.id ORDER BY total DESC",
  );
}
post("p1", 50000000);
for (const k of ["customer", "artist"]) {
  const p = current(k)[0];
  assert.equal(p.total, 50000000);
  assert.equal(p.count, 1);
  assert.throws(() => download(db, k, p.id));
  assert.throws(() => closePeriods(db, k, [{ ...p, total: 0 }], "u"));
  assert.throws(() => closePeriods(db, k, [p], "no-user"));
  assert.equal(current(k)[0].id, p.id);
  closePeriods(db, k, [p], "u");
  assert.throws(() => closePeriods(db, k, [p], "u"));
  assert.equal(current(k)[0].total, 0);
  assert.equal(current(k)[0].count, 0);
  assert.throws(() => closePeriods(db, k, current(k), "u"));
  const bytes = download(db, k, p.id);
  assert.equal(bytes[0], 80);
  assert.equal(bytes[1], 75);
  if (process.env.TEST_EXPORT) writeFileSync("../" + k + ".xlsx", bytes);
  run("UPDATE projects SET title='changed' WHERE id='p1'");
  assert.deepEqual(bytes, download(db, k, p.id));
}
post("p2", 10000000);
for (const k of ["artist", "customer"])
  assert.equal(current(k)[0].total, 10000000);
assert.throws(() =>
  run("DELETE FROM artist_invoice_items WHERE project_id='p2'"),
);
assert.throws(() =>
  run(
    "INSERT INTO artist_invoice_items(id,invoice_id,project_id,title,amount) VALUES('dup',?,'p1','x',1)",
    current("artist")[0].id,
  ),
);
post("p3", 155, "b");
const group = current("artist");
assert.throws(() =>
  closePeriods(db, "artist", [group[0], group[0]], "u", true),
);
assert.deepEqual(current("artist"), group);
const out = closePeriods(db, "artist", group, "u", true);
const file = download(db, "group", out.id);
if (process.env.TEST_EXPORT) writeFileSync("../group.xlsx", file);
assert.equal(
  all("SELECT total FROM invoice_exports WHERE kind='group'")[0].total,
  10000155,
);
assert.ok(current("artist").every((i) => !i.total && !i.count));
assert.equal(current("customer")[0].total, 10000155);
assert.equal(all("SELECT * FROM invoice_exports").length, 5);
assert.deepEqual(uniqueRows([{ id: "a" }, { id: "a" }, { id: "b" }]), [
  { id: "a" },
  { id: "b" },
]);
assert.deepEqual(all("pragma foreign_key_check"), []);
db.close();
console.log(
  "PASS: posting, isolation, archive bytes, group, duplicates, rollback, row identity",
);
