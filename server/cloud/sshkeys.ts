// The SSH keys Hydor makes for a box that is reached over SSH (Hetzner): an access key that lets this server in and an
// identity (host key) the box is given as it is made, so the very first connection already knows whom it talks to. Both
// live in the box's own folder, are used for that box alone and are deleted with it. Never ~/.ssh.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { knownHostsFile } from '../webapps/remote/ssh.ts';

export const accessFile = (dir: string) => path.join(dir, 'id_ed25519');
export const identityFile = (dir: string) => path.join(dir, 'host_ed25519');

/** Makes an ed25519 key pair at `file` (and `file`.pub), private to this user. */
export function makeKeyPair(file: string, comment: string): Promise<void> {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.rmSync(file, { force: true });
  fs.rmSync(`${file}.pub`, { force: true });
  return new Promise((resolve, reject) => {
    execFile('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', comment, '-f', file], { env: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: os.tmpdir() }, timeout: 30_000 }, (e) => {
      if (e) return reject(new Error((e as NodeJS.ErrnoException).code === 'ENOENT' ? 'The program ssh-keygen is not on this computer: install the OpenSSH client.' : 'An SSH key for the box could not be made'));
      fs.chmodSync(file, 0o600);
      resolve();
    });
  });
}

/** The box's access key and identity, made once for it. */
export async function boxKeys(dir: string, box: string): Promise<{ access: string; identity: { publicKey: string; privateKey: string } }> {
  if (!fs.existsSync(accessFile(dir))) await makeKeyPair(accessFile(dir), `hydor-box-${box}`);
  if (!fs.existsSync(identityFile(dir))) await makeKeyPair(identityFile(dir), '');
  const read = (f: string) => fs.readFileSync(f, 'utf8').trim();
  return { access: read(`${accessFile(dir)}.pub`), identity: { publicKey: read(`${identityFile(dir)}.pub`), privateKey: read(identityFile(dir)) } };
}

/** Records the box's address with the identity it was given: the only key ssh accepts from it. */
export function pinHost(dir: string, address: string): void {
  const pub = fs.readFileSync(`${identityFile(dir)}.pub`, 'utf8').trim().split(/\s+/).slice(0, 2).join(' ');
  fs.writeFileSync(knownHostsFile(dir), `${address} ${pub}\n`, { mode: 0o600 });
  // Its private half has done its work: it went to the box in the text the box was made with.
  fs.rmSync(identityFile(dir), { force: true });
}
