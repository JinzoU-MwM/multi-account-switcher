export interface ChromeCsvRow {
  name: string;
  url: string;
  username: string;
  password: string;
  note: string;
}

/** Minimal RFC-4180-ish CSV parser: quotes, escaped quotes, embedded commas/newlines. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += c; i++;
  }
  row.push(field);
  rows.push(row);
  // drop a trailing empty row from a trailing newline
  const last = rows[rows.length - 1];
  if (last && last.length === 1 && last[0] === '') rows.pop();
  return rows;
}

function at(row: string[], i: number): string {
  return i >= 0 && i < row.length ? row[i]! : '';
}

/** Parse a Chrome password-export CSV into typed rows, mapping columns by header. */
export function parseChromeCsv(text: string): ChromeCsvRow[] {
  const records = parseCsv(text);
  if (records.length === 0) return [];
  const header = records[0]!.map((h) => h.trim().toLowerCase());
  const idx = {
    name: header.indexOf('name'),
    url: header.indexOf('url'),
    username: header.indexOf('username'),
    password: header.indexOf('password'),
    note: header.indexOf('note'),
  };
  const out: ChromeCsvRow[] = [];
  for (let i = 1; i < records.length; i++) {
    const r = records[i]!;
    if (r.length === 1 && r[0]!.trim() === '') continue;
    out.push({
      name: at(r, idx.name),
      url: at(r, idx.url),
      username: at(r, idx.username),
      password: at(r, idx.password),
      note: at(r, idx.note),
    });
  }
  return out;
}
