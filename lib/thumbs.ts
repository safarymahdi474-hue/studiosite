// Small WebP copies of idea images (the originals can be several MB each).
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, env } from "./server-env";

const WIDTHS = [320, 640, 960];
const KEY = /^[A-Za-z0-9-]{1,64}$/;
export const pickWidth = (w: number) => WIDTHS.find((x) => x >= w) || WIDTHS[WIDTHS.length - 1];

const dir = () => {
  const d = path.join(/*turbopackIgnore: true*/ DATA_DIR, "thumbs");
  fs.mkdirSync(d, { recursive: true });
  return d;
};

/** Returns a WebP no wider than the requested size, cached on disk. null = fall back to the original. */
export async function thumbnail(id: string, width: number): Promise<Buffer | null> {
  if (!KEY.test(id)) return null;
  const w = pickWidth(width);
  const file = path.join(dir(), `${id}-${w}.webp`);
  try {
    return fs.readFileSync(file);
  } catch {}
  const src = await env.BUCKET.get(id);
  if (!src) return null;
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(src.body as Buffer, { failOn: "none" }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    fs.writeFileSync(file + ".tmp", out);
    fs.renameSync(file + ".tmp", file);
    return out;
  } catch {
    return null;
  }
}

export function removeThumbs(id: string) {
  if (!KEY.test(id)) return;
  try {
    for (const f of fs.readdirSync(dir())) if (f.startsWith(id + "-")) fs.rmSync(path.join(dir(), f), { force: true });
  } catch {}
}
