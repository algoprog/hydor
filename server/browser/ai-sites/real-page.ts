// For the tests: one page in a real Chromium, when one is installed, with the app's way of running its scripts (an isolated
// world named `naget`, as Tab.evaluate) and typing (Input.insertText).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Cdp } from '../cdp.ts';
import { findChromes, launchChrome } from '../chrome.ts';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface RealPage {
  /** Opens an HTML file; the address the app is told is `as`. */
  open(file: string, as: string): Promise<void>;
  url: string;
  incognito: boolean;
  evaluate<T>(expression: string): Promise<T>;
  insertText(text: string): Promise<'ok' | 'dialog'>;
  /** In the page's own world (what its scripts see). */
  main<T>(expression: string): Promise<T>;
}

/** Runs `fn` with a page, or says why it was skipped. */
export async function withRealPage(fn: (page: RealPage) => Promise<void>): Promise<boolean> {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  if (!chrome) return false;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-aisites-page-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir: path.join(work, 'profile'), headless: true });
  const cdp = await Cdp.connect(wsUrl);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (m: string, p: object = {}) => cdp.send(m, p, sessionId);
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
    let world: number | null = null;
    const run = async <T>(expression: string, contextId?: number): Promise<T> => {
      const r = await send('Runtime.evaluate', { expression, ...(contextId ? { contextId } : {}), returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result?.value as T;
    };
    const page: RealPage = {
      url: '',
      incognito: false,
      async open(file, as) {
        world = null;
        const at = `file://${file}`;
        await send('Page.navigate', { url: at });
        for (let i = 0; i < 100; i++) {
          await wait(50);
          if ((await run<string>('document.readyState').catch(() => '')) === 'complete' && (await run<string>('location.href').catch(() => '')) === at) break;
        }
        page.url = as;
      },
      async evaluate<T>(expression: string) {
        world ??= (await send('Page.createIsolatedWorld', { frameId: targetId, worldName: 'naget', grantUniveralAccess: false })).executionContextId as number;
        return run<T>(expression, world);
      },
      async insertText(text) {
        await send('Input.insertText', { text });
        return 'ok';
      },
      main: (expression) => run(expression),
    };
    await fn(page);
    return true;
  } finally {
    cdp.close();
    try {
      proc.kill('SIGKILL');
    } catch {}
    await wait(200);
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}
