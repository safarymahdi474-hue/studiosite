// Full-site backup (database + every uploaded file, including ad ideas) as one .tar.gz,
// and restore from such a file. Pure Node: no extra dependencies.
import fs from "node:fs";
import path from "node:path";
import { createGzip, createGunzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { DATA_DIR, snapshotDb, closeDb, openDbNow, knownMigrations } from "./server-env";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

const BLOCK = 512;
const KEY = /^[A-Za-z0-9-]{1,64}$/;
const ALLOWED = /^(manifest\.json|atelier\.db|uploads\/[A-Za-z0-9-]{1,64})$/;
type Job = { id: string; state: "running" | "done" | "error"; error?: string; counts?: Record<string, number>; safety?: boolean };
const g = globalThis as unknown as { __backupBusy?: boolean; __restoreJob?: Job };

export const isBusy = () => !!g.__backupBusy;

export async function withBusy<T>(fn: () => Promise<T>): Promise<T> {
  if (g.__backupBusy) throw new Error("busy");
  g.__backupBusy = true;
  try {
    return await fn();
  } finally {
    g.__backupBusy = false;
  }
}

const uploadsPath = () => path.join(DATA_DIR, "uploads");
const livePath = () => path.join(DATA_DIR, "atelier.db");
const tmpRoot = () => {
  const d = path.join(DATA_DIR, "tmp");
  fs.mkdirSync(d, { recursive: true });
  return d;
};

// ---------- tar ----------
function tarHeader(name: string, size: number) {
  const h = Buffer.alloc(BLOCK);
  h.write(name, 0, 100, "utf8");
  h.write("0000644\0", 100);
  h.write("0000000\0", 108);
  h.write("0000000\0", 116);
  h.write(size.toString(8).padStart(11, "0") + "\0", 124);
  h.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0", 136);
  h.write("        ", 148);
  h.write("0", 156);
  h.write("ustar\0", 257);
  h.write("00", 263);
  let sum = 0;
  for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
  return h;
}
const pad = (size: number) => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

function* memEntry(name: string, data: Buffer) {
  yield tarHeader(name, data.length);
  yield data;
  yield pad(data.length);
}

async function* streamEntry(name: string, file: string) {
  const size = fs.statSync(file).size;
  yield tarHeader(name, size);
  for await (const chunk of fs.createReadStream(file)) yield chunk as Buffer;
  yield pad(size);
}

// ---------- counts ----------
function countsOf(dbFile: string) {
  const out: Record<string, number> = {};
  const db = new DatabaseSync(dbFile);
  try {
    const n = (sql: string) => {
      try {
        return Number((db.prepare(sql).get() as any).n);
      } catch {
        return 0;
      }
    };
    out.users = n("SELECT COUNT(*) n FROM users");
    out.projects = n("SELECT COUNT(*) n FROM projects");
    out.employers = n("SELECT COUNT(*) n FROM employers");
    out.ideas = n("SELECT COUNT(*) n FROM ideas WHERE hidden=0");
  } finally {
    db.close();
  }
  return out;
}

function uploadFiles() {
  const dir = uploadsPath();
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => KEY.test(f)) : [];
}

/** Sizes shown on the backup page. */
export function backupInfo() {
  let db = 0;
  for (const ext of ["", "-wal"]) {
    try {
      db += fs.statSync(/*turbopackIgnore: true*/ livePath() + ext).size;
    } catch {}
  }
  let files = 0, bytes = 0;
  for (const f of uploadFiles()) {
    try {
      bytes += fs.statSync(path.join(uploadsPath(), f)).size;
      files++;
    } catch {}
  }
  return { dbBytes: db, files, uploadBytes: bytes };
}

// ---------- create ----------
export async function createBackupFile(dest: string) {
  const root = tmpRoot();
  for (const f of fs.readdirSync(root)) {
    try {
      const p = path.join(root, f);
      if (Date.now() - fs.statSync(p).mtimeMs > 3600_000) fs.rmSync(p, { recursive: true, force: true });
    } catch {}
  }
  const snap = dest + ".db";
  snapshotDb(snap);
  try {
    const files = uploadFiles();
    const manifest = {
      app: "vuno",
      format: 1,
      createdAt: new Date().toISOString(),
      migrations: knownMigrations(),
      counts: { ...countsOf(snap), files: files.length },
    };
    async function* all() {
      yield* memEntry("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2)));
      yield* streamEntry("atelier.db", snap);
      for (const f of files) {
        let data: Buffer;
        try {
          data = fs.readFileSync(path.join(uploadsPath(), f));
        } catch {
          continue; // removed while we were reading
        }
        yield* memEntry("uploads/" + f, data);
      }
      yield Buffer.alloc(BLOCK * 2);
    }
    await pipeline(Readable.from(all()), createGzip({ level: 6 }), fs.createWriteStream(dest));
    return manifest;
  } finally {
    fs.rmSync(snap, { force: true });
  }
}

// ---------- extract ----------
const write = (ws: fs.WriteStream, buf: Buffer) => new Promise<void>((res, rej) => ws.write(buf, (e) => (e ? rej(e) : res())));
const close = (ws: fs.WriteStream) => new Promise<void>((res, rej) => ws.end((e: any) => (e ? rej(e) : res())));

async function extractTar(input: AsyncIterable<Buffer>, dest: string, maxBytes: number) {
  fs.mkdirSync(path.join(dest, "uploads"), { recursive: true });
  let buf: Buffer = Buffer.alloc(0);
  let cur: { ws: fs.WriteStream; left: number; pad: number } | null = null;
  let skip = 0;
  let total = 0;
  let ended = false;
  const seen = new Set<string>();
  for await (const chunk of input) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("too-big");
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (;;) {
      if (ended) break;
      if (cur) {
        if (cur.left > 0) {
          const take = Math.min(cur.left, buf.length);
          if (!take) break;
          await write(cur.ws, buf.subarray(0, take));
          buf = buf.subarray(take);
          cur.left -= take;
          if (cur.left > 0) break;
        }
        const p = Math.min(cur.pad, buf.length);
        buf = buf.subarray(p);
        cur.pad -= p;
        if (cur.pad > 0) break;
        await close(cur.ws);
        cur = null;
        continue;
      }
      if (skip > 0) {
        const t = Math.min(skip, buf.length);
        buf = buf.subarray(t);
        skip -= t;
        if (skip > 0) break;
        continue;
      }
      if (buf.length < BLOCK) break;
      const h = buf.subarray(0, BLOCK);
      buf = buf.subarray(BLOCK);
      if (h.every((b) => b === 0)) {
        ended = true;
        break;
      }
      const name = h.toString("utf8", 0, 100).replace(/\0.*$/, "");
      const size = parseInt(h.toString("ascii", 124, 136).replace(/\0.*$/, "").trim() || "0", 8);
      const type = String.fromCharCode(h[156] || 48);
      if (!Number.isFinite(size) || size < 0) throw new Error("bad-archive");
      if (type === "5" && (name === "uploads/" || name === "uploads")) continue;
      if (type !== "0" || !ALLOWED.test(name) || seen.has(name)) throw new Error("bad-archive");
      seen.add(name);
      cur = { ws: fs.createWriteStream(path.join(dest, name)), left: size, pad: (BLOCK - (size % BLOCK)) % BLOCK };
      if (size === 0 && cur.pad === 0) {
        await close(cur.ws);
        cur = null;
      }
    }
  }
  if (cur) {
    cur.ws.destroy();
    throw new Error("bad-archive"); // cut-off file
  }
  if (!seen.has("manifest.json") || !seen.has("atelier.db")) throw new Error("bad-archive");
}

function validate(dir: string) {
  let manifest: any;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  } catch {
    throw new Error("bad-archive");
  }
  if (!["vuno", "atelier"].includes(manifest?.app)) throw new Error("bad-archive"); // backups made before the rename say "atelier"
  let db;
  try {
    db = new DatabaseSync(path.join(dir, "atelier.db"));
  } catch {
    throw new Error("bad-archive");
  }
  try {
    const ic = db.prepare("PRAGMA integrity_check").get() as any;
    if (Object.values(ic)[0] !== "ok") throw new Error("bad-archive");
    const tables = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[]).map((r) => r.name));
    for (const t of ["users", "projects", "credentials", "_migrations"]) if (!tables.has(t)) throw new Error("bad-archive");
    const known = new Set(knownMigrations());
    if ((db.prepare("SELECT name FROM _migrations").all() as any[]).some((r) => !known.has(r.name))) throw new Error("newer");
    const admin = db
      .prepare("SELECT 1 x FROM users u JOIN credentials c ON c.user_id=u.id WHERE u.status='active' AND (','||u.roles||',') LIKE '%,admin,%' LIMIT 1")
      .get();
    if (!admin) throw new Error("no-admin");
  } finally {
    db.close();
  }
  const files = fs.readdirSync(path.join(dir, "uploads")).length;
  return { ...(manifest.counts || {}), files };
}

// ---------- swap ----------
function swapIn(dir: string) {
  const stamp = Date.now();
  const live = livePath();
  const up = uploadsPath();
  const oldDb = live + ".old-" + stamp;
  const oldUp = up + ".old-" + stamp;
  closeDb();
  const hadDb = fs.existsSync(live);
  const hadUp = fs.existsSync(up);
  const undo = () => {
    try { closeDb(); } catch {}
    for (const ext of ["", "-wal", "-shm"]) fs.rmSync(live + ext, { force: true });
    fs.rmSync(up, { recursive: true, force: true });
    if (hadDb && fs.existsSync(oldDb)) fs.renameSync(oldDb, live);
    if (hadUp && fs.existsSync(oldUp)) fs.renameSync(oldUp, up);
  };
  try {
    if (hadDb) fs.renameSync(live, oldDb);
    for (const ext of ["-wal", "-shm"]) fs.rmSync(live + ext, { force: true });
    if (hadUp) fs.renameSync(up, oldUp);
    fs.renameSync(path.join(dir, "atelier.db"), live);
    fs.renameSync(path.join(dir, "uploads"), up);
    openDbNow(); // applies pending migrations; throws if unusable
  } catch (e) {
    undo();
    throw e;
  }
  fs.rmSync(oldDb, { force: true });
  fs.rmSync(oldUp, { recursive: true, force: true });
}

async function restoreCore(tar: AsyncIterable<Buffer>, maxBytes: number, afterExtract?: () => void) {
  return withBusy(async () => {
    const dir = path.join(tmpRoot(), "restore-" + crypto.randomUUID());
    try {
      try {
        await extractTar(tar, dir, maxBytes);
      } catch (e: any) {
        if (e?.message === "too-big") throw e;
        if (e?.code === "ENOSPC") throw new Error("no-space");
        throw new Error("bad-archive"); // not gzip, truncated, malformed
      }
      afterExtract?.(); // the uploaded archive is no longer needed: free its space
      const counts = validate(dir);

      // Safety copy of the current site, kept on the volume (newest two). Best effort: if there is
      // no room for it, the restore still goes ahead (the swap itself rolls back on any failure).
      let safety = true;
      const bdir = path.join(DATA_DIR, "backups");
      const copy = path.join(bdir, "pre-restore-" + new Date().toISOString().replace(/[:.]/g, "-") + ".tar.gz");
      try {
        fs.mkdirSync(bdir, { recursive: true });
        await createBackupFile(copy);
        const olds = fs.readdirSync(bdir).filter((f) => f.startsWith("pre-restore-")).sort();
        for (const f of olds.slice(0, -2)) fs.rmSync(path.join(bdir, f), { force: true });
      } catch {
        safety = false;
        try { fs.rmSync(copy, { force: true }); } catch {}
      }

      swapIn(dir);
      return { counts, safety };
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

/** Replaces the whole site (database + files) with the contents of a .tar.gz stream. */
export function restoreFromStream(input: Readable, maxBytes: number) {
  const gz = createGunzip();
  input.on("error", (e) => gz.destroy(e));
  input.pipe(gz);
  return restoreCore(gz, maxBytes);
}

/** Same, from a file on disk. Accepts .tar.gz and (if someone unzipped it) a plain .tar. */
export function restoreFromFile(file: string, maxBytes: number) {
  const fd = fs.openSync(file, "r");
  const head = Buffer.alloc(2);
  try {
    fs.readSync(fd, head, 0, 2, 0);
  } finally {
    fs.closeSync(fd);
  }
  const src = fs.createReadStream(file);
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const gz = createGunzip();
    src.on("error", (e) => gz.destroy(e));
    src.pipe(gz);
    return restoreCore(gz, maxBytes, () => fs.rmSync(file, { force: true }));
  }
  return restoreCore(src as AsyncIterable<Buffer>, maxBytes, () => fs.rmSync(file, { force: true }));
}

// ---------- chunked upload (keeps every request short; works behind proxies with 5-minute limits) ----------
const UPLOAD_ID = /^[A-Za-z0-9-]{8,64}$/;
export const validUploadId = (id: string) => UPLOAD_ID.test(id);
const partPath = (id: string) => path.join(tmpRoot(), "upload-" + id + ".part");

/** Appends one chunk. offset must equal the bytes already stored (a repeated chunk is accepted once). */
export function appendChunk(id: string, offset: number, data: Buffer, maxBytes: number): "ok" | "mismatch" | "too-big" {
  if (!validUploadId(id) || !Number.isInteger(offset) || offset < 0) return "mismatch";
  for (const f of fs.readdirSync(tmpRoot())) {
    try {
      const p = path.join(tmpRoot(), f);
      if (f.startsWith("upload-") && Date.now() - fs.statSync(p).mtimeMs > 6 * 3600_000) fs.rmSync(p, { force: true });
    } catch {}
  }
  const file = partPath(id);
  let size = 0;
  try {
    size = fs.statSync(file).size;
  } catch {}
  if (offset + data.length > maxBytes) {
    fs.rmSync(file, { force: true });
    return "too-big";
  }
  if (offset === 0) {
    fs.writeFileSync(file, data); // (re)start
    return "ok";
  }
  if (offset === size) {
    fs.appendFileSync(file, data);
    return "ok";
  }
  if (offset + data.length === size) return "ok"; // this chunk already arrived (lost response, retried)
  return "mismatch";
}

/** Starts the restore in the background and returns a job id to poll. */
export function startRestoreJob(uploadId: string, maxBytes: number) {
  if (!validUploadId(uploadId)) throw new Error("bad-archive");
  if (g.__backupBusy) throw new Error("busy");
  const file = partPath(uploadId);
  try {
    fs.statSync(file);
  } catch {
    throw new Error("bad-archive");
  }
  const job: Job = { id: crypto.randomUUID(), state: "running" };
  g.__restoreJob = job;
  void restoreFromFile(file, maxBytes)
    .then((r) => {
      job.state = "done";
      job.counts = r.counts;
      job.safety = r.safety;
    })
    .catch((e) => {
      job.state = "error";
      job.error = String(e?.message || e);
    })
    .finally(() => fs.rmSync(file, { force: true }));
  return job.id;
}

export function restoreJobStatus(id: string) {
  const j = g.__restoreJob;
  return j && j.id === id ? { state: j.state, error: j.error, counts: j.counts, safety: j.safety } : null;
}

export const BACKUP_ERRORS: Record<string, [number, string]> = {
  "bad-archive": [400, "فایل بکاپ معتبر نیست یا ناقص است."],
  newer: [400, "این بکاپ از نسخه‌ی جدیدتری از سایت است و روی این نسخه بازگردانی نمی‌شود."],
  "no-admin": [400, "بکاپ هیچ مدیر فعالی با رمز عبور ندارد؛ برای جلوگیری از قفل شدن سایت بازگردانی انجام نشد."],
  "too-big": [413, "حجم بکاپ از حد مجاز بیشتر است (متغیر BACKUP_MAX_MB)."],
  "no-space": [507, "فضای Volume برای بازگردانی کافی نبود؛ اطلاعات فعلی سایت دست‌نخورده ماند. حجم Volume را در Railway بیشتر کنید."],
  busy: [409, "عملیات دیگری در حال اجراست."],
  mismatch: [409, "ترتیب بخش‌های آپلود به‌هم خورد؛ دوباره امتحان کنید."],
  "401": [401, "ابتدا وارد شوید."],
  "403": [403, "فقط مدیر می‌تواند بکاپ را بازگردانی کند."],
};
export const backupError = (code: string): [number, string] => BACKUP_ERRORS[code] || [500, "بازگردانی ناموفق بود؛ اطلاعات فعلی سایت دست‌نخورده ماند."];
