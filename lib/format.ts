/**
 * Dates from SQLite look like "2026-11-10 03:43:00" (UTC, no zone). Safari cannot parse that form and
 * browsers treat it as local time, so parse it by hand. Also handles date-only values and ms timestamps.
 */
export function parseDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? new Date(v) : null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]); // a calendar day, in the viewer's own time zone
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/);
  if (m) {
    if (m[7]) {
      const d = new Date(s.replace(" ", "T"));
      return Number.isNaN(+d) ? null : d;
    }
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))); // SQLite timestamps are UTC
  }
  const d = new Date(s);
  return Number.isNaN(+d) ? null : d;
}

/** Persian and Arabic-Indic digits to ASCII digits. */
export function toAsciiDigits(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}
