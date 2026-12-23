import type { DatabaseSync } from "node:sqlite";
import { crc32, deflateRawSync } from "node:zlib";
import { randomUUID } from "node:crypto";

function zip(parts: Record<string, string>) {
  const local: Buffer[] = [],
    central: Buffer[] = [];
  let offset = 0;
  for (const [path, xml] of Object.entries(parts)) {
    const name = Buffer.from(path),
      raw = Buffer.from(xml),
      data = deflateRawSync(raw);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(8, 8);
    header.writeUInt16LE(33, 12);
    header.writeUInt32LE(crc32(raw), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20, 4);
    header.copy(entry, 6, 4);
    entry.writeUInt32LE(offset, 42);
    local.push(header, name, data);
    central.push(entry, name);
    offset += header.length + name.length + data.length;
  }
  const index = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, index, end]);
}

type Row = (string | number)[];
function xlsx(rows: Row[]) {
  if (rows.length > 1048576) throw Error("too-many-rows");
  const xml = (s: string) =>
    s
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const sheet = rows
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map((v, j) => {
            const ref = String.fromCharCode(65 + j) + (i + 1);
            return typeof v === "number"
              ? '<c r="' +
                  ref +
                  '" s="1"><v>' +
                  (v / 100).toFixed(2) +
                  "</v></c>"
              : '<c r="' +
                  ref +
                  '" t="inlineStr"><is><t xml:space="preserve">' +
                  xml(v) +
                  "</t></is></c>";
          })
          .join("") +
        "</row>",
    )
    .join("");
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const rels =
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  return zip({
    "[Content_Types].xml":
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      mime +
      'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' +
      mime +
      'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' +
      mime +
      'styles+xml"/></Types>',
    "_rels/.rels":
      rels +
      '<Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="VUNO" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      rels +
      '<Relationship Id="rId1" Type="' +
      rel +
      '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' +
      rel +
      '/styles" Target="styles.xml"/></Relationships>',
    "xl/styles.xml":
      '<styleSheet xmlns="' +
      ns +
      '"><fonts count="1"><font><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    "xl/worksheets/sheet1.xml":
      '<worksheet xmlns="' +
      ns +
      '"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><cols><col min="1" max="2" width="30" customWidth="1"/><col min="3" max="4" width="46" customWidth="1"/><col min="5" max="5" width="24" customWidth="1"/></cols><sheetData>' +
      sheet +
      "</sheetData></worksheet>",
  });
}

type Kind = "customer" | "artist";
function read(db: DatabaseSync, kind: Kind, id: string) {
  const artist = kind === "artist";
  const info: any = db
    .prepare(
      artist
        ? "SELECT i.*,coalesce(i.archived_name,u.name) name,u.email contact FROM artist_invoices i JOIN users u ON u.id=i.artist_id WHERE i.id=?"
        : "SELECT i.*,coalesce(i.archived_name,e.name) name,e.phone contact FROM invoices i JOIN employers e ON e.id=i.employer_id WHERE i.id=?",
    )
    .get(id);
  if (!info) throw Error("invalid");
  const lines = db
    .prepare(
      artist
        ? "SELECT title,project_id,amount,created FROM artist_invoice_items WHERE invoice_id=? ORDER BY created,id"
        : "SELECT coalesce(x.service,p.title) title,x.project_id,x.amount,x.recorded created FROM invoice_items x JOIN projects p ON p.id=x.project_id WHERE x.invoice_id=? ORDER BY x.recorded,x.id",
    )
    .all(id);
  const total = lines.reduce((v, x) => v + Number(x.amount), 0);
  if (!Number.isSafeInteger(total)) throw Error("invalid");
  const rows: Row[] = [
    [
      artist ? "آرتیست" : "مشتری",
      info.name,
      artist ? "ایمیل" : "تلفن",
      info.contact,
    ],
    ["شماره فاکتور", id, "شروع دوره (UTC)", info.created],
    ["پایان دوره (UTC)", info.closed || ""],
    ["نام", "تاریخ ثبت (UTC)", "شناسه پروژه", "شرح خدمات", "مبلغ (USD)"],
    ...lines.map((x: any) => [
      info.name,
      x.created || "",
      x.project_id || "",
      x.title,
      x.amount,
    ]),
    ["جمع دوره", info.name, "", "", total],
  ];
  return { info, rows, total, count: lines.length };
}

function save(
  db: DatabaseSync,
  kind: string,
  id: string,
  rows: Row[],
  total: number,
) {
  const bytes = xlsx(rows);
  db.prepare(
    "INSERT INTO invoice_exports(kind,id,total,content) VALUES(?,?,?,?)",
  ).run(kind, id, total, bytes);
  return bytes;
}

export function closePeriods(
  db: DatabaseSync,
  kind: Kind,
  periods: { id: string; total: number; count: number }[],
  actor: string,
  group = false,
) {
  if (
    !Array.isArray(periods) ||
    !periods.length ||
    (group && kind !== "artist") ||
    (!group && periods.length !== 1)
  )
    throw Error("invalid");
  const batch = group ? randomUUID() : null;
  const artist = kind === "artist",
    table = artist ? "artist_invoices" : "invoices",
    owner = artist ? "artist_id" : "employer_id";
  db.exec("BEGIN IMMEDIATE");
  try {
    const rows: Row[] = [["VUNO", "گزارش آرتیست‌ها", batch || ""]];
    let sum = 0;
    for (const expected of periods) {
      const { id } = expected;
      const p = read(db, kind, id);
      if (
        p.info.status !== "open" ||
        !p.count ||
        expected.count !== p.count ||
        expected.total !== p.total
      )
        throw Error("stale-period");
      db.prepare(
        "UPDATE " +
          table +
          " SET status='closed',closed=CURRENT_TIMESTAMP,archived_name=?" +
          (batch ? ",batch_id=?" : "") +
          " WHERE id=? AND status='open'",
      ).run(p.info.name, ...(batch ? [batch] : []), id);
      const closed = read(db, kind, id);
      save(db, kind, id, closed.rows, p.total);
      if (batch) for (const row of closed.rows) rows.push(row);
      sum += p.total;
      db.prepare("INSERT INTO " + table + "(id," + owner + ") VALUES(?,?)").run(
        randomUUID(),
        p.info[owner],
      );
      db.prepare(
        "INSERT INTO audit(id,user_id,action,target,detail) VALUES(?,?,?,?,?)",
      ).run(
        randomUUID(),
        actor,
        artist ? "artist_invoice_close" : "close",
        id,
        batch || "",
      );
    }
    if (!Number.isSafeInteger(sum)) throw Error("invalid");
    if (batch)
      save(db, "group", batch, [...rows, ["جمع کل", "", "", "", sum]], sum);
    db.exec("COMMIT");
    return { kind: batch ? "group" : kind, id: batch || periods[0].id };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function download(db: DatabaseSync, kind: string, id: string) {
  const stored = db
    .prepare("SELECT content FROM invoice_exports WHERE kind=? AND id=?")
    .get(kind, id);
  if (stored) return stored.content as Uint8Array;
  if (kind !== "customer" && kind !== "artist") throw Error("invalid");
  const old = read(db, kind, id);
  if (old.info.status !== "closed") throw Error("invalid");
  return xlsx(old.rows);
}
