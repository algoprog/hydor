// Answer UIs that compare options and help decide: comparison tables, pros and cons, scores, rankings, picks…
import type { AnswerUiSpec } from './types.ts';

export const COMPARE: AnswerUiSpec[] = [
  {
    id: 'comparison',
    title: 'Comparison table',
    group: 'compare',
    use: 'Two to six options side by side, attribute by attribute, with the best value in each row marked and an optional pick.',
    keywords: 'compare comparison versus side by side specs differences table features options alternatives which is better laptops phones cameras cars products',
    shape: `{
  title?: string
  items: { name: string, image?: image, subtitle?: string, badge?: string, url?: url }[]   // the columns, 2 to 6; url: its own page (the place's site, the product's), its name links to it
  rows: {
    label: string
    values: (md | number | boolean | null | md[])[]   // one per item, in order: true/false show as ✓/✗, null as —, a list as points
    best?: "high" | "low" | number             // mark the highest or lowest number, or the item at that index (from 0)
    unit?: string                               // shown after each number ("g", "h", "GB")
    prefix?: string                             // shown before each number ("$")
    group?: string                              // rows with the same group sit under one heading
  }[]
  winner?: number      // the item to mark as the pick (its index from 0)
  verdict?: md         // a line under the table
}`,
    example: {
      title: 'E-readers for reading in bed and on the beach',
      items: [
        { name: 'Kindle Paperwhite', url: 'https://www.amazon.com/dp/B0CFPJYX7P', subtitle: '2024, 16 GB', image: 'https://www.zdnet.com/wp-content/uploads/sites/3/Kindle-Paperwhite-1.jpg' },
        { name: 'Kobo Clara BW', url: 'https://ereader.kobo.com/en-us/products/kobo-clara-bw', subtitle: '2024, 16 GB', image: 'https://ereader.kobo.com/cdn/shop/files/1-Dual_Device-UK-ANZ_1080x1080_8783d29f-1db3-4f71-a028-fabe94de4892_1200x1200.png?v=1757384449' },
        { name: 'Kobo Libra Colour', url: 'https://ereader.kobo.com/en-us/products/kobo-libra-colour', subtitle: '2024, 32 GB', badge: 'Pick', image: 'https://ereader.kobo.com/cdn/shop/products/IO_Dual_EN_1200x1200.jpg?v=1633065973' },
      ],
      rows: [
        { label: 'Price', values: [160, 130, 220], prefix: '$', best: 'low' },
        { label: 'Screen', values: [7, 6, 7], unit: '″', best: 'high' },
        { label: 'Weight', values: [211, 174, 199], unit: 'g', best: 'low' },
        { label: 'Battery', values: ['up to 12 weeks', 'up to 6 weeks', 'up to 6 weeks'], best: 0 },
        { label: 'Waterproof (IPX8)', values: [true, true, true], group: 'Features' },
        { label: 'Colour screen', values: [false, false, true], group: 'Features' },
        { label: 'Page-turn buttons', values: [false, false, true], group: 'Features' },
        { label: 'Library loans', values: ['Libby (US)', 'OverDrive built in', 'OverDrive built in'], group: 'Features' },
      ],
      winner: 2,
      verdict: 'The **Libra Colour** is worth the extra for its buttons and colour covers; the **Clara BW** is the lightest for one-handed reading.',
    },
  },
  {
    id: 'pros-cons',
    title: 'Pros and cons',
    group: 'compare',
    use: 'The pros and cons of one thing in two columns with a verdict, or of several options, switched between with a toggle.',
    keywords: 'pros cons advantages disadvantages benefits drawbacks upsides downsides good bad tradeoffs should i worth it',
    shape: `{
  subject?: string
  pros: md[]
  cons: md[]
  verdict?: md
}
// or several options, each with its own (a switch picks one):
{
  subject?: string
  options: { name: string, pros: md[], cons: md[], verdict?: md }[]
}`,
    example: {
      subject: 'Ways to learn Spanish',
      options: [
        {
          name: 'An app',
          pros: ['Costs little or nothing', 'Ten minutes a day fits anywhere', 'Streaks and reminders keep you going'],
          cons: ['Little real speaking practice', 'Hard to get past the basics'],
          verdict: 'Good for building a habit and vocabulary; pair it with conversation.',
        },
        {
          name: 'Group classes',
          pros: ['A set time each week keeps you on track', 'You practise with other learners', 'A teacher explains the grammar'],
          cons: ['Moves at the pace of the group', 'About $150–300 a term', 'Fixed times, and getting there'],
          verdict: 'Best if you like structure and company.',
        },
        {
          name: 'Online tutor',
          pros: ['Lessons fit your goals and your level', 'You speak for most of the hour', 'Book at any time of day'],
          cons: ['$15–35 an hour adds up', 'You plan what to work on'],
          verdict: '**The fastest way to start speaking**: two lessons a week move most people along quickly.',
        },
      ],
    },
  },
  {
    id: 'decision-matrix',
    title: 'Decision matrix',
    group: 'compare',
    use: 'Options scored against weighted criteria: sliders change how much each criterion matters and the weighted totals re-rank live, the leader marked.',
    keywords: 'decision matrix weighted scoring criteria options score sliders weigh choose decide trade-offs evaluation',
    shape: `{
  title?: string
  options: (string | { name: string, url?: url })[]   // 2 to 5: a name, or a name and its own page
  criteria: {
    name: string
    weight: number                   // how much it matters, 1 to 5 (the user can change it)
    scores: number[]                 // 0 to 10, one per option, in order
    note?: string
  }[]
  recommendation?: md
}`,
    example: {
      title: 'Where to work remotely from January to March',
      options: ['Lisbon', 'Mexico City', 'Chiang Mai'],
      criteria: [
        { name: 'Cost of living', weight: 5, scores: [6, 7, 9] },
        { name: 'Overlap with New York hours', weight: 4, scores: [6, 10, 2], note: 'Chiang Mai is 12 hours ahead' },
        { name: 'Internet', weight: 4, scores: [9, 7, 8] },
        { name: 'Weather', weight: 3, scores: [6, 8, 7], note: 'Smoky air in Chiang Mai from February' },
        { name: 'Safety', weight: 3, scores: [9, 5, 8] },
        { name: 'Remote-work community', weight: 2, scores: [9, 8, 9] },
      ],
      recommendation: '**Mexico City** comes out ahead because its working day matches New York’s. Turn that weight down and **Chiang Mai** wins on cost.',
    },
  },
  {
    id: 'choices',
    title: 'Choices',
    group: 'compare',
    use: 'Options as cards with pictures, tags and prices to pick one or several from; Send my choice sends the pick as the answer.',
    keywords: 'choices options pick one choose select which would you like vote alternatives menu poll decide',
    shape: `{
  question?: string
  options: {
    title: string
    description?: md
    image?: image
    tags?: string[]
    price?: string
    recommended?: boolean
    url?: url                  // its own page (the place's site, the product's): its title links to it
  }[]                          // 2 to 6
  multiple?: boolean           // several may be picked
}`,
    example: {
      question: 'Which weekend trip from Boston sounds best?',
      options: [
        { title: 'Acadia National Park', url: 'https://www.nps.gov/acad/index.htm', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Acadia_National_Park_02.JPG/500px-Acadia_National_Park_02.JPG', description: 'Granite coast, quiet carriage roads and the sunrise from Cadillac Mountain. **4½ hours** by car.', tags: ['Hiking', 'Coast'], price: 'about $650 for two', recommended: true },
        { title: 'Cape Cod', url: 'https://www.nps.gov/caco/index.htm', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/96/White_Crest_Beach_Wellfleet.jpg/500px-White_Crest_Beach_Wellfleet.jpg', description: 'Dunes and empty beaches on the National Seashore, lobster rolls and lighthouses. **2 hours**.', tags: ['Beach', 'Seafood'], price: 'about $550 for two' },
        { title: 'Montreal', url: 'https://www.mtl.org/en', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Montreal%2C_Quebec_skyline.jpg/500px-Montreal%2C_Quebec_skyline.jpg', description: 'Cobbled Old Montreal, bagels and the view from Mount Royal. **5 hours**; bring your passport.', tags: ['City', 'Food'], price: 'about $700 for two' },
        { title: 'White Mountains', url: 'https://www.fs.usda.gov/r09/whitemountain', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/White_Mountains_12_30_09_81.jpg/500px-White_Mountains_12_30_09_81.jpg', description: 'Waterfall hikes, the Kancamagus Highway and the cog railway up Mount Washington. **2½ hours**.', tags: ['Hiking', 'Scenic drives'], price: 'about $500 for two' },
      ],
    },
  },
  {
    id: 'recommendation',
    title: 'Recommendation',
    group: 'compare',
    use: 'One clear pick with its picture, price and why, the runners-up for other needs below it, and what to avoid.',
    keywords: 'recommendation best pick top choice which should i buy winner runner up alternatives avoid verdict suggestion',
    shape: `{
  title?: string               // what it is a pick for
  pick: { name: string, image?: image, why: md, price?: string, url?: url, rating?: number }   // rating out of 5
  alternatives?: { name: string, why: md, best_for?: string, price?: string, url?: url }[]
  avoid?: { name: string, why: md, url?: url }[]
}`,
    example: {
      title: 'Noise-cancelling headphones for long flights',
      pick: {
        name: 'Sony WH-1000XM6',
        image: 'https://www.zdnet.com/wp-content/uploads/sites/3/bcbcfb27-7128-4d42-9fe7-44083cd2a713.jpg',
        why: 'The best at shutting out engine drone, **30 hours** of battery with noise cancelling on, and it folds into a slim case that fits a seat pocket.',
        price: '$449',
        rating: 4.7,
        url: 'https://www.theguardian.com/technology/2025/jul/09/sony-wh-1000xm6-review-raising-the-bar-for-noise-cancelling-headphones',
      },
      alternatives: [
        { name: 'Bose QuietComfort Ultra', url: 'https://www.bose.com/p/headphones/bose-quietcomfort-ultra-headphones/QCUH-HEADPHONEARN.html', best_for: 'Comfort', why: 'Lighter on the head and nearly as quiet; the sound is a little less detailed.', price: '$449' },
        { name: 'Sennheiser Momentum 4', url: 'https://us.sennheiser-hearing.com/products/momentum-4-wireless-closedshop', best_for: 'Battery life', why: '**60 hours** on a charge: a week of travel without the cable.', price: '$379' },
        { name: 'Soundcore Space One', url: 'https://www.soundcore.com/products/space-one-a3035011', best_for: 'A tight budget', why: 'Good noise cancelling for under a quarter of the price; plasticky, but light.', price: '$99' },
      ],
      avoid: [{ name: 'Apple AirPods Max', url: 'https://www.apple.com/airpods-max/', why: 'Heavy at 385 g, and its case leaves the headband bare in a bag. Worth it only if everything else you own is Apple.' }],
    },
  },
  {
    id: 'ranking',
    title: 'Ranking',
    group: 'compare',
    use: 'A ranked list with rank numbers, pictures, value bars and how many places each moved since the last ranking. It can read its numbers from a spreadsheet or a data file.',
    keywords: 'ranking ranked top 10 list leaderboard league order best most chart positions standings movers places',
    shape: `{
  title?: string
  metric?: string              // what the value is: "Gold medals", "Visitors a year"
  unit?: string                // after each value ("km", "%")
  prefix?: string              // before each value ("$")
  items: {
    name: string
    value?: number             // drawn as a bar against the largest
    image?: image
    detail?: md
    change?: number            // places moved since last time: 2 up, -1 down, 0 the same
    tag?: string
    url?: url                  // its own page: its name links to it
  }[]                          // in rank order: the first is number 1
  note?: md                    // what it is based on; since when the changes are counted
}`,
    ref: {
      shape: `{
  title?: string
  metric?: string              // the value's label unless set
  from: { sheet: string, range?: string } | { file: string }
  items: { name: string, value?: string, detail?: string, image?: string, tag?: string, change?: string, url?: string }
                               // the column of each: value "sum(Quantity)" for each name, or a column as it is (an item a row)
  where?: string
  sort?: string                // highest value first unless set
  limit?: number               // how many (10 unless set; 100 at most)
  unit?: string, prefix?: string, note?: md
}`,
      example: { title: 'Best-selling products', from: { file: 'data/orders.csv' }, items: { name: 'Product', value: 'sum(Quantity)', detail: 'first(Category)' }, metric: 'Units sold', limit: 10 },
    },
    example: {
      title: 'Paris 2024: the medal table',
      metric: 'Gold medals',
      items: [
        { name: 'United States', url: 'https://en.wikipedia.org/wiki/United_States_at_the_2024_Summer_Olympics', value: 40, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Flag_of_the_United_States.svg/120px-Flag_of_the_United_States.svg.png', detail: '44 silver · 42 bronze · **126** in all', change: 0 },
        { name: 'China', url: 'https://en.wikipedia.org/wiki/China_at_the_2024_Summer_Olympics', value: 40, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Flag_of_the_People%27s_Republic_of_China.svg/120px-Flag_of_the_People%27s_Republic_of_China.svg.png', detail: '27 silver · 24 bronze · **91** in all', change: 0 },
        { name: 'Japan', url: 'https://en.wikipedia.org/wiki/Japan_at_the_2024_Summer_Olympics', value: 20, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Flag_of_Japan.svg/120px-Flag_of_Japan.svg.png', detail: '12 silver · 13 bronze · **45** in all', change: 0 },
        { name: 'Australia', url: 'https://en.wikipedia.org/wiki/Australia_at_the_2024_Summer_Olympics', value: 18, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b9/Flag_of_Australia.svg/120px-Flag_of_Australia.svg.png', detail: '19 silver · 16 bronze · **53** in all', change: 2 },
        { name: 'France', url: 'https://en.wikipedia.org/wiki/France_at_the_2024_Summer_Olympics', value: 16, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c3/Flag_of_France.svg/120px-Flag_of_France.svg.png', detail: '26 silver · 22 bronze · **64** in all', change: 3, tag: 'Host' },
        { name: 'Netherlands', url: 'https://en.wikipedia.org/wiki/Netherlands_at_the_2024_Summer_Olympics', value: 15, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/20/Flag_of_the_Netherlands.svg/120px-Flag_of_the_Netherlands.svg.png', detail: '7 silver · 12 bronze · **34** in all', change: 1 },
        { name: 'Great Britain', url: 'https://en.wikipedia.org/wiki/Great_Britain_at_the_2024_Summer_Olympics', value: 14, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/Flag_of_the_United_Kingdom_%283-5%29.svg/120px-Flag_of_the_United_Kingdom_%283-5%29.svg.png', detail: '22 silver · 29 bronze · **65** in all', change: -3 },
        { name: 'South Korea', url: 'https://en.wikipedia.org/wiki/South_Korea_at_the_2024_Summer_Olympics', value: 13, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/09/Flag_of_South_Korea.svg/120px-Flag_of_South_Korea.svg.png', detail: '9 silver · 10 bronze · **32** in all', change: 8 },
      ],
      note: 'Ranked by gold medals, then silver. Places moved since Tokyo 2020.',
    },
  },
  {
    id: 'scorecard',
    title: 'Scorecard',
    group: 'compare',
    use: 'A review’s scores: the overall score in a ring and a bar for each aspect, with a note on each and a verdict.',
    keywords: 'scorecard review rating score out of 10 grades aspects verdict assessment report card evaluation marks',
    shape: `{
  subject: string
  subtitle?: string
  image?: image
  url?: url                    // its own page: the subject links to it
  overall?: number             // the average of the aspects when left out
  max?: number                 // the top of the scale: 10 unless set
  aspects: { name: string, score: number, note?: string }[]
  verdict?: md
}`,
    example: {
      subject: 'Framework Laptop 13',
      url: 'https://frame.work/laptop13',
      subtitle: 'AMD Ryzen AI 7 350, 2025',
      image: 'https://img.frontdeskreview.com/products/framework-laptop-13-amd-ryzen-ai-300.jpg?v=74a80dae97',
      overall: 8.2,
      aspects: [
        { name: 'Repairability', score: 10, note: 'Every part has a QR code and a guide; one screwdriver opens it' },
        { name: 'Performance', score: 8.5, note: 'Fast for work, code and light photo editing' },
        { name: 'Keyboard', score: 8, note: 'Quiet and accurate, with 1.5 mm of travel' },
        { name: 'Display', score: 7.5, note: 'The 2.8K 120 Hz option is sharp; the base screen is dimmer' },
        { name: 'Battery', score: 7, note: 'About 9 hours of mixed work' },
        { name: 'Value', score: 7, note: 'Costs more than laptops you can’t upgrade' },
      ],
      verdict: 'The laptop to buy if you want to keep it for ten years: you swap the mainboard, not the whole machine. Others last longer on a charge for the money.',
    },
  },
  {
    id: 'versus',
    title: 'Versus',
    group: 'compare',
    use: 'Two things head to head, row by row, with mirrored bars where both sides are numbers, each row’s winner marked and a tally of wins.',
    keywords: 'versus vs head-to-head which is better face-off matchup duel compare two rivals',
    shape: `{
  left: { name: string, image?: image, subtitle?: string, url?: url }    // url: its own page, its name links to it
  right: { name: string, image?: image, subtitle?: string, url?: url }
  rows: {
    label: string
    left: md | number
    right: md | number
    winner?: "left" | "right" | "tie"    // the better side
    unit?: string                        // after numbers ("g", "GB")
    prefix?: string                      // before numbers ("$")
  }[]
  verdict?: md
}`,
    example: {
      left: { name: 'Nintendo Switch 2', url: 'https://www.nintendo.com/us/gaming-systems/switch-2/features/', subtitle: '2025 · 256 GB', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Nintendo_Switch_2_in_Handheld_Mode.png/500px-Nintendo_Switch_2_in_Handheld_Mode.png' },
      right: { name: 'Steam Deck OLED', url: 'https://store.steampowered.com/steamdeck', subtitle: '2023 · 512 GB', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Steam_Deck_OLED_framsida_hemsk%C3%A4rm.jpg/500px-Steam_Deck_OLED_framsida_hemsk%C3%A4rm.jpg' },
      rows: [
        { label: 'Price', left: 449, right: 549, prefix: '$', winner: 'left' },
        { label: 'Screen size', left: 7.9, right: 7.4, unit: '″', winner: 'left' },
        { label: 'Screen', left: '1080p LCD, 120 Hz', right: '800p OLED, 90 Hz', winner: 'right' },
        { label: 'Weight', left: 534, right: 640, unit: 'g', winner: 'left' },
        { label: 'Battery', left: '2 to 6½ hours', right: '3 to 12 hours', winner: 'right' },
        { label: 'Storage', left: 256, right: 512, unit: 'GB', winner: 'right' },
        { label: 'Games', left: 'Mario, Zelda and Pokémon, only here', right: 'Your Steam library and other PC games', winner: 'tie' },
        { label: 'On the TV', left: 'Dock in the box', right: 'Dock sold separately', winner: 'left' },
      ],
      verdict: 'Get the **Switch 2** for Nintendo’s games and playing on the TV; the **Steam Deck OLED** if your games are on Steam.',
    },
  },
  {
    id: 'quadrant',
    title: 'Quadrant chart',
    group: 'compare',
    use: 'Items placed on a 2×2 grid by two measures, such as effort and impact or cost and quality, with named quadrants and notes on hover.',
    keywords: 'quadrant 2x2 matrix effort impact priority magic quadrant cost quality urgent important scatter positioning',
    shape: `{
  title?: string
  x: { label: string, low?: string, high?: string }   // the axis across: its name and the words at each end
  y: { label: string, low?: string, high?: string }   // the axis up
  quadrants?: [string, string, string, string]        // their names: top left, top right, bottom left, bottom right
  items: { name: string, x: number, y: number, note?: string }[]   // x and y from 0 to 100; a name of a few words, the detail in its note
}`,
    example: {
      title: 'Ideas for the shop’s next quarter',
      x: { label: 'Effort', low: 'Low', high: 'High' },
      y: { label: 'Impact', low: 'Low', high: 'High' },
      quadrants: ['Quick wins', 'Big bets', 'Fill-ins', 'Money pits'],
      items: [
        { name: 'Saved carts', x: 22, y: 80, note: 'A week of work; a quarter of carts are left behind' },
        { name: 'One-click reorder', x: 36, y: 68, note: 'Coffee customers buy the same bag every month' },
        { name: 'Gift cards', x: 30, y: 42, note: 'Busy in December, quiet the rest of the year' },
        { name: 'Dark mode', x: 14, y: 16, note: 'Asked for twice; nice to have' },
        { name: 'Loyalty points', x: 64, y: 72, note: 'Raises repeat orders, but needs rules and a page of its own' },
        { name: 'Mobile app', x: 88, y: 58, note: 'Months of work; most customers already shop on their phones' },
        { name: 'New checkout', x: 80, y: 30, note: 'A big job, and the checkout already converts well' },
        { name: 'Live chat', x: 58, y: 22, note: 'Someone has to answer it all day' },
      ],
    },
  },
  {
    id: 'swot',
    title: 'SWOT analysis',
    group: 'compare',
    use: 'Strengths, weaknesses, opportunities and threats in a 2×2 grid, for a business, a plan, a product or a career move.',
    keywords: 'swot strengths weaknesses opportunities threats analysis strategy business plan assessment internal external',
    shape: `{
  subject?: string
  strengths: md[]
  weaknesses: md[]
  opportunities: md[]
  threats: md[]
  summary?: md                 // what follows from it, in a line or two
}`,
    example: {
      subject: 'Little Fig Bakery: adding online orders',
      strengths: ['A loyal neighbourhood following, rated 4.8 on Google', 'Sourdough sells out by 11 a.m. most days', 'The kitchen stands idle in the afternoons'],
      weaknesses: ['No website beyond an Instagram page', 'Two staff, both busy at the counter', 'Bread is best eaten the day it is baked'],
      opportunities: ['Pre-orders for pickup cut waste and queues', 'Office catering for the business park nearby', 'Holiday boxes, and a loaf every Saturday by subscription'],
      threats: ['Delivery apps take 25–30% of each order', 'A supermarket is opening an in-store bakery', 'Flour and butter prices are still rising'],
      summary: 'Start with **pre-orders for pickup** on the bakery’s own page: little cost, less waste, and no delivery app taking a cut.',
    },
  },
  {
    id: 'decision-tree',
    title: 'Decision tree',
    group: 'compare',
    use: 'A wizard or troubleshooter: one question at a time down to an answer, with the path so far as breadcrumbs, going back and starting over.',
    keywords: 'decision tree wizard troubleshoot troubleshooter flowchart diagnose guided questions yes no which one eligibility',
    shape: `{
  title?: string
  start?: string               // the id of the first node (the first in the list unless set)
  nodes: {
    id: string
    question?: md              // what to ask here
    note?: md                  // a hint under the question: where to look, what a word means
    options?: { label: string, next: string }[]   // the answers, each leading on to a node by its id
    result?: md                // an end: what it comes to (a node without options is an end)
    tone?: tone                // an end's colour: "good" (fixed, allowed), "warn", "bad", "info"
    image?: image
    links?: { label: string, url: url }[]
  }[]
}`,
    example: {
      title: 'Why won’t the Wi-Fi work?',
      nodes: [
        {
          id: 'start',
          question: 'What’s going wrong?',
          options: [
            { label: 'Nothing can get online', next: 'lights' },
            { label: 'One device can’t connect', next: 'one' },
            { label: 'Everything connects, but it’s slow', next: 'slow' },
          ],
        },
        {
          id: 'lights',
          question: 'Look at the router’s lights. What is the **internet** light doing?',
          note: 'It is usually marked with a globe, an @ or “WAN”.',
          options: [
            { label: 'Red, orange or off', next: 'restart' },
            { label: 'Steady green or white', next: 'cable' },
          ],
        },
        {
          id: 'cable',
          question: 'Can a computer plugged into the router **with a cable** get online?',
          options: [
            { label: 'Yes', next: 'radio' },
            { label: 'No, or I have no cable', next: 'restart' },
          ],
        },
        {
          id: 'restart',
          question: 'Turn the router off at the plug, wait **30 seconds**, turn it back on and give it two minutes. Can you get online now?',
          options: [
            { label: 'Yes', next: 'fixed' },
            { label: 'No', next: 'provider' },
          ],
        },
        { id: 'fixed', tone: 'good', result: '**Fixed.** The router had lost its connection, and a restart is how it gets one again. If it keeps happening, ask your provider to test the line.' },
        {
          id: 'provider',
          tone: 'bad',
          result: '**The fault is most likely on your provider’s side:** an outage nearby or a problem on the line. Check their status page, or call them with your account number and say you have already restarted the router.',
          links: [{ label: 'Outages reported near you', url: 'https://downdetector.com' }],
        },
        { id: 'radio', tone: 'warn', result: '**The line is fine; the router’s Wi-Fi isn’t.** Restart it, then check that Wi-Fi is switched on in its settings (some routers have a Wi-Fi button). If it still won’t show up, the router may need replacing.' },
        {
          id: 'one',
          question: 'Is your network’s name in that device’s list of Wi-Fi networks?',
          options: [
            { label: 'Yes, but it won’t join', next: 'forget' },
            { label: 'No, it isn’t listed', next: 'band' },
          ],
        },
        { id: 'forget', tone: 'info', result: '**Forget the network on that device**, then join again and type the password carefully: capitals count. Still no luck? Restart the device to clear a stuck connection.' },
        { id: 'band', tone: 'info', result: '**It may not see the router’s 5 GHz band, or it is too far away.** Move it closer, and make sure the 2.4 GHz band is on in the router’s settings: older phones, printers and smart plugs only use that one.' },
        {
          id: 'slow',
          question: 'Is it slow everywhere in the home, or only far from the router?',
          options: [
            { label: 'Everywhere', next: 'speed' },
            { label: 'Only far from it', next: 'reach' },
          ],
        },
        {
          id: 'speed',
          tone: 'info',
          result: '**Test the speed next to the router**, when nobody is streaming. Far below what you pay for? Restart the router, test again, then send your provider the results.',
          links: [{ label: 'Speed test', url: 'https://fast.com' }],
        },
        { id: 'reach', tone: 'info', result: '**Walls and floors weaken Wi-Fi.** Move the router somewhere central and high, away from the microwave, or add a mesh point halfway to the rooms where it is weak.' },
      ],
    },
  },
  {
    id: 'picker',
    title: 'Random picker',
    group: 'compare',
    use: 'Picks at random when the user sets it off: spins a wheel of options, weighted when asked, rolls dice, flips a coin or draws names.',
    keywords: 'random picker spin wheel dice roll coin flip draw names hat raffle giveaway lottery shuffle',
    shape: `{
  title?: string
  kind?: "wheel" | "dice" | "coin" | "draw"   // a wheel to spin unless set; "draw" picks names from a hat
  options?: (string | { label: string, weight?: number, note?: md })[]
  // what a wheel or a draw picks from; a coin's two sides (heads and tails unless set)
  // weight: how likely it is against the others (1 unless set)
  count?: number               // draw: how many to pick, all different (1 unless set); dice: how many dice (1 to 6)
  sides?: number               // dice: the sides of each die (6 unless set; 4, 8, 10, 12 and 20 work too)
}`,
    example: {
      title: 'Where’s Friday’s team lunch?',
      kind: 'wheel',
      options: [
        { label: 'Thai Basil', note: 'A 10-minute walk; the green curry is the one' },
        'Burrito Bar',
        { label: 'Sushi Go', weight: 2, note: 'Two votes this week, so twice the chance' },
        'Pizza Napoli',
        { label: 'Pho Saigon', note: 'Big tables: room for all eight of us' },
        { label: 'Falafel Corner', note: 'The cheapest, about $11 a head' },
      ],
    },
  },
  {
    id: 'venn',
    title: 'Venn diagram',
    group: 'compare',
    use: 'Two or three overlapping circles of what sets share and what is theirs alone; hovering or tapping a region highlights it and lists its items.',
    keywords: 'venn diagram overlap overlapping circles sets in common shared both intersection similarities differences',
    shape: `{
  title?: string
  sets: { name: string, items?: md[] }[]   // 2 or 3 circles; items: what is in this set and no other
  overlaps?: {
    sets: number[]             // the sets that meet there, by index from 0: [0, 1], or [0, 1, 2] for the middle
    label?: string             // a name for the overlap
    items?: md[]               // what is in these sets and not in the others
  }[]
  note?: md
}`,
    example: {
      title: 'Three diets that are good for the heart and the brain',
      sets: [
        { name: 'Mediterranean', items: ['Fish or seafood twice a week', 'Meals made to share, slowly'] },
        { name: 'DASH', items: ['Low-fat dairy two or three times a day', 'Under 2,300 mg of sodium a day'] },
        { name: 'MIND', items: ['Berries at least twice a week', 'Leafy greens six days a week'] },
      ],
      overlaps: [
        { sets: [0, 1], items: ['Fruit of every kind, every day'] },
        { sets: [0, 2], items: ['Olive oil as the main fat', 'A glass of wine at most (optional)'] },
        { sets: [1, 2], items: ['Little butter or full-fat cheese'] },
        { sets: [0, 1, 2], label: 'All three', items: ['Vegetables and whole grains', 'Beans and nuts', 'Little red meat or sweets'] },
      ],
      note: 'MIND was put together from the other two, for the brain, at Rush University in 2015.',
    },
  },
  {
    id: 'form',
    title: 'Form to fill in',
    group: 'compare',
    use: 'Several questions the user answers in place before you help: text, numbers with units, one or many choices, yes or no, scales, dates, ranking. Send my answers replies in one message.',
    keywords: 'form questionnaire clarifying details intake survey preferences requirements need to know from you',
    shape: `{
  title?: string
  intro?: md                    // why you ask, in a line
  questions: {
    question: string
    type?: "text" | "long" | "number" | "choice" | "multi" | "yesno" | "scale" | "date" | "rank"   // text unless said; choice when it has options
    required?: boolean          // marked, and needed before sending
    hint?: md
    options?: (string | { label: string, note?: string })[]   // choice, multi, rank (rank: first as you would put them)
    other?: boolean             // choice, multi: with a box for another answer
    unit?: string               // number: "km", "€", "people"
    min?: number                // number; scale: 1 unless given (0 for a 0–10 scale)
    max?: number                // number; scale: 5 unless given
    ends?: string[]             // scale: what the lowest and the highest mean
    placeholder?: string        // text, long, number
    value?: string | number | boolean | string[]   // a suggested answer, filled in for them
  }[]                           // 2 to 12
}`,
    example: {
      title: 'A few things before I plan your running schedule',
      intro: 'Your answers set the weekly distance, the long run and the rest days.',
      questions: [
        { question: 'Which race are you training for?', type: 'choice', required: true, options: ['5 km', '10 km', 'Half marathon', 'Marathon'], other: true },
        { question: 'When is it?', type: 'date', required: true },
        { question: 'How far do you run in a normal week now?', type: 'number', required: true, unit: 'km', min: 0, max: 300, placeholder: '20' },
        { question: 'Which days can you run?', type: 'multi', options: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], value: ['Tuesday', 'Thursday', 'Saturday'] },
        { question: 'How hard did your last long run feel?', type: 'scale', min: 1, max: 5, ends: ['Easy', 'All I had'] },
        { question: 'Do you have any injury I should plan around?', type: 'yesno' },
        { question: 'Put what matters most first', type: 'rank', options: ['Finishing comfortably', 'A faster time', 'Staying injury free', 'Short weekday sessions'] },
        { question: 'Anything else?', type: 'long', placeholder: 'Past races, a time you hope for, holidays on the way…' },
      ],
    },
  },
  {
    id: 'argument-map',
    title: 'Argument map',
    group: 'compare',
    use: 'A claim with reasons for and against it, each with its own supporting or opposing points: strength marked, sources linked, branches that fold, and a verdict. For debates and evidence.',
    keywords: 'argument debate claim reasons for against objections counterarguments rebuttal evidence logic reasoning thesis',
    shape: `{
  claim: md
  context?: md                   // a line on what is meant
  reasons: Reason[]              // for and against the claim
  verdict?: md                   // where it comes out, in a line
  leaning?: "for" | "against" | "mixed"
}
Reason = {
  text: md
  side: "for" | "against"        // for or against what it hangs under
  strength?: number              // 1 weak, 2 fair, 3 strong
  detail?: md                    // shown under it
  sources?: { title: string, url?: url }[]
  points?: Reason[]              // what supports or opposes this reason; two or three levels in all
}`,
    example: {
      claim: 'Cities should make public transport free to ride',
      context: 'Abolishing fares on buses, trams and metro for everyone, paid for from public budgets.',
      reasons: [
        {
          side: 'for', strength: 2, text: 'More people ride',
          sources: [{ title: 'Cats, Susilo & Reimal: Tallinn (TU Delft)', url: 'https://repository.tudelft.nl/record/uuid:771e9e18-f8e3-44fb-9fbc-0d09e7bd41ec' }],
          detail: 'Public transport use in Tallinn rose **14%** within about a year of dropping fares.',
          points: [
            { side: 'for', strength: 2, text: 'In Kansas City, 17% of surveyed riders started taking the bus because it became free, and almost 40% of earlier riders rode more.', sources: [{ title: 'University of Kansas study', url: 'https://news.ku.edu/news/article/study-finds-kansas-city-fare-free-bus-policy-attracted-new-riders-increased-overall-use' }] },
            { side: 'against', strength: 2, text: 'Tallinn’s rise was well below earlier studies, as service was already good and fares low.', sources: [{ title: 'Cats, Susilo & Reimal', url: 'https://repository.tudelft.nl/record/uuid:771e9e18-f8e3-44fb-9fbc-0d09e7bd41ec' }] },
          ],
        },
        {
          side: 'for', strength: 3, text: 'It helps people who have the fewest ways to get around',
          detail: 'The Tallinn study found evidence that low-income residents became more mobile.',
          points: [
            { side: 'for', strength: 2, text: 'Kansas City’s new riders without a car made about five more trips a week than new riders who had one.', sources: [{ title: 'University of Kansas study', url: 'https://news.ku.edu/news/article/study-finds-kansas-city-fare-free-bus-policy-attracted-new-riders-increased-overall-use' }] },
          ],
        },
        {
          side: 'against', strength: 3, text: 'It hardly gets people out of their cars',
          detail: 'New riders tend to be people who would have walked, cycled or stayed home.',
          sources: [{ title: 'The Conversation: what researchers found', url: 'https://theconversation.com/would-you-ditch-your-car-if-public-transport-was-free-heres-what-researchers-have-found-133001' }],
          points: [
            {
              side: 'for', strength: 2, text: 'Three years on in Tallinn, the car’s share of trips had slipped only from 31% to 28%, and walking from 12% to 7%.',
              sources: [{ title: 'The Conversation', url: 'https://theconversation.com/would-you-ditch-your-car-if-public-transport-was-free-heres-what-researchers-have-found-133001' }],
            },
            { side: 'against', strength: 1, text: 'With dearer parking, congestion charges or fuel taxes beside it, free fares can lower car use more.' },
          ],
        },
        {
          side: 'against', strength: 2, text: 'The money would do more as better service',
          points: [
            { side: 'for', strength: 2, text: 'How well free fares work depends on service that is already clean and reliable.' },
            { side: 'against', strength: 1, text: 'Where fares cover only a small part of the costs, little income is given up.' },
          ],
        },
      ],
      verdict: '**Worth weighing as a social policy**; on its own it is a weak answer to traffic.',
      leaning: 'mixed',
    },
  },
  {
    id: 'tier-list',
    title: 'Tier list',
    group: 'compare',
    use: 'Items sorted into tiers (S to D, or your own labels and colours), each with its reason on a tap. The user moves items between tiers (tap, then a tier; drag on a computer) and sends their own tier list back. Not a numbered order (ranking).',
    keywords: 'tier list tiers S A B C D rank grade sort bucket must should could drag my own',
    shape: `{
  title?: string
  tiers?: (string | { label: string, color?: tone | string })[]   // best first; S, A, B, C, D unless given. color: a tone word or a #hex colour
  items: {
    name: string
    tier: string                // one of the tier labels; leave it out (or use a label that is not a tier) to put the item in "Not sorted" for the user to place
    note?: md                   // why it is there: shown on a tap
    image?: image
    url?: url
  }[]
  note?: md
}`,
    example: {
      title: 'Houseplants for a first-time owner',
      items: [
        { name: 'Snake plant', tier: 'S', note: 'Survives low light, missed waterings and a cold windowsill. Water it once a month and forget it.' },
        { name: 'Pothos', tier: 'S', note: 'Grows in almost any light and droops loudly when thirsty, so you always know when to water.' },
        { name: 'ZZ plant', tier: 'A', note: 'Stores water in its roots and shrugs off neglect. Slow to grow, and toxic to pets.' },
        { name: 'Spider plant', tier: 'A', note: 'Easy and safe for cats and dogs; brown tips mean the tap water has too much fluoride.' },
        { name: 'Monstera', tier: 'B', note: 'Forgiving, but wants bright indirect light and space to spread.' },
        { name: 'Peace lily', tier: 'B', note: 'Tells you when it is thirsty, but sulks in dry air and is toxic to pets.' },
        { name: 'Fiddle-leaf fig', tier: 'C', note: 'Drops leaves if it is moved, overwatered or left in a draught. Rewarding, not easy.' },
        { name: 'Orchid', tier: 'C', note: 'Reflowering needs the right light and a cool night; most people keep it only for the first bloom.' },
        { name: 'Calathea', tier: 'D', note: 'Wants humid air, soft water and steady light. Its leaves crisp the moment any of them slips.' },
        { name: 'Maidenhair fern', tier: 'D', note: 'Dries out in a day and never recovers well. For experienced owners with a humid bathroom.' },
      ],
      note: 'Ranked by how much neglect each one forgives in a normal flat.',
    },
  },
  {
    id: 'this-or-that',
    title: 'This or that',
    group: 'compare',
    use: 'Finds the user’s favourite among 3 to 16 options by asking them to pick one of two at a time, in few picks, with progress and undo; their ranking at the end can be sent back. For names, designs, logos, holiday spots.',
    keywords: 'this or that pick favourite duel head to head tournament choose between two names logos prefer',
    shape: `{
  title?: string                // "Pick a name for the roastery"
  options: (string | {
    name: string
    note?: md                   // a line under the name
    image?: image
    url?: url                   // its own page: its name links to it in the ranking
  })[]                          // 3 to 16
  note?: md
}`,
    example: {
      title: 'A name for the roastery',
      options: [
        { name: 'Ember & Bean', note: 'Warm and a little old-fashioned; says roasting' },
        { name: 'Northlight Coffee', note: 'Calm, Nordic, easy to say on the phone' },
        { name: 'Slow Pour', note: 'Says what you do at the counter, not what you sell' },
        { name: 'Third Crack', note: 'Coffee-nerd joke about the roast; strangers will not get it' },
        { name: 'Small Hours', note: 'Late nights and early mornings; works for a bar later' },
        { name: 'Harbour Roast', note: 'Local and plain; the shop is by the harbour' },
      ],
    },
  },
  {
    id: 'spectrum',
    title: 'Spectrum',
    group: 'compare',
    use: 'Things placed along a line between two named ends (mild ↔ hot, formal ↔ casual), or on several such lines, one per aspect. A tap lights a thing on every line with its note. Not log magnitudes (scale) or two axes (quadrant).',
    keywords: 'spectrum continuum between two ends slider along a line mild hot formal casual budget luxury aspects',
    shape: `{
  title?: string
  low?: string                  // one line: the word at its left end ("Mild")
  high?: string                 // ... and at its right end ("Fiery")
  min?: number                  // the values at the two ends: 0 and 100 unless set
  max?: number
  axes?: { name?: string, low: string, high: string, min?: number, max?: number }[]   // several lines, one for each aspect (instead of low and high)
  items: {
    name: string                // a few words
    value?: number              // its place on the one line
    values?: number[]           // its place on each of the axes, in their order (leave a place empty with null)
    note?: md                   // shown on a tap
    image?: image
    url?: url
  }[]
  note?: md
}`,
    example: {
      title: 'Seven curries, by heat and richness',
      axes: [
        { name: 'Heat', low: 'Mild', high: 'Fiery' },
        { name: 'Richness', low: 'Light', high: 'Creamy' },
      ],
      items: [
        { name: 'Korma', values: [8, 92], note: 'Cream, ground almonds and almost no chilli: the gentlest of the lot.' },
        { name: 'Tikka masala', values: [28, 82], note: 'Tomato and cream, with a little warmth from the spices.' },
        { name: 'Dal', values: [15, 38], note: 'Lentils with turmeric and cumin; light, and comforting.' },
        { name: 'Saag', values: [22, 55], note: 'Spinach and a little cream, with gentle heat.' },
        { name: 'Jalfrezi', values: [62, 30], note: 'Fresh green chillies and peppers in a thick, dry sauce.' },
        { name: 'Madras', values: [68, 45], note: 'A red, tangy sauce with a steady burn.' },
        { name: 'Vindaloo', values: [94, 40], note: 'Vinegar, garlic and a lot of chilli. Order a lassi.' },
      ],
    },
  },
  {
    id: 'brainstorm',
    title: 'Brainstorm board',
    group: 'compare',
    use: 'Ideas as sticky notes in colour-coded clusters, each with a title, short note and tags. The user stars ideas (kept), filters a cluster and sends the starred ones back to develop. Not alternatives to one text (variants).',
    keywords: 'brainstorm board ideas sticky notes clusters themes feature ideas tags star shortlist affinity',
    shape: `{
  title?: string
  topic?: string
  clusters?: (string | { name: string, ideas?: Idea[] })[]   // the themes, in order; their notes get the cluster's colour
  ideas?: Idea[]                                             // each names its cluster, or sits in a cluster above
  note?: md
}
Idea = {
  title: string                 // a few words
  note?: md                     // one or two lines: what it is and why
  tags?: string[]
  cluster?: string              // one of the clusters (or a new one)
  url?: url
}`,
    example: {
      title: 'Ideas for a habit-tracking app',
      topic: 'What would keep people coming back after the first month?',
      clusters: ['Motivation', 'Social', 'Insight'],
      ideas: [
        { title: 'Streak savers', note: 'One free "freeze" a month, so a sick day does not erase 40 days.', tags: ['retention', 'small'], cluster: 'Motivation' },
        { title: 'Tiny first step', note: 'Offer a two-minute version of every habit for the days that go badly.', tags: ['onboarding'], cluster: 'Motivation' },
        { title: 'Weekly reflection', note: 'A Sunday prompt: what helped, what got in the way, what to change.', tags: ['habit loop'], cluster: 'Motivation' },
        { title: 'Accountability partner', note: 'Pair two people who see only each other’s streaks, not the details.', tags: ['social', 'privacy'], cluster: 'Social' },
        { title: 'Shared challenges', note: 'A group runs one habit for 30 days with a simple leaderboard of days kept.', tags: ['community'], cluster: 'Social' },
        { title: 'Best days of the week', note: 'Show which weekdays a habit usually fails, then suggest a better time.', tags: ['analytics'], cluster: 'Insight' },
        { title: 'Mood next to habits', note: 'A one-tap mood check, charted against the habits done that day.', tags: ['analytics', 'wellbeing'], cluster: 'Insight' },
        { title: 'Year in review', note: 'A shareable summary of the longest streaks and the habits that stuck.', tags: ['shareable'], cluster: 'Insight' },
      ],
    },
  },
];
