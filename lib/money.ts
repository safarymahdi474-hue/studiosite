/** Money is stored as integer US cents everywhere (projects, employer invoices, artist invoices). */
import { toAsciiDigits } from "./format";

/** "250", "250.50", "۲۵۰٫۵۰", "$1,200" -> cents (integer), or null when it is not a valid positive amount. */
export function parseUsd(v: unknown): number | null {
  const raw = toAsciiDigits(String(v ?? "")).replace(/٫/g, ".").replace(/[,٬،\s$]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(raw)) return null;
  const cents = Math.round(Number(raw) * 100);
  return cents > 0 ? cents : null;
}

/** cents -> "$250.50" (no decimals when the amount is whole). */
export function formatUsd(cents: unknown): string {
  const v = Number(cents || 0) / 100;
  return "$" + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
