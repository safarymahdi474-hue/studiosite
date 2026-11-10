// Node replacement for the Cloudflare D1 (`env.DB`) and R2 (`env.BUCKET`) bindings.
// DB:     SQLite file via the built-in node:sqlite module (Node >= 22.13).
// BUCKET: plain files on disk.
// Both live under DATA_DIR. On Railway, mount a Volume there (e.g. /data).
import fs from "node:fs";
import path from "node:path";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
type Db = InstanceType<typeof DatabaseSync>;

export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || "./data");

// Auth tables that are not part of the original drizzle schema.
const AUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS credentials (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id),
  password_hash TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(lower(email));
`;

class Stmt {
  db: Db;
  sql: string;
  params: any[];
  constructor(db: Db, sql: string, params: any[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params.map((p) => (p === undefined ? null : p));
  }
  bind(...params: any[]) {
    return new Stmt(this.db, this.sql, params);
  }
  runSync() {
    this.db.prepare(this.sql).run(...this.params);
    return { success: true };
  }
  async first(): Promise<any> {
    const row = this.db.prepare(this.sql).get(...this.params);
    return row ? { ...row } : null;
  }
  async all(): Promise<{ results: any[] }> {
    return { results: this.db.prepare(this.sql).all(...this.params).map((r) => ({ ...r })) };
  }
  async run() {
    return this.runSync();
  }
}

class D1Like {
  db: Db;
  constructor(db: Db) {
    this.db = db;
  }
  prepare(sql: string) {
    return new Stmt(this.db, sql);
  }
  // Atomic like D1.batch: everything commits or everything rolls back.
  // No await inside, so no other request can interleave.
  async batch(stmts: Stmt[]) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const out = stmts.map((s) => s.runSync());
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
}

function migrate(db: Db) {
  db.exec("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY NOT NULL)");
  const dir = path.join(process.cwd(), "drizzle");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (db.prepare("SELECT 1 FROM _migrations WHERE name=?").get(f)) continue;
    const parts = fs.readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint");
    db.exec("BEGIN");
    try {
      for (const p of parts) if (p.trim()) db.exec(p);
      db.prepare("INSERT INTO _migrations(name) VALUES(?)").run(f);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  db.exec(AUTH_SCHEMA);
}

const g = globalThis as unknown as { __atelierDb?: D1Like };

function getDb(): D1Like {
  if (!g.__atelierDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const db = new DatabaseSync(path.join(DATA_DIR, "atelier.db"));
    db.exec("PRAGMA journal_mode=WAL");
    db.exec("PRAGMA busy_timeout=5000");
    db.exec("PRAGMA foreign_keys=ON");
    migrate(db);
    g.__atelierDb = new D1Like(db);
  }
  return g.__atelierDb;
}

function keyPath(key: string) {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(key)) throw new Error("bad key");
  const dir = path.join(DATA_DIR, "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, key);
}

const bucket = {
  async put(key: string, bytes: Uint8Array, _opts?: unknown) {
    const target = keyPath(key);
    fs.writeFileSync(target + ".tmp", bytes);
    fs.renameSync(target + ".tmp", target);
  },
  async get(key: string): Promise<{ body: BodyInit } | null> {
    try {
      return { body: fs.readFileSync(keyPath(key)) as unknown as BodyInit };
    } catch {
      return null;
    }
  },
  async delete(key: string) {
    fs.rmSync(keyPath(key), { force: true });
  },
};

/** Consistent copy of the live database (used by backups). */
export function snapshotDb(target: string) {
  getDb().db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
}

/** Closes the live connection; the next request reopens it (and applies pending migrations). */
export function closeDb() {
  if (g.__atelierDb) {
    g.__atelierDb.db.close();
    g.__atelierDb = undefined;
  }
}

/** Opens the database now (runs migrations). Throws if it is unusable. */
export function openDbNow() {
  getDb().db.prepare("SELECT 1").get();
}

export const knownMigrations = () =>
  fs.readdirSync(path.join(process.cwd(), "drizzle")).filter((f) => f.endsWith(".sql")).sort();

// Lazy getters: nothing touches the disk until the first request (keeps `next build` clean).
export const env = {
  get DB() {
    return getDb();
  },
  get BUCKET() {
    return bucket;
  },
};
