/**
 * The lines of an Environment variables box as variables: NAME=value per line, blank lines and # comments left out, `export `
 * in front and one pair of quotes round a value tolerated (a line copied from a shell). Throws the words for a line that is none.
 */
export function parseEnvLines(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim().replace(/^export\s+/, '');
    if (!line || line.startsWith('#')) return;
    const eq = line.indexOf('=');
    if (eq < 1) throw new Error(`Line ${i + 1} is not NAME=value`);
    const name = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (value.length > 1 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0])) value = value.slice(1, -1);
    out[name] = value;
  });
  return out;
}
