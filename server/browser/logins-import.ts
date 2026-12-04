// Reading another program's passwords export (CSV) for Passwords → Import…: Chrome and Edge, Firefox, Safari, Bitwarden and
// 1Password, by their headers, matched without regard to case. Quotes, doubled quotes, commas and line breaks inside a
// field, a byte-order mark and Windows line ends are read as a spreadsheet would. One-time codes (Safari's OTPAuth,
// Bitwarden's login_totp, 1Password's one-time password) are not imported: they are counted, and the summary says so.
// Rows without an address, a username or a password, and rows that are not web sign-ins (Bitwarden's notes and cards,
// an Android app's address) are skipped and counted.
// The headers, from the programs and the sources the plan cites (docs/plans/browser-features/1-switch.md):
//   Chrome, Edge   name,url,username,password,note
//   Firefox        "url","username","password","httpRealm","formActionOrigin","guid","timeCreated","timeLastUsed","timePasswordChanged"
//   Safari         Title,URL,Username,Password,Notes,OTPAuth
//   Bitwarden      folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp
//   1Password      Title,Url (or Website),Username,Password,OTPAuth (or One-time password),Favorite,Archived,Tags,Notes

export interface CsvLogin {
  url: string;
  username: string;
  password: string;
  note?: string;
}

/** The rows of a CSV text (RFC 4180, as spreadsheets write it). */
export function parseCsv(text: string): string[][] {
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = 0;
  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    endField();
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };
  while (i < s.length) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === '') {
      quoted = true;
      i++;
    } else if (c === ',') {
      endField();
      i++;
    } else if (c === '\r' && s[i + 1] === '\n') {
      endRow();
      i += 2;
    } else if (c === '\n' || c === '\r') {
      endRow();
      i++;
    } else {
      field += c;
      i++;
    }
  }
  if (field !== '' || row.length) endRow();
  return rows;
}

const NAMES = {
  url: ['url', 'login_uri', 'website', 'web site', 'login url', 'uri'],
  username: ['username', 'login_username', 'user name', 'login'],
  password: ['password', 'login_password'],
  note: ['note', 'notes'],
  otp: ['otpauth', 'login_totp', 'one-time password', 'otp', 'totp'],
  type: ['type'],
} as const;

/** Which program a header row is from, for the summary. */
function formatOf(h: string[]): string {
  const has = (...k: string[]) => k.every((x) => h.includes(x));
  if (has('login_uri', 'login_password')) return 'bitwarden';
  if (has('httprealm', 'formactionorigin')) return 'firefox';
  if (has('title', 'url', 'otpauth') && h[0] === 'title' && h.length <= 6) return 'safari';
  if (has('title', 'password') && (h.includes('website') || h.includes('archived') || h.includes('one-time password'))) return '1password';
  if (has('name', 'url', 'username', 'password')) return 'chrome';
  return 'csv';
}

/** The sign-ins of an export, with what was skipped and how many rows had a one-time code. */
export function readLoginsCsv(text: string): { format: string; rows: CsvLogin[]; skipped: number; otp: number } {
  const all = parseCsv(String(text ?? ''));
  if (!all.length) return { format: 'csv', rows: [], skipped: 0, otp: 0 };
  const head = all[0].map((x) => x.trim().toLowerCase());
  const col = (names: readonly string[]) => {
    for (const n of names) {
      const i = head.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
  const at = { url: col(NAMES.url), username: col(NAMES.username), password: col(NAMES.password), note: col(NAMES.note), otp: col(NAMES.otp), type: col(NAMES.type) };
  if (at.url < 0 || at.password < 0) return { format: formatOf(head), rows: [], skipped: all.length - 1, otp: 0 };
  const rows: CsvLogin[] = [];
  let skipped = 0;
  let otp = 0;
  for (const r of all.slice(1)) {
    const get = (i: number) => (i >= 0 ? String(r[i] ?? '') : '');
    if (get(at.otp).trim()) otp++;
    // Bitwarden keeps notes, cards and identities in the same file: only its logins are sign-ins.
    if (at.type >= 0 && get(at.type).trim() && get(at.type).trim().toLowerCase() !== 'login') {
      skipped++;
      continue;
    }
    const url = get(at.url).trim();
    const username = get(at.username).trim();
    const password = get(at.password);
    // An Android app's sign-in (android://…), or an address that is not a web one.
    if (!url || !username || !password || /^android:/i.test(url) || (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url) && !/^https?:/i.test(url))) {
      skipped++;
      continue;
    }
    const note = get(at.note).trim();
    rows.push({ url, username, password, ...(note ? { note } : {}) });
  }
  return { format: formatOf(head), rows, skipped, otp };
}
