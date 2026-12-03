// Answer UIs for work and business: invoices, review findings, action items, job openings, QR codes and more.
import type { AnswerUiSpec } from './types.ts';

export const WORK: AnswerUiSpec[] = [
  {
    id: 'invoice',
    title: 'Invoice',
    group: 'work',
    use: 'An invoice, quote or receipt with its totals worked out, marked paid or due, to copy as text or save as a page to print.',
    keywords: 'invoice billing quote estimate receipt line items subtotal tax vat total amount due client freelance',
    shape: `{
  kind?: "invoice" | "quote" | "receipt"   // "invoice" unless set
  number?: string
  date?: date                  // when it was issued
  due?: date                   // pay by (an invoice); valid until (a quote)
  from: { name: string, address?: md, email?: string, tax_id?: string }   // who it is from
  to: { name: string, address?: md, email?: string }                      // who it is for
  currency?: string            // an ISO code: "USD" unless set
  items: {
    description: md
    qty?: number               // 1 unless set
    unit_price: number
    tax?: number               // % on this line, in place of the invoice's
  }[]
  discount?: number            // an amount off the subtotal, before tax
  tax?: number                 // % on every line without its own
  notes?: md
  paid?: boolean
  payment?: md                 // how to pay: bank details, a link
}`,
    example: {
      kind: 'invoice',
      number: '2026-047',
      date: '2026-10-28',
      due: '2026-11-11',
      from: { name: 'Lena Fischer Design', address: 'Oranienstraße 34\n10999 Berlin, Germany', email: 'hello@lenafischer.design', tax_id: 'DE298417563' },
      to: { name: 'Kaffeebar Nord GmbH', address: 'Schönhauser Allee 120\n10437 Berlin, Germany', email: 'accounts@kaffeebar-nord.de' },
      currency: 'EUR',
      items: [
        { description: 'Brand refresh: logo, colours and type', qty: 1, unit_price: 1800 },
        { description: 'Menu boards, designed for print', qty: 3, unit_price: 240 },
        { description: 'Website pages: home, menu and visit us', qty: 3, unit_price: 380 },
        { description: 'Half-day photo shoot for the website', qty: 1, unit_price: 450 },
      ],
      discount: 150,
      tax: 19,
      notes: 'Thank you for working with me again! The final files are in our shared folder.',
      payment: 'Bank transfer to **Lena Fischer**\nIBAN DE89 3704 0044 0532 0130 00 · BIC COBADEFFXXX\nPlease put **2026-047** in the reference.',
    },
  },
  {
    id: 'issues',
    title: 'Review findings',
    group: 'work',
    use: 'Code, document or contract review findings by severity, filterable; each opens to its quote, why and fix, with “Ask to fix” for one or all.',
    keywords: 'review findings code review issues bugs severity critical audit feedback problems contract lint pull request comments',
    shape: `{
  title?: string
  subject?: string             // what was reviewed: "PR #214 · Password reset", "Lease for 14 Elm Street"
  summary?: md
  issues: {
    title: string
    severity: "critical" | "major" | "minor" | "nit" | "info"   // info: a note or praise, nothing to fix
    where?: string             // file:line, a section, a page
    quote?: string             // the lines or words in question, as they are
    why?: md
    fix?: md
    code?: string              // the fix as code
    lang?: string
  }[]                          // the most serious first
}`,
    example: {
      title: 'Code review',
      subject: 'PR #214 · Add password reset by email',
      summary: 'The flow works, but **two problems must be fixed before merging**: reset links never expire, and the link in the email can point at another site. The rest is small.',
      issues: [
        {
          title: 'The expiry is saved but never checked',
          severity: 'critical',
          where: 'src/auth/reset.ts:42',
          quote: 'const user = await db.users.findOne({ resetToken: token });',
          why: 'A link from an old email, a forwarded message or a shared screen works **forever**. Reset links should stop working after an hour, and after one use.',
          fix: 'Look the user up only while the link is fresh, and clear the token once it is used.',
          code: "const user = await db.users.findOne({\n  resetTokenHash: sha256(token),\n  resetExpires: { $gt: new Date() },\n});\nif (!user) return res.status(400).json({ error: 'This link has expired' });\nawait db.users.updateOne({ _id: user._id }, { $unset: { resetTokenHash: 1, resetExpires: 1 } });",
          lang: 'ts',
        },
        {
          title: 'The link is built from the Host header',
          severity: 'critical',
          where: 'src/auth/forgot.ts:27',
          quote: 'const link = `https://${req.headers.host}/reset?token=${token}`;',
          why: 'Anyone can send a request with a Host header of their own, so the email you send carries a link to *their* site, with the token in it.',
          fix: 'Build the link from the app’s own address in its settings, never from the request.',
          code: 'const link = new URL(`/reset?token=${token}`, process.env.APP_URL).toString();',
          lang: 'ts',
        },
        {
          title: 'It tells strangers which emails have accounts',
          severity: 'major',
          where: 'src/auth/forgot.ts:19',
          quote: "return res.status(404).json({ error: 'No account with that email' });",
          why: 'Someone can try a list of addresses and learn who uses the app.',
          fix: 'Answer the same way whether or not there is an account.',
          code: "return res.json({ message: 'If that address has an account, we’ve sent it a link.' });",
          lang: 'ts',
        },
        {
          title: 'Tokens are stored as they are',
          severity: 'major',
          where: 'src/auth/forgot.ts:23',
          quote: '{ $set: { resetToken: token, resetExpires: Date.now() + 3600000 } }',
          why: 'Anyone who can read the database (a backup, a leaked copy) can reset the password of anyone with a pending request.',
          fix: 'Store a SHA-256 hash of the token and compare hashes; only the email carries the token itself.',
        },
        {
          title: 'No limit on reset requests',
          severity: 'minor',
          where: 'src/auth/routes.ts:12',
          why: 'A script can flood someone’s inbox with reset emails, and your mail provider may block you for it.',
          fix: 'Allow about five requests an hour per address, with the limiter the login route already uses.',
          code: "router.post('/forgot', loginLimiter, forgot);",
          lang: 'ts',
        },
        { title: '`resetPasword` is misspelled', severity: 'nit', where: 'src/auth/routes.ts:18', quote: "router.post('/reset', resetPasword);", fix: 'Rename it `resetPassword`.' },
        { title: 'A bare number for the link’s lifetime', severity: 'nit', where: 'src/auth/forgot.ts:23', quote: 'Date.now() + 3600000', fix: 'Give it a name: `const RESET_LINK_LIFETIME = 60 * 60 * 1000`.' },
        { title: 'Good: the email has a plain-text version', severity: 'info', where: 'src/emails/reset.tsx', why: 'Some mail apps and screen readers show only plain text, so the link reaches everyone.' },
      ],
    },
  },
  {
    id: 'action-items',
    title: 'Action items',
    group: 'work',
    use: 'What a meeting leaves to do, by owner or due date, late ones marked and ticks kept, with its decisions and open questions; copies as Markdown.',
    keywords: 'action items meeting notes next steps follow-ups owners assignments due dates decisions open questions minutes',
    shape: `{
  title?: string
  meeting?: string             // which meeting or plan: "Website relaunch, weekly sync"
  date?: date                  // when it was
  items: {
    task: md
    owner?: string             // who does it
    due?: date
    status?: "todo" | "doing" | "done" | "blocked"
    priority?: "high" | "medium" | "low"
    note?: md
  }[]
  decisions?: md[]             // what was decided
  questions?: md[]             // what is still open
}`,
    example: {
      title: 'Action items',
      meeting: 'Website relaunch · weekly sync',
      date: '2026-11-05',
      items: [
        { task: 'Send the new home page copy to legal', owner: 'Priya', due: '2026-11-06', priority: 'high' },
        { task: 'Fix the menu covering the logo on small phones', owner: 'Marcus', due: '2026-11-10', status: 'doing', priority: 'high', note: 'Only in Safari on screens under 375 px wide' },
        { task: 'Check the contrast of every button colour', owner: 'Jen', due: '2026-11-07', priority: 'medium' },
        { task: 'Book the photographer for the team page', owner: 'Jen', due: '2026-11-12', status: 'done' },
        { task: 'Write redirects for all the old addresses', owner: 'Tom', due: '2026-11-16', priority: 'medium' },
        { task: 'Move the blog’s 140 posts to the new CMS', owner: 'Marcus', due: '2026-11-20', status: 'blocked', note: 'Waiting for the export key from IT' },
        { task: 'Tell customer support the launch date', owner: 'Priya', due: '2026-11-24', priority: 'low' },
        { task: 'Find out who looks after the old domain’s DNS', priority: 'medium' },
      ],
      decisions: ['Launch moves to **Tuesday 1 December**, after the Black Friday rush', 'The pricing page keeps three plans; the comparison table goes', 'Dark mode waits for the second release'],
      questions: ['Does the new analytics tool need a cookie banner?', 'Who signs off the copy if legal is still reviewing it on the 25th?'],
    },
  },
  {
    id: 'qr',
    title: 'QR code',
    group: 'work',
    use: 'A QR code of a link, Wi-Fi login, contact card, email, phone number or words, shown with what it holds and saved as SVG or PNG.',
    keywords: 'qr code scan barcode wifi password join network contact card link phone camera share',
    shape: `{
  title?: string
  kind?: "url" | "text" | "wifi" | "contact" | "email" | "phone"   // what it holds: a link unless set
  value?: string               // the link, the words, the email address or the phone number
  wifi?: { ssid: string, password?: string, security?: "WPA" | "WEP" | "nopass", hidden?: boolean }   // WPA unless set
  contact?: { name: string, phone?: string, email?: string, org?: string, url?: url }
  caption?: md
  level?: "L" | "M" | "Q" | "H"   // how much of it may be covered and still scan: M unless set (H for a logo over it)
}`,
    example: {
      title: 'Guest Wi-Fi at the studio',
      kind: 'wifi',
      wifi: { ssid: 'Northlight Studio Guest', password: 'blue-heron-42', security: 'WPA' },
      caption: 'Print it for the front desk: guests point their phone’s camera at it and join without typing the password.',
    },
  },
  {
    id: 'jobs',
    title: 'Job openings',
    group: 'work',
    use: 'Job openings as cards with company, place, pay and when posted; filter by remote or type, sort by newest, apply or ask about one.',
    keywords: 'job openings hiring vacancies careers positions roles apply remote hybrid salary employer company work',
    shape: `{
  title?: string
  jobs: {
    title: string
    company: string
    logo?: image               // a square logo reads best
    location?: string
    remote?: "remote" | "hybrid" | "onsite"
    salary?: string            // as published; an estimate starts "est."
    type?: "full-time" | "part-time" | "contract" | "internship"
    posted?: date
    url?: url                  // the posting, or the company's jobs page
    tags?: string[]
    summary?: md
    why?: md                   // why it fits the person asking
  }[]
}`,
    example: {
      title: 'Senior front-end roles: remote or in New York',
      jobs: [
        {
          title: 'Senior Frontend Engineer, Plan',
          company: 'GitLab',
          logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/GitLab_icon.svg/120px-GitLab_icon.svg.png',
          location: 'Anywhere in the Americas',
          remote: 'remote',
          salary: 'est. $140k–185k',
          type: 'full-time',
          posted: '2026-11-05',
          url: 'https://about.gitlab.com/jobs/all-jobs/',
          tags: ['Vue', 'GraphQL', 'TypeScript'],
          summary: 'The issue boards and planning tools teams run their work in. Everything at GitLab is written down, and you set your own hours.',
          why: 'Fully remote, as you asked. The front end is Vue rather than React, which most React developers pick up in a few weeks.',
        },
        {
          title: 'Senior Web Engineer, Spotify for Artists',
          company: 'Spotify',
          logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Spotify_icon.svg/120px-Spotify_icon.svg.png',
          location: 'New York',
          remote: 'hybrid',
          salary: 'est. $170k–220k',
          type: 'full-time',
          posted: '2026-11-06',
          url: 'https://www.lifeatspotify.com/jobs',
          tags: ['React', 'TypeScript', 'Charts'],
          summary: 'The web app musicians use to see who listens and plan their releases: audience charts, maps and release tools.',
          why: 'Your chart work fits its audience pages, and it is React all the way through.',
        },
        {
          title: 'Senior Developer, Checkout',
          company: 'Shopify',
          location: 'Remote, US or Canada',
          remote: 'remote',
          salary: 'est. $150k–200k',
          type: 'full-time',
          posted: '2026-11-02',
          url: 'https://www.shopify.com/careers',
          tags: ['React', 'Performance', 'Accessibility'],
          summary: 'The checkout millions of shops share, where every millisecond and every accessibility fix shows up in sales.',
        },
        {
          title: 'Frontend Engineer, Games (six months)',
          company: 'The New York Times',
          logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5f/New_York_Times_T_icon.svg/120px-New_York_Times_T_icon.svg.png',
          location: 'New York',
          remote: 'hybrid',
          salary: 'est. $85–110 an hour',
          type: 'contract',
          posted: '2026-10-30',
          url: 'https://www.nytco.com/careers/',
          tags: ['React', 'Animation'],
          summary: 'Build a new daily puzzle with the Games team, from the first prototype to launch.',
          why: 'Short and creative, and it starts in December, when you said you would be free.',
        },
        {
          title: 'Senior Software Engineer, Terminal Web',
          company: 'Bloomberg',
          location: 'New York (Midtown)',
          remote: 'onsite',
          salary: 'est. $180k–240k',
          type: 'full-time',
          posted: '2026-10-21',
          url: 'https://www.bloomberg.com/company/careers/',
          tags: ['TypeScript', 'Live data'],
          summary: 'The screens traders read all day: live prices, charts and news, where speed and density matter more than looks.',
        },
      ],
    },
  },
  {
    id: 'risk-matrix',
    title: 'Risk matrix',
    group: 'work',
    use: 'Risks placed on a likelihood × impact grid, shaded from low to high, with each one’s score, owner, mitigation and status in a list sorted by score; tap a risk to light it in both.',
    keywords: 'risk matrix heat map risk register likelihood impact probability severity score assessment mitigation owner project risks 5x5 3x3',
    shape: `{
  title?: string
  subject?: string             // what the risks are of: "Mobile app launch, 12 January"
  scale?: number               // 3 (low, medium, high) or 5; 5 unless set
  risks: {
    name: string
    likelihood: number         // 1 (rare) up to the scale (almost certain)
    impact: number             // 1 (minor) up to the scale (severe)
    owner?: string
    mitigation?: md            // what is done or planned about it
    status?: "open" | "mitigating" | "accepted" | "closed"
  }[]                          // numbered in this order on the grid
}`,
    example: {
      title: 'Launch risks',
      subject: 'Mobile app launch · 12 January',
      scale: 5,
      risks: [
        { name: 'Payment provider is down on launch day', likelihood: 2, impact: 5, owner: 'Dana', mitigation: 'A second provider is set up; we rehearse the switch on 5 January.', status: 'mitigating' },
        { name: 'The App Store rejects the first build', likelihood: 3, impact: 4, owner: 'Sam', mitigation: 'Submit three weeks early and check Apple’s review guidelines line by line.', status: 'mitigating' },
        { name: 'Old accounts fail to migrate', likelihood: 4, impact: 4, owner: 'Priya', mitigation: 'Two full dry runs on a copy of the database; roll back if more than 1% fail.', status: 'open' },
        { name: 'The lead engineer leaves before launch', likelihood: 2, impact: 4, owner: 'Marcus', mitigation: 'Pair the second engineer on the sync code and write down how it works.', status: 'open' },
        { name: 'Server costs pass the budget', likelihood: 4, impact: 2, owner: 'Dana', mitigation: 'Cap autoscaling at 12 machines and review the bill weekly.', status: 'open' },
        { name: 'Few users allow notifications', likelihood: 5, impact: 2, owner: 'Jen', mitigation: 'Ask after the first finished task, not on the first screen.', status: 'mitigating' },
        { name: 'The penetration test finds a serious hole', likelihood: 2, impact: 5, owner: 'Sam', mitigation: 'Book the test for mid-December, leaving four weeks to fix what it finds.', status: 'open' },
        { name: 'Marketing images arrive late', likelihood: 3, impact: 2, owner: 'Jen', mitigation: 'Launch with the old images and swap them in as they come.', status: 'accepted' },
        { name: 'A typo in the store listing', likelihood: 2, impact: 1, owner: 'Jen', status: 'accepted' },
      ],
    },
  },
  {
    id: 'fishbone',
    title: 'Fishbone diagram',
    group: 'work',
    use: 'A cause-and-effect (Ishikawa) diagram: the problem at the head, causes grouped on bones by category, likely root causes marked; a list by category on narrow screens.',
    keywords: 'fishbone ishikawa cause effect diagram root cause analysis 5 whys 6m people process tools materials environment measurement problem',
    shape: `{
  title?: string
  problem: string              // the effect at the head: "Support replies take three days"
  categories: {
    name: string               // "People", "Process", "Tools", "Materials", "Environment", "Measurement", or your own
    causes: {
      cause: md
      root?: boolean           // a likely root cause
      sub?: md[]               // what lies behind it
    }[]
  }[]                          // 3 to 8 categories
}`,
    example: {
      title: 'Why do support replies take three days?',
      problem: 'Customers wait about three days for a first reply',
      categories: [
        {
          name: 'People',
          causes: [
            { cause: 'Two agents cover nights and weekends', sub: ['One is on leave until January'] },
            { cause: 'New hires take two months to work alone', root: true },
          ],
        },
        {
          name: 'Process',
          causes: [
            { cause: 'Every refund needs a manager’s approval', root: true, sub: ['Approvals wait in a shared inbox', 'No cover when the manager is away'] },
            { cause: 'Tickets are sorted by hand each morning' },
          ],
        },
        {
          name: 'Tools',
          causes: [
            { cause: 'The helpdesk does not route by language' },
            { cause: 'Order data lives in a second system', sub: ['Agents copy details across by hand'] },
          ],
        },
        {
          name: 'Knowledge',
          causes: [
            { cause: 'Help articles are out of date since the new pricing' },
            { cause: 'Answers to common questions are not saved as templates' },
          ],
        },
        {
          name: 'Environment',
          causes: [
            { cause: 'Volume doubles in the week after each release', root: true },
            { cause: 'A product launch in a new country brought new languages' },
          ],
        },
        {
          name: 'Measurement',
          causes: [
            { cause: 'Only the time to close is tracked, not the time to first reply' },
            { cause: 'No alert when a ticket waits more than a day' },
          ],
        },
      ],
    },
  },
  {
    id: 'canvas',
    title: 'Business model canvas',
    group: 'work',
    use: 'A business model canvas (the nine blocks in their classic layout) or a lean canvas, each block a few points; it stacks into one column on phones.',
    keywords: 'business model canvas lean canvas startup value proposition customer segments revenue streams cost structure key partners channels problem solution unfair advantage',
    shape: `{
  title?: string
  kind?: "business" | "lean"   // "business" unless set
  // Business model canvas: each block is a few short points
  key_partners?: md[]
  key_activities?: md[]
  key_resources?: md[]
  value_propositions?: md[]
  customer_relationships?: md[]
  // Lean canvas takes these four in place of the five above
  problem?: md[]
  solution?: md[]
  key_metrics?: md[]
  unique_value_proposition?: md[]
  unfair_advantage?: md[]
  // Both
  channels?: md[]
  customer_segments?: md[]
  cost_structure?: md[]
  revenue_streams?: md[]
}`,
    example: {
      title: 'Rootwell: a local vegetable box',
      kind: 'business',
      key_partners: ['Eleven farms within 60 km', 'Two cargo-bike couriers', 'A compostable packaging maker'],
      key_activities: ['Weekly buying and packing', 'Route planning for deliveries', 'Recipe cards and newsletters'],
      key_resources: ['A cold store of 40 m²', 'Contracts with the farms', 'The customer list and delivery routes'],
      value_propositions: ['Vegetables picked within 48 hours of delivery', 'No plastic: the boxes are collected and reused', 'Recipes that use up the whole box', 'Pause, skip or swap any week'],
      customer_relationships: ['A named farmer on every box', 'Swap and skip in two taps', 'A monthly farm visit for subscribers'],
      channels: ['Instagram and local food markets', 'Referral credit for friends', 'Workplace canteens and gyms'],
      customer_segments: ['City households of 2 to 4 who cook on weekdays', 'Offices that order fruit boxes', 'Small restaurants wanting a weekly set'],
      cost_structure: ['Produce, about 55% of revenue', 'Couriers and cold store', 'Packaging and washing the boxes', 'Two part-time packers'],
      revenue_streams: ['Weekly or fortnightly subscriptions, €24 to €38 a box', 'Add-ons: eggs, bread, flowers', 'Office and restaurant orders'],
    },
  },
  {
    id: 'persona',
    title: 'User persona',
    group: 'work',
    use: 'A fictional user persona for product, UX or marketing work: name, photo, role, quote, goals, frustrations, behaviours, needs and scales between two ends.',
    keywords: 'persona user persona customer profile archetype ux research audience target user goals frustrations pain points behaviours needs buyer persona',
    shape: `{
  name: string
  image?: image                // a photo or portrait; initials are drawn without one
  role?: string                // "Freelance photographer"
  details?: { label: string, value: string }[]   // Age, Location, Income, Devices, Tools…
  quote?: md                   // in their own words
  bio?: md                     // a short story
  goals?: md[]
  frustrations?: md[]
  behaviours?: md[]
  needs?: md[]
  scales?: { label: string, low: string, high: string, value: number, max?: number }[]   // where they sit between two ends: value 0 (low end) to max (100 unless set)
  tags?: string[]              // brands, tools or channels they use
}`,
    example: {
      name: 'Daniel Okafor',
      role: 'Freelance photographer',
      details: [
        { label: 'Age', value: '29' },
        { label: 'Lives in', value: 'Manchester, UK' },
        { label: 'Income', value: '£2,000 to £4,500 a month, uneven' },
        { label: 'Devices', value: 'iPhone, MacBook Air' },
        { label: 'Works with', value: 'Wedding couples, small brands' },
      ],
      quote: 'I make good money in June and nothing in February. I just want to know what I can spend today.',
      bio: 'Daniel left a studio job two years ago to work for himself. He sends invoices from his phone on the train home and keeps tax money in the same account as everything else.',
      goals: ['Know how much is safely his to spend each week', 'Set aside tax without thinking about it', 'Stop chasing late invoices by hand'],
      frustrations: ['Bank apps assume a monthly salary', 'He once paid his tax bill from savings meant for a lens', 'Spreadsheets break down after a busy month'],
      behaviours: ['Checks his balance several times a day', 'Photographs receipts and forgets them in his camera roll', 'Asks other freelancers in a group chat before trying any app'],
      needs: ['Automatic tax pots', 'An income forecast for the next three months', 'Receipts matched to bank payments'],
      scales: [
        { label: 'Comfort with technology', low: 'Cautious', high: 'Early adopter', value: 78 },
        { label: 'Planning style', low: 'Spontaneous', high: 'Planner', value: 35 },
        { label: 'Attitude to risk', low: 'Safe side', high: 'Risk taker', value: 55 },
        { label: 'Willingness to pay for tools', low: 'Free only', high: 'Pays for value', value: 62 },
      ],
      tags: ['Instagram', 'Monzo', 'Lightroom', 'WhatsApp'],
    },
  },
  {
    id: 'okrs',
    title: 'OKRs',
    group: 'work',
    use: 'Objectives with key results: each result’s progress is worked out from its start, current and target values, with confidence, owners, a period and overall progress.',
    keywords: 'okrs objectives key results goals quarterly progress confidence on track at risk off track targets kpi team company goal setting',
    shape: `{
  title?: string
  period?: string              // "Q1 2027"
  objectives: {
    objective: string
    owner?: string
    confidence?: "on track" | "at risk" | "off track"   // left out: the weakest of its key results
    results: {
      result: string           // the key result: "Raise activation to 60%"
      start?: number           // where it began: 0 unless set
      current: number
      target: number           // may be below the start, when less is better (response time)
      unit?: string            // "%", "min", "$", "customers"
      owner?: string
      confidence?: "on track" | "at risk" | "off track"
    }[]
  }[]
}`,
    example: {
      title: 'Product team OKRs',
      period: 'Q1 2027',
      objectives: [
        {
          objective: 'Make the first week effortless',
          owner: 'Priya',
          results: [
            { result: 'Raise week-one activation', start: 41, current: 52, target: 60, unit: '%', confidence: 'on track' },
            { result: 'Cut the time to a first finished project', start: 14, current: 8, target: 5, unit: 'min', confidence: 'on track' },
            { result: 'Lift new users’ NPS', start: 22, current: 31, target: 40, confidence: 'at risk', owner: 'Jen' },
          ],
        },
        {
          objective: 'Grow revenue from teams',
          owner: 'Marcus',
          results: [
            { result: 'Paying team workspaces', start: 120, current: 168, target: 300, unit: 'teams', confidence: 'at risk' },
            { result: 'Monthly recurring revenue', start: 48000, current: 61500, target: 80000, unit: '$', confidence: 'on track' },
            { result: 'Teams that invite five or more people', start: 18, current: 21, target: 40, unit: '%', confidence: 'off track', owner: 'Tom' },
          ],
        },
        {
          objective: 'Keep the product fast and reliable',
          owner: 'Sam',
          results: [
            { result: 'Uptime over the quarter', start: 99.5, current: 99.93, target: 99.95, unit: '%', confidence: 'on track' },
            { result: 'Slowest 5% of page loads', start: 900, current: 640, target: 400, unit: 'ms', confidence: 'at risk' },
            { result: 'Incidents that reach customers', start: 6, current: 3, target: 1, confidence: 'on track' },
          ],
        },
      ],
    },
  },
  {
    id: 'raci',
    title: 'RACI matrix',
    group: 'work',
    use: 'Who is Responsible, Accountable, Consulted and Informed for each task, as coloured chips with a legend; tap a person to see what they hold, and tasks without exactly one Accountable are flagged.',
    keywords: 'raci matrix responsibility assignment roles accountable responsible consulted informed ownership who does what stakeholders project roles raci chart',
    shape: `{
  title?: string
  people: string[]             // the columns: names or roles
  tasks: {
    task: string
    roles?: Record<string, string>   // person → "R", "A", "C" or "I" ("A/R" when both)
    r?: string[]               // or the people for each letter
    a?: string[]
    c?: string[]
    i?: string[]
  }[]
}`,
    example: {
      title: 'Website relaunch',
      people: ['Priya', 'Marcus', 'Jen', 'Tom', 'Legal', 'CEO'],
      tasks: [
        { task: 'Agree the scope and budget', roles: { Priya: 'R', Marcus: 'C', Jen: 'C', Tom: 'I', CEO: 'A' } },
        { task: 'Design the new pages', roles: { Priya: 'A', Marcus: 'C', Jen: 'R', Tom: 'C', CEO: 'I' } },
        { task: 'Build and test the site', roles: { Priya: 'A', Marcus: 'R', Jen: 'C', Tom: 'I' } },
        { task: 'Write the page copy', roles: { Priya: 'A', Jen: 'C', Tom: 'R', Legal: 'C' } },
        { task: 'Approve legal text and cookie notice', roles: { Priya: 'I', Tom: 'C', Legal: 'A/R' } },
        { task: 'Redirect the old addresses', roles: { Marcus: 'R', Tom: 'C', Jen: 'I' } },
        { task: 'Sign off the launch', roles: { Priya: 'A/R', Marcus: 'C', Legal: 'C', CEO: 'A' } },
        { task: 'Tell customers and support', roles: { Priya: 'A', Tom: 'R', Marcus: 'I', CEO: 'I' } },
      ],
    },
  },
  {
    id: 'journey-map',
    title: 'Customer journey map',
    group: 'work',
    use: 'A customer journey: stages as columns with actions, touchpoints, thoughts, an emotion curve, pain points and opportunities; it scrolls sideways on phones.',
    keywords: 'customer journey map user journey experience map stages touchpoints emotions pain points opportunities service blueprint onboarding funnel cx ux',
    shape: `{
  title?: string
  persona?: string             // who travels it: "Anna, a busy parent"
  scenario?: string            // what they are trying to do
  stages: {
    name: string               // "Discover", "Sign up", "First order"…
    actions?: md[]             // what they do
    touchpoints?: string[]     // where they meet the company: "Website", "Email", "Courier"
    thoughts?: md[]            // what they think or feel, in their words
    emotion?: number           // 1 (frustrated) to 5 (delighted)
    pains?: md[]
    opportunities?: md[]
  }[]
}`,
    example: {
      title: 'Ordering groceries online for the first time',
      persona: 'Anna, a busy parent of two',
      scenario: 'Get a week’s shopping delivered without going to the shop',
      stages: [
        {
          name: 'Discover',
          actions: ['Sees a friend’s post about free delivery', 'Searches for reviews'],
          touchpoints: ['Instagram', 'Google', 'Review sites'],
          thoughts: ['“Is it really cheaper than the shop?”'],
          emotion: 4,
          opportunities: ['Show the first-order discount in search results'],
        },
        {
          name: 'Sign up',
          actions: ['Opens the app', 'Enters her address and card'],
          touchpoints: ['App store', 'App'],
          thoughts: ['“Why do you need my card before I see prices?”'],
          emotion: 2,
          pains: ['Card required before browsing', 'Postcode check fails on flats'],
          opportunities: ['Let people browse before they sign up', 'Accept flat numbers in the address'],
        },
        {
          name: 'Order',
          actions: ['Rebuilds her usual list', 'Picks a Saturday morning slot'],
          touchpoints: ['App', 'Email receipt'],
          thoughts: ['“It remembered my last basket. Nice.”'],
          emotion: 4,
          pains: ['Morning slots fill days ahead'],
          opportunities: ['Offer to repeat last week’s order in one tap'],
        },
        {
          name: 'Delivery',
          actions: ['Waits at home', 'Checks the items against the receipt'],
          touchpoints: ['SMS', 'Courier', 'Bags at the door'],
          thoughts: ['“Two items are missing, and the milk is warm.”'],
          emotion: 1,
          pains: ['A four-hour window', 'Missing items found only after the courier left', 'Milk not kept cold'],
          opportunities: ['A live map and a 30-minute window', 'Report a missing item with one photo'],
        },
        {
          name: 'After',
          actions: ['Reports the missing items', 'Gets a refund and a voucher'],
          touchpoints: ['App', 'Support chat', 'Email'],
          thoughts: ['“Fixed in minutes. I’ll try once more.”'],
          emotion: 3,
          opportunities: ['Ask for a rating once the refund is paid', 'Invite her to share the discount with a friend'],
        },
      ],
    },
  },
  {
    id: 'inbox',
    title: 'Inbox triage',
    group: 'work',
    use: 'Emails or chat messages sorted for you: sender, subject, time, snippet, a label and priority and a suggested action; filter by label, mark done, and “Draft a reply” opens a request in your message box.',
    keywords: 'inbox triage emails messages unread urgent reply fyi newsletter priority prioritize sort suggested action unread emails slack chat digest mailbox',
    shape: `{
  title?: string
  messages: {
    from: string               // the sender's name
    subject: string
    time?: datetime            // when it arrived (or words: "Monday")
    snippet?: md               // a line or two of what it says
    label?: string             // "urgent", "reply", "fyi", "newsletter", "meeting", "later"…
    priority?: "high" | "medium" | "low"
    action?: string            // the suggested next step: "Confirm the 14th by Friday"
    unread?: boolean
    url?: url                  // the message itself, when there is a link to it
  }[]                          // in the order to read them
}`,
    example: {
      title: 'Inbox, Wednesday morning',
      messages: [
        { from: 'Elena Rossi', subject: 'Contract needs your signature by noon', time: '2026-12-02T07:52', snippet: 'Hi, the supplier agreement is ready. They will only hold the price until **12:00 today**, so I need your signature before then.', label: 'urgent', priority: 'high', action: 'Sign the agreement before noon', unread: true },
        { from: 'Tomás Herrera', subject: 'Can we move Thursday’s review?', time: '2026-12-02T08:14', snippet: 'Something came up with the Lisbon trip. Could we do Friday at 10 instead? Same room.', label: 'reply', priority: 'high', action: 'Say yes to Friday at 10:00 and update the invite', unread: true },
        { from: 'Billing · Northwind Cloud', subject: 'Your November invoice is ready', time: '2026-12-02T06:30', snippet: 'Your invoice for €612.40 is attached. It will be charged to the card ending 4417 on 5 December.', label: 'fyi', priority: 'medium', action: 'Forward to accounting', unread: true },
        { from: 'Mei Lin', subject: 'Feedback on the onboarding mockups', time: '2026-12-01T17:40', snippet: 'I went through all twelve screens. Mostly good; the third step asks for the same details twice, and I left comments in the file.', label: 'reply', priority: 'medium', action: 'Reply with which comments you will take' },
        { from: 'Jonas Weber', subject: 'Lunch next week?', time: '2026-12-01T12:05', snippet: 'I am in town on Tuesday and Wednesday. Free for lunch either day?', label: 'reply', priority: 'low', action: 'Offer Wednesday at 12:30' },
        { from: 'Product Hunt Weekly', subject: 'The 10 launches everyone is talking about', time: '2026-12-02T05:00', snippet: 'This week: an AI notebook for lawyers, a pocket-sized synthesizer and more.', label: 'newsletter', priority: 'low', action: 'Skip' },
        { from: 'Calendar', subject: 'Invitation: Q1 planning, Monday 14:00', time: '2026-12-01T15:22', snippet: 'Anika Sorensen invited you. 2 hours, Room 3 and video call.', label: 'meeting', priority: 'medium', action: 'Accept if Monday afternoon is free' },
        { from: 'Library', subject: 'Two books are due on Friday', time: '2026-11-30T09:10', snippet: 'Renew them online, or return them to any branch.', label: 'later', priority: 'low', action: 'Renew online this week' },
      ],
    },
  },
  {
    id: 'priorities',
    title: 'Priorities',
    group: 'work',
    use: 'Ideas, features or fixes scored by impact against effort (or ICE, RICE), sorted by the score worked out, each with a verdict (do now, next, later, drop), reason and evidence; a 2×2 view. The user changes numbers and the order follows.',
    keywords: 'priorities prioritise impact effort quick wins big bets score RICE ICE triage verdict keep or drop backlog features ideas improvements',
    shape: `{
  title?: string
  method?: "impact-effort" | "ice" | "rice"   // impact-effort unless set: score = impact ÷ effort. ice: impact × confidence × ease. rice: reach × impact × confidence ÷ effort
  scale?: number                // the top of impact, effort and ease: 10 unless the numbers say otherwise (5 or 100)
  items: {
    name: string
    impact: number              // how much it helps; higher is better
    effort?: number             // how much work it is (not for ice); higher is more work
    reach?: number              // rice: people affected in a period
    confidence?: number         // rice and ice: how sure you are, 0-100 (80 means 80%)
    ease?: number               // ice: how easy it is, on the scale
    verdict?: "do now" | "next" | "later" | "drop"   // your call; worked out from the quadrant when left out
    reason?: md                 // why
    evidence?: md | string[]    // what backs the numbers: a count, a quote, a link
    url?: url
  }[]
  note?: md
}`,
    example: {
      title: 'Onboarding improvements for a notes app',
      method: 'impact-effort',
      items: [
        { name: 'Skip the email confirmation step', impact: 9, effort: 3, verdict: 'do now', reason: 'Confirmation is where signups leak, and an email can be confirmed later, after the first note.', evidence: '38% of signups never open the confirmation email' },
        { name: 'Onboarding checklist', impact: 8, effort: 4, verdict: 'do now', reason: 'People who create three notes in the first day are twice as likely to come back.', evidence: 'Retention by notes created, last 90 days' },
        { name: 'Template gallery', impact: 6, effort: 4, verdict: 'do now', reason: 'A blank page is the second most common reason for leaving in the first session.', evidence: 'Session recordings: 14 of 40 stopped at a blank note' },
        { name: 'Import from Evernote', impact: 7, effort: 8, verdict: 'next', reason: 'Valuable for switchers, but the file format is awkward and it needs its own tests.', evidence: 'Asked for in 22 support tickets' },
        { name: 'Offline mode', impact: 8, effort: 9, verdict: 'next', reason: 'Often requested and it would set the app apart, but it touches sync, search and storage.', evidence: 'Top request in the last two surveys' },
        { name: 'Dark theme', impact: 3, effort: 3, verdict: 'later', reason: 'Nice to have; asked for, but nobody leaves over it.' },
        { name: 'Emoji reactions', impact: 2, effort: 4, verdict: 'later', reason: 'Only matters once notes are shared a lot.' },
        { name: 'Rewrite the editor from scratch', impact: 3, effort: 9, verdict: 'drop', reason: 'Months of work for little the user would see; fix the three known bugs instead.' },
      ],
    },
  },
];
