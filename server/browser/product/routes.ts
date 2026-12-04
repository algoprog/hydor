// The honest shopping check's routes, under /api/browser/browsing/products/, which agents are refused: what you check is
// your own browsing. A product is read from one of your tabs (never a private one: 409), so starting needs the desktop
// app; a kept result, and checking it again, work from anywhere.
import type { FastifyRequest } from 'fastify';
import { BROWSING_KEY } from '../../../shared/browser.ts';
import { mainOffer, productKey, type Product } from '../../../shared/product.ts';
import type { CheckAnswer, CheckedProduct, CheckSends, ShopCheck } from '../../../shared/shop-check.ts';
import { HttpError } from '../../auth.ts';
import type { Deps } from '../../features/types.ts';
import { productOfTab, TAB_SCRIPT } from '../../web/product-data.ts';
import { requireDesktop } from '../browsing.ts';
import { browserOf } from '../session.ts';
import { hostOfWatch } from '../watch/store.ts';
import { checkEnv, personOf, sendsOf } from './env.ts';
import { idKey, siteOf } from './match.ts';
import type { CheckEnv, CheckInput } from './check.ts';
import { ShopChecks } from './jobs.ts';
import { burstOf, REVIEWS_COUNTED, REVIEWS_SCRIPT, shownReviews, spreadOf } from './signals.ts';

const B = (req: FastifyRequest) => (req.body ?? {}) as Record<string, unknown>;
const Q = (req: FastifyRequest) => (req.query ?? {}) as Record<string, string | undefined>;

export interface CheckTab {
  url: string;
  closed?: boolean;
  /** A private tab: nothing of it is read or sent. */
  incognito?: boolean;
  evaluate<T>(expression: string): Promise<T>;
}

export interface CheckRouteEnv {
  check: CheckEnv;
  tab(id: string): CheckTab | undefined;
  person(): Pick<CheckInput, 'country' | 'language'>;
  sends(): CheckSends;
  now?: () => number;
}

const appEnv = (d: Deps): CheckRouteEnv => ({
  check: checkEnv(d.db),
  tab: (id) => browserOf(BROWSING_KEY)?.tabs.find((t) => t.targetId === id),
  person: () => personOf(d.db),
  sends: () => sendsOf(d.db),
});

/**
 * The maker's own shop whose data names a line, or nothing, as the brand ("K HE Series" for a keyboard at keychron.com):
 * the name's first word, which is the shop's, is the brand.
 */
function brandOf(p: Product, url: string): string | undefined {
  const first = p.name.trim().split(/\s+/)[0] ?? '';
  const own = idKey(siteOf(url).split('.')[0]);
  return first.length >= 4 && idKey(first) === own && !(p.brand && idKey(p.name).includes(idKey(p.brand))) ? first : p.brand;
}

/** The product as a check knows it, from what its page publishes. */
export function checkedProduct(p: Product, url: string): CheckedProduct {
  const offer = mainOffer(p, url);
  const brand = brandOf(p, url);
  return {
    key: productKey(p, url) ?? url,
    name: p.name.slice(0, 300),
    ...(brand ? { brand } : {}),
    ...(p.gtin ? { gtin: p.gtin } : {}),
    ...(p.mpn ? { mpn: p.mpn } : {}),
    url,
    host: hostOfWatch(url),
    ...(offer?.price !== undefined ? { price: offer.price } : {}),
    ...(offer?.currency ? { currency: offer.currency } : {}),
    ...(p.rating ? { rating: p.rating } : {}),
  };
}

export function shopCheckRoutes(d: Deps, env: CheckRouteEnv = appEnv(d)): ShopChecks {
  const { app } = d;
  const checks = new ShopChecks({
    db: d.db,
    env: env.check,
    now: env.now,
    changed: (check: ShopCheck) => {
      d.broadcast({ t: 'feature', id: 'shopcheck', data: { key: check.key, check } });
      // Finished: the price chip may now have something to say.
      if (!check.running) d.broadcast({ t: 'feature', id: 'watch', data: { changed: check.key } });
    },
  });

  /** One of your tabs with a web page in it. Never a private one. */
  const tabOf = (id: unknown): CheckTab => {
    requireDesktop();
    if (typeof id !== 'string' || !id) throw new HttpError(400, 'Send target (a tab’s id)');
    const t = env.tab(id);
    if (!t || t.closed) throw new HttpError(404, 'No such tab');
    if (t.incognito) throw new HttpError(409, 'Nothing is read or sent from a private tab');
    if (!/^https?:\/\//i.test(t.url)) throw new HttpError(409, 'Only a web page can be checked');
    return t;
  };

  const productIn = async (t: CheckTab, reviews?: number): Promise<{ product: Product | null; url: string }> => {
    const url = t.url;
    try {
      return { product: productOfTab(await t.evaluate(TAB_SCRIPT), url, { reviews }), url };
    } catch (e) {
      throw new HttpError(502, `The page could not be read: ${(e as Error).message}`);
    }
  };

  const answer = (check: ShopCheck | null): CheckAnswer => ({ check, sends: env.sends() });

  /** Whether a tab's page is a product's, for the right-click menu. */
  app.get('/api/browser/browsing/products/page', async (req) => {
    const { product, url } = await productIn(tabOf(Q(req).target));
    return { product: product ? { key: productKey(product, url) ?? url, name: product.name.slice(0, 300) } : null };
  });

  /** The check of a tab's page, of a product or of an address, as it stands; and what a press would send where. */
  app.get('/api/browser/browsing/products/check', async (req) => {
    const { target, key, url } = Q(req);
    if (target) return answer(checks.atPage(tabOf(target).url));
    if (key) return answer(checks.get(key));
    if (url) return answer(checks.atPage(url));
    throw new HttpError(400, 'Send target (a tab’s id), key (a product’s) or url (its page’s address)');
  });

  /** Checks the product on a tab's page, or checks a product again by its key. */
  app.post('/api/browser/browsing/products/check', async (req) => {
    const b = B(req);
    const again = b.again === true;
    const key = typeof b.key === 'string' && b.key ? b.key : undefined;
    if (b.target !== undefined) {
      const t = tabOf(b.target);
      const { product, url } = await productIn(t, REVIEWS_COUNTED);
      const found = product && checkedProduct(product, url);
      // Checking a product again: the tab counts only while it still shows that product.
      if (found && (!key || found.key === key)) {
        const shown = await t.evaluate(REVIEWS_SCRIPT).then(shownReviews, () => undefined);
        // The page may have moved on while it was read.
        if (t.url !== url || t.incognito) throw new HttpError(409, 'The page changed while it was read: press again');
        const local = { spread: spreadOf(product!.reviews), burst: burstOf(product!.reviews), ...(shown ? { incentive: shown } : {}) };
        return answer(checks.start({ product: found, local, ...env.person() }, again));
      }
      if (!key) throw new HttpError(409, 'This page publishes no product data, so there is nothing to check');
    }
    if (!key) throw new HttpError(400, 'Send target (a tab’s id) or key (a product checked before)');
    const had = checks.get(key);
    if (!had) throw new HttpError(404, 'That product has no check any more: open its page and press Check this product');
    const { spread, burst, incentive } = had.signals;
    return answer(checks.start({ product: had.product, local: { spread, burst, ...(incentive ? { incentive } : {}) }, ...env.person() }, again));
  });

  return checks;
}
