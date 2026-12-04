// Check for breaches (Passwords on the Browser page), on a press: Have I Been Pwned's Pwned Passwords range API
// (https://haveibeenpwned.com/API/v3#PwnedPasswords). For each password the server takes its SHA-1 and sends only the first
// five hex characters; the answer lists the suffixes of every breached password with that prefix (about 800), and the rest
// of the hash is compared here. With Add-Padding the answer is padded to between 800 and 1,000 lines with suffixes whose
// count is 0, so its size says nothing either: those are not breaches. It needs no key; one request per prefix.
import crypto from 'node:crypto';

export const PWNED_RANGE = 'https://api.pwnedpasswords.com/range/';

/** How many times each password was seen in breaches (0: never). */
export async function breachCounts(items: { id: string; password: string }[], o: { base?: string; fetch?: typeof fetch; timeoutMs?: number } = {}): Promise<{ id: string; count: number }[]> {
  const base = o.base ?? PWNED_RANGE;
  const get = o.fetch ?? fetch;
  const hashes = items.map((i) => ({ id: i.id, sha: crypto.createHash('sha1').update(i.password, 'utf8').digest('hex').toUpperCase() }));
  const answers = new Map<string, Map<string, number>>();
  for (const prefix of new Set(hashes.map((h) => h.sha.slice(0, 5)))) {
    const r = await get(`${base}${prefix}`, { headers: { 'Add-Padding': 'true', 'User-Agent': 'Hydor' }, signal: AbortSignal.timeout(o.timeoutMs ?? 15_000) });
    if (!r.ok) throw new Error(`The breach check did not answer (${r.status})`);
    const m = new Map<string, number>();
    for (const line of (await r.text()).split(/\r?\n/)) {
      const [suffix, n] = line.trim().split(':');
      const count = Number(n);
      if (suffix && Number.isFinite(count) && count > 0) m.set(suffix.toUpperCase(), count);
    }
    answers.set(prefix, m);
  }
  return hashes.map((h) => ({ id: h.id, count: answers.get(h.sha.slice(0, 5))?.get(h.sha.slice(5)) ?? 0 }));
}
