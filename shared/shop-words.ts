// What the shopping check says of its review signals, fixed here and never written by a model: the numbers counted, and
// what they can and cannot mean, or that there is not enough to say. No score, no grade, and nothing or no one is called
// false or dishonest.
import { BURST, ENOUGH, STAR_GAP, type CheckSends, type CheckSignals, type ShopCheck, type StarsSignal } from './shop-check.ts';

export interface SignalWords {
  id: 'stars' | 'spread' | 'burst' | 'incentive';
  title: string;
  /** False: not enough to say, and `numbers` says why. */
  enough: boolean;
  numbers: string[];
  meaning?: string;
}

const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

function starsWords(s: StarsSignal): SignalWords {
  const out: SignalWords = { id: 'stars', title: 'Stars here and elsewhere', enough: false, numbers: [] };
  const here = s.shop;
  if (!here) return { ...out, numbers: ['Not enough to say: this page publishes no rating.'] };
  if (here.count === undefined) return { ...out, numbers: ['Not enough to say: this page does not say how many ratings its stars come from.'] };
  if (here.count < ENOUGH.ratings) return { ...out, numbers: [`Not enough to say: this page’s stars come from ${here.count} ratings, and ${ENOUGH.ratings} are needed.`] };
  const numbers = [`This page: ${one(here.value)} out of 5, from ${here.count} ratings.`];
  const compared = s.shops.length + s.reviewers.length;
  if (compared < ENOUGH.compared) return { ...out, numbers: [...numbers, `Not enough to say: places to compare with: ${compared} of the ${ENOUGH.compared} needed.`] };
  const means: number[] = [];
  if (s.shops.length) {
    const total = s.shops.reduce((n, x) => n + x.count, 0);
    const mean = s.shops.reduce((n, x) => n + x.value * x.count, 0) / total;
    means.push(mean);
    numbers.push(`Other shops: ${one(mean)} on average, from ${total} ratings at ${s.shops.length} of them.`);
  }
  if (s.reviewers.length) {
    const mean = s.reviewers.reduce((n, x) => n + x.value, 0) / s.reviewers.length;
    means.push(mean);
    numbers.push(`Reviewers’ pages: ${one(mean)} on average, from ${s.reviewers.length} of them.`);
  }
  const gap = here.value - means.reduce((a, b) => a + b, 0) / means.length;
  const meaning =
    gap >= STAR_GAP - 1e-9
      ? 'This page’s stars are higher than elsewhere. Shops gather and count reviews in different ways and sell to different buyers, so a gap alone does not show that any review is untrue.'
      : gap <= -STAR_GAP + 1e-9
        ? 'This page’s stars are lower than elsewhere. Delivery or service at one shop can do that as much as the item itself.'
        : 'This page’s stars are close to those elsewhere. That says nothing about single reviews.';
  return { ...out, enough: true, numbers, meaning };
}

/** The signals in words; one still being counted is not there yet. `day`: a date as the person reads it. */
export function signalWords(s: CheckSignals, day: (iso: string) => string = (d) => d): SignalWords[] {
  const out: SignalWords[] = [];
  if (s.stars) out.push(starsWords(s.stars));

  const { listed, stars } = s.spread;
  out.push(
    listed < ENOUGH.listed
      ? { id: 'spread', title: 'How the stars spread', enough: false, numbers: [`Not enough to say: reviews with stars listed in the page’s data: ${listed} of the ${ENOUGH.listed} needed.`] }
      : {
          id: 'spread',
          title: 'How the stars spread',
          enough: true,
          numbers: [`Of ${listed} reviews listed in the page’s data: 5★ ${stars[4]}, 4★ ${stars[3]}, 3★ ${stars[2]}, 2★ ${stars[1]}, 1★ ${stars[0]}.`],
          meaning: 'People often write only when delighted or annoyed, so stars gathered at the ends are common. A page may list only some of its reviews.',
        },
  );

  const b = s.burst;
  const burst: SignalWords = { id: 'burst', title: 'Reviews over time', enough: false, numbers: [] };
  if (b.dated < ENOUGH.listed) burst.numbers = [`Not enough to say: reviews with a date listed in the page’s data: ${b.dated} of the ${ENOUGH.listed} needed.`];
  else if (b.span < BURST.span) burst.numbers = [`Not enough to say: the ${b.dated} dated reviews listed span ${b.span} days, and ${BURST.span} are needed.`];
  else if (b.burst)
    Object.assign(burst, {
      enough: true,
      numbers: [`${b.burst.count} of the ${b.dated} dated reviews listed (${Math.round((b.burst.count / b.dated) * 100)}%) were written from ${day(b.burst.from)} to ${day(b.burst.to)}.`],
      meaning: 'A sale, a launch, a story in the news or a shop adding older reviews all at once can each do this. It does not show that any review is untrue.',
    });
  else Object.assign(burst, { enough: true, numbers: [`No few days stand out among the ${b.dated} dated reviews listed, which span ${b.span} days.`], meaning: 'That says nothing about single reviews.' });
  out.push(burst);

  const i = s.incentive;
  const incentive: SignalWords = { id: 'incentive', title: 'Free or unverified reviews', enough: false, numbers: [] };
  if (!i) incentive.numbers = ['Not read: the page was not open in a tab, so the reviews it shows were not counted.'];
  else if (i.said === undefined) incentive.numbers = ['Not read: Hydor has no phrases to look for in this page’s language.'];
  else if (i.shown < ENOUGH.shown) incentive.numbers = [`Not enough to say: reviews shown on the page: ${i.shown} of the ${ENOUGH.shown} needed.`];
  else if (i.said > 0)
    Object.assign(incentive, {
      enough: true,
      numbers: [`${i.said} of the ${i.shown} reviews shown on the page say they were free, rewarded or not verified.`],
      meaning: 'Shops are often asked to say so openly. An incentive does not make a review untrue, and one without the words may have had one too.',
    });
  else Object.assign(incentive, { enough: true, numbers: [`None of the ${i.shown} reviews shown on the page says it was free, rewarded or not verified.`], meaning: 'That does not show that none had an incentive.' });
  out.push(incentive);
  return out;
}

export const LINKS_LINE = 'Links are the shops’ own addresses with tracking removed. Hydor adds nothing and earns nothing from them.';

/** What a press sends where: said beside the button and at the foot of the column. */
export function sendsWords(s: CheckSends): string[] {
  return [
    `The product’s name, brand and numbers (GTIN, part number) go to ${s.search}, and passages of the pages found go to the helper model (${s.model}).`,
    ...(s.country ? [`Searches for shops name your country: ${s.country}.`] : []),
    'The page’s address, your account and your history are not sent. Hydor’s server fetches the pages, and asks the US recall list (CPSC) by the brand’s name.',
  ];
}

/** What the foot says was left out. */
export function droppedWords(d: ShopCheck['dropped']): string[] {
  return [
    ...(d.quote ? [`Points left out because their quote was not found in the source: ${d.quote}.`] : []),
    ...(d.rules ? [`Points left out because they scored the item or accused someone: ${d.rules}.`] : []),
  ];
}

/** What the check used. */
export function usedWords(u: ShopCheck['used']): string[] {
  return [
    `Searches used: ${u.searches}.`,
    ...(u.credits !== undefined ? [`Naget Search credits used: ${Math.round(u.credits * 10) / 10}.`] : []),
    `Pages fetched: ${u.fetches}.`,
    `Questions to the helper model: ${u.models}.`,
  ];
}
