// The vault's key in the system's key store (server/connections/vault-key.ts has the rest): this side seals and unseals
// what the server sends over the app's private channel, with Electron's safeStorage, and nothing more. The server keeps
// the files and decides; the key never goes into an argument, the environment or a file in the clear.
//
// A real store only: the macOS Keychain, Windows' DPAPI, and on Linux a Secret Service keyring (GNOME's libsecret or
// KWallet). Linux's basic_text (a fixed password, where no keyring answers) is no store: the key stays in its file.
// A packed app uses the system's safeStorage. Developing (`npm start` in desktop/), nothing is sealed unless
// HYDOR_DESKTOP_VAULT_STORE says how, so a developer's own data folder is never sealed by a try: `real` (this computer's
// store), or `fake:<backend>:<file>` (a stand-in store whose secret is that file, for the checks: delete the file and it
// refuses, as a reset keychain would).
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');

const REAL_LINUX = new Set(['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6']);

/** A stand-in safeStorage: AES-GCM under a secret kept in `file` (made once), with the backend it says it is. */
function fakeSafeStorage(backend, file) {
  const secret = () => {
    try {
      const b = fs.readFileSync(file);
      if (b.length === 32) return b;
    } catch {}
    return null;
  };
  if (!secret()) fs.writeFileSync(file, crypto.randomBytes(32), { mode: 0o600 });
  const madeAt = fs.statSync(file).mtimeMs;
  return {
    getSelectedStorageBackend: () => backend,
    isEncryptionAvailable: () => true,
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (text) => {
      const k = secret();
      if (!k) throw new Error('the stand-in store has no secret');
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', k, iv);
      const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
      return Buffer.concat([Buffer.from('fk1'), iv, c.getAuthTag(), ct]);
    },
    decryptStringAsync: async (buf) => {
      const k = secret();
      if (!k) throw new Error('Error while decrypting the ciphertext provided to safeStorage.decryptString.');
      const b = Buffer.from(buf);
      if (b.subarray(0, 3).toString() !== 'fk1') throw new Error('Error while decrypting the ciphertext provided to safeStorage.decryptString.');
      const d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(3, 15));
      d.setAuthTag(b.subarray(15, 31));
      try {
        return { result: Buffer.concat([d.update(b.subarray(31)), d.final()]).toString('utf8'), shouldReEncrypt: false };
      } catch {
        throw new Error('Error while decrypting the ciphertext provided to safeStorage.decryptString.');
      }
    },
    madeAt,
  };
}

/**
 * The sealer the server asks: store() says which store this is and whether it is a real one; seal(text) gives base64;
 * unseal(blob) gives { text, again } (again: the store would seal it differently now). `platform` is process.platform;
 * `use` is 'system' (a packed app), 'off' (developing, not asked for), or a safeStorage of the checks' own.
 */
function createVaultKey({ safeStorage, platform = process.platform, use = 'system' }) {
  const ss = use === 'off' ? null : safeStorage;
  const available = async () => {
    if (!ss) return false;
    try {
      if (typeof ss.isAsyncEncryptionAvailable === 'function') return !!(await ss.isAsyncEncryptionAvailable());
      return !!ss.isEncryptionAvailable();
    } catch {
      return false;
    }
  };
  async function store() {
    if (!ss) return { store: 'none', real: false };
    if (platform === 'darwin') return { store: 'keychain', real: await available() };
    if (platform === 'win32') return { store: 'dpapi', real: await available() };
    let backend = 'unknown';
    try {
      backend = ss.getSelectedStorageBackend();
    } catch {}
    return { store: backend, real: REAL_LINUX.has(backend) && (await available()) };
  }
  async function seal(text) {
    const s = await store();
    if (!s.real) throw new Error(`there is no key store to seal with (${s.store})`);
    const buf = typeof ss.encryptStringAsync === 'function' ? await ss.encryptStringAsync(String(text)) : ss.encryptString(String(text));
    return Buffer.from(buf).toString('base64');
  }
  async function unseal(blob) {
    const s = await store();
    if (!s.real) throw new Error(`there is no key store to open it with now (${s.store})`);
    const buf = Buffer.from(String(blob), 'base64');
    if (typeof ss.decryptStringAsync === 'function') {
      const r = await ss.decryptStringAsync(buf);
      return { text: String(r.result), again: !!r.shouldReEncrypt };
    }
    return { text: ss.decryptString(buf), again: false };
  }
  return { store, seal, unseal };
}

/** The sealer of this app: the system's store when packed; developing, as HYDOR_DESKTOP_VAULT_STORE says (none unless it does). */
function vaultKeyFor({ safeStorage, packaged, env = process.env, platform = process.platform }) {
  if (packaged) return createVaultKey({ safeStorage, platform });
  const how = String(env.HYDOR_DESKTOP_VAULT_STORE || '');
  if (how === 'real') return createVaultKey({ safeStorage, platform });
  const m = /^fake:([a-z0-9_]+):(.+)$/.exec(how);
  if (m) return createVaultKey({ safeStorage: fakeSafeStorage(m[1], m[2]), platform: 'linux' });
  return createVaultKey({ safeStorage, platform, use: 'off' });
}

module.exports = { createVaultKey, vaultKeyFor, fakeSafeStorage, REAL_LINUX };
