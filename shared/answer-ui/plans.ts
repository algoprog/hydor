// Answer UIs for time and plans: timelines, agendas, calendars, roadmaps, steps, checklists, countdowns, boards, status.
import type { AnswerUiSpec } from './types.ts';

export const PLANS: AnswerUiSpec[] = [
  {
    id: 'timeline',
    title: 'Timeline',
    group: 'plans',
    use: 'Events in order down a line, dated as written (years, BCE years, full dates), with text, pictures and tags: histories, lives, project milestones.',
    keywords: 'timeline history chronology events dates milestones biography life story era sequence what happened when',
    shape: `{
  title?: string
  events: {
    date: string               // as it should read: "447 BCE", "1687", "20 June 2009"
    title: string
    text?: md
    image?: image
    tag?: string
    tone?: tone                // the dot's colour
    url?: url                  // where to read more: its title links to it
  }[]                          // in order
}`,
    example: {
      title: 'The Acropolis through 3,000 years',
      events: [
        { date: 'c. 1250 BCE', title: 'A Mycenaean citadel', text: 'Cyclopean walls ring the rock, with a palace on its top.', tag: 'Bronze Age' },
        { date: '480 BCE', title: 'The Persians burn it', text: 'Xerxes’ army sacks the old temples; the Athenians later bury the broken statues.', tone: 'bad' },
        { date: '447–432 BCE', title: 'The Parthenon is built', url: 'https://en.wikipedia.org/wiki/Parthenon', text: 'Under Pericles, Ictinus and Callicrates build it and Phidias oversees its sculptures.', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/The_Parthenon_in_Athens.jpg/500px-The_Parthenon_in_Athens.jpg', tag: 'Classical', tone: 'good' },
        { date: '1458', title: 'The Ottomans take the rock', text: 'The Parthenon becomes a mosque, with a minaret in its corner.' },
        { date: '26 September 1687', title: 'The great explosion', text: 'A Venetian shell ignites Ottoman gunpowder stored in the Parthenon and blows out its middle.', tone: 'bad' },
        { date: '1801–1812', title: 'Elgin takes the marbles', url: 'https://en.wikipedia.org/wiki/Elgin_Marbles', text: 'About half the surviving sculptures are shipped to Britain; they are in the British Museum today.', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/Elgin-marbles-jan-2024.jpg/500px-Elgin-marbles-jan-2024.jpg' },
        { date: '20 June 2009', title: 'The Acropolis Museum opens', url: 'https://en.wikipedia.org/wiki/Acropolis_Museum', text: 'Its top floor shows the frieze facing the temple, with gaps left for what is in London.', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Acropolis_and_Acropolis_Museum.jpg/500px-Acropolis_and_Acropolis_Museum.jpg', tone: 'info' },
      ],
    },
  },
  {
    id: 'agenda',
    title: 'Agenda',
    group: 'plans',
    use: 'A day’s schedule in time order, with places, people and free time between, a line at the time now on the day, and a calendar file.',
    keywords: 'agenda schedule day plan timetable program programme meetings conference event sessions today ics calendar',
    shape: `{
  title?: string
  date?: date                  // the day: a line marks the time now when it is today
  items: {
    start: time
    end?: time
    title: string
    place?: string
    who?: string               // "Dana Lee", "Everyone"
    tag?: string
    tone?: tone
  }[]
}`,
    example: {
      title: 'Hackathon, day two',
      date: '2026-11-07',
      items: [
        { start: '08:30', end: '09:00', title: 'Breakfast and check-in', place: 'Atrium', tag: 'Food' },
        { start: '09:00', end: '09:30', title: 'Kick-off: the challenges', place: 'Main hall', who: 'The organisers', tone: 'accent' },
        { start: '09:30', end: '12:30', title: 'Hacking, round one', place: 'Rooms 101–104' },
        { start: '12:30', end: '13:30', title: 'Lunch', place: 'Atrium', tag: 'Food' },
        { start: '13:30', end: '14:00', title: 'Workshop: a demo in five minutes', place: 'Main hall', who: 'Dana Lee', tag: 'Talk', tone: 'info' },
        { start: '14:00', end: '17:00', title: 'Hacking, round two', place: 'Rooms 101–104' },
        { start: '17:30', end: '19:00', title: 'Demos and judging', place: 'Main hall', who: 'All teams', tone: 'warn' },
        { start: '19:00', end: '20:30', title: 'Prizes and dinner', place: 'Roof terrace', tag: 'Food', tone: 'good' },
      ],
    },
  },
  {
    id: 'calendar',
    title: 'Calendar',
    group: 'plans',
    use: 'Events on a month grid, one for each month they span, today marked, with the events listed under it and a calendar file to save.',
    keywords: 'calendar month view events dates holidays deadlines trips schedule month at a glance planner ics',
    shape: `{
  title?: string
  month?: string               // "YYYY-MM": the first month shown; the first event's unless set
  events: {
    date: date
    end?: date                 // the last day, for an event of several days
    title: string
    tone?: tone
  }[]
}`,
    example: {
      title: 'The rest of the year',
      month: '2026-11',
      events: [
        { date: '2026-11-11', title: 'Veterans Day: no school', tone: 'info' },
        { date: '2026-11-13', title: 'Paper reviews due', tone: 'warn' },
        { date: '2026-11-19', end: '2026-11-24', title: 'Athens trip', tone: 'accent' },
        { date: '2026-11-26', title: 'Thanksgiving', tone: 'good' },
        { date: '2026-12-04', title: 'Grant deadline', tone: 'bad' },
        { date: '2026-12-12', title: 'Lab holiday party' },
        { date: '2026-12-21', end: '2026-12-31', title: 'Office closed', tone: 'info' },
      ],
    },
  },
  {
    id: 'roadmap',
    title: 'Roadmap',
    group: 'plans',
    use: 'A plan in phases, each with when it happens, its status (done, active, next, later) and its items, with what is done ticked.',
    keywords: 'roadmap plan phases milestones product roadmap project plan stages quarters release plan progress what is next',
    shape: `{
  title?: string
  phases: {
    name: string
    when?: string              // "Q1 2027", "Oct–Dec"
    status?: "done" | "active" | "next" | "later"
    items: (md | { text: md, done?: boolean })[]
  }[]
}`,
    example: {
      title: 'Mobile app roadmap',
      phases: [
        { name: 'Research', when: 'Aug–Sep 2026', status: 'done', items: [{ text: 'Interview 20 users', done: true }, { text: 'Map the main journeys', done: true }, { text: 'Choose React Native', done: true }] },
        { name: 'Beta', when: 'Oct–Dec 2026', status: 'active', items: [{ text: 'Sign-in and sync', done: true }, { text: 'Offline mode', done: true }, { text: 'Push notifications', done: false }, { text: 'TestFlight beta with 200 users', done: false }] },
        { name: 'Launch', when: 'Q1 2027', status: 'next', items: ['App Store and Google Play listings', 'Onboarding and in-app help', 'Launch post and press kit'] },
        { name: 'Grow', when: 'From Q2 2027', status: 'later', items: ['Home-screen widgets', 'Shared spaces for teams', 'Ten more languages'] },
      ],
    },
  },
  {
    id: 'steps',
    title: 'Step-by-step guide',
    group: 'plans',
    use: 'A numbered how-to to follow and tick off, with progress, the time it takes, difficulty and tools, and code, tips and warnings in its steps.',
    keywords: 'how to steps guide instructions tutorial walkthrough set up install procedure diy step by step method',
    shape: `{
  title?: string
  intro?: md
  time?: string                // "10 min"
  difficulty?: string          // "Easy"
  tools?: string[]             // what you need
  steps: {
    title: string
    text?: md
    image?: image
    code?: string              // shown as code, with a copy button
    lang?: string              // the code's language: "bash"
    tip?: md
    warning?: md
  }[]
}`,
    example: {
      title: 'Connect to GitHub with an SSH key',
      intro: 'Push and pull without typing a password: make a key on your computer and give GitHub its public half.',
      time: '10 min',
      difficulty: 'Easy',
      tools: ['A terminal', 'A GitHub account'],
      steps: [
        { title: 'Make a key', text: 'Use your GitHub email. Press Enter to keep the usual file, then choose a passphrase.', code: 'ssh-keygen -t ed25519 -C "you@example.com"', lang: 'bash' },
        { title: 'Add it to the SSH agent', text: 'So you type the passphrase once a session, not on every push.', code: 'eval "$(ssh-agent -s)"\nssh-add ~/.ssh/id_ed25519', lang: 'bash' },
        { title: 'Copy the public key', code: 'cat ~/.ssh/id_ed25519.pub', lang: 'bash', warning: 'Copy the file ending in **.pub** only: the other one is your private key, never to be shared.' },
        { title: 'Add it on GitHub', text: 'Open **Settings → SSH and GPG keys → New SSH key**, name it after this computer, paste the key and save.' },
        { title: 'Test the connection', code: 'ssh -T git@github.com', lang: 'bash', tip: 'The first time, type **yes** to trust GitHub. “Hi *username*! You’ve successfully authenticated” means it works.' },
        { title: 'Switch a repository to SSH', text: 'For one you cloned over HTTPS:', code: 'git remote set-url origin git@github.com:USER/REPO.git', lang: 'bash' },
      ],
    },
  },
  {
    id: 'checklist',
    title: 'Checklist',
    group: 'plans',
    use: 'Things to tick off, in groups, with a progress bar: the ticks stay when the conversation is opened again, and the list copies as text.',
    keywords: 'checklist todo to-do list tasks packing tick off before you go preparation items done',
    shape: `{
  title?: string
  groups?: { name: string, items: Item[] }[]
  items?: Item[]               // a list without groups
}
Item = md | { text: md, note?: string, done?: boolean }   // done: ticked to begin with`,
    example: {
      title: 'Packing for Athens in late November',
      groups: [
        { name: 'Documents', items: [{ text: 'Passport', done: true }, { text: 'Boarding passes', note: 'In the airline’s app' }, 'Travel insurance details', 'A little cash in euros'] },
        { name: 'Clothes', items: ['Light rain jacket', 'A warm sweater for the evenings', { text: 'Comfortable walking shoes', note: 'The marble on the Acropolis is slippery' }, 'Five days of clothes'] },
        { name: 'Toiletries', items: ['Toothbrush and toothpaste', 'Sunscreen', 'Medicines'] },
        { name: 'Gadgets', items: [{ text: 'Phone charger', done: true }, 'Plug adapter (type C or F)', 'Power bank'] },
      ],
    },
  },
  {
    id: 'countdown',
    title: 'Countdown',
    group: 'plans',
    use: 'The days, hours, minutes and seconds left until a moment, ticking live, with a picture and a note; once it comes, it says so.',
    keywords: 'countdown timer how long until days left event launch deadline birthday new year release date',
    shape: `{
  title: string
  to: datetime                 // local time; with Z or an offset (+03:00) for a time zone's
  image?: image
  note?: md
}`,
    example: {
      title: 'Total solar eclipse over Luxor',
      to: '2027-08-02T13:02+03:00',
      image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Total_Solar_Eclipse_8-21-17.jpg/960px-Total_Solar_Eclipse_8-21-17.jpg',
      note: 'About **6 min 20 s** of totality at Luxor with the Sun 82° high: the longest total eclipse seen from land between 1991 and 2114.',
    },
  },
  {
    id: 'kanban',
    title: 'Kanban board',
    group: 'plans',
    use: 'Cards in columns side by side (to do, doing, done…) with tags, people and due dates, late ones marked; the columns scroll sideways.',
    keywords: 'kanban board columns cards tasks to do in progress done project status workflow backlog sprint trello',
    shape: `{
  title?: string
  columns: {
    name: string
    tone?: tone
    cards: { title: string, text?: md, tag?: string, who?: string, due?: date }[]
  }[]                          // in order, the last for what is done
}`,
    example: {
      title: 'Website relaunch',
      columns: [
        { name: 'To do', cards: [{ title: 'Write the pricing page', tag: 'Content', who: 'Maya Chen', due: '2026-11-13' }, { title: 'Redirects from the old addresses', tag: 'Dev', who: 'Leo Park' }, { title: 'Cookie banner wording', tag: 'Legal', due: '2026-11-18' }] },
        { name: 'In progress', tone: 'info', cards: [{ title: 'New home page', text: 'Hero, three features, quotes from customers.', tag: 'Design', who: 'Sara Ruiz', due: '2026-11-10' }, { title: 'Move the blog', text: '**212 of 340** posts moved.', tag: 'Dev', who: 'Leo Park' }] },
        { name: 'Review', tone: 'warn', cards: [{ title: 'About us page', tag: 'Content', who: 'Maya Chen', due: '2026-11-06' }, { title: 'Accessibility pass', text: 'Contrast fixed; keyboard focus still to do.', tag: 'QA', who: 'Ana Silva' }] },
        { name: 'Done', tone: 'good', cards: [{ title: 'Brand colours and type', tag: 'Design', who: 'Sara Ruiz' }, { title: 'Choose the CMS', tag: 'Dev', who: 'Leo Park' }, { title: 'Domain and hosting', tag: 'Ops' }] },
      ],
    },
  },
  {
    id: 'status',
    title: 'Status board',
    group: 'plans',
    use: 'How each part of something stands (services, a project’s parts): a status in colour, details, figures, when checked, an overall verdict and progress.',
    keywords: 'status board health uptime services outage project report on track at risk blocked dashboard progress',
    shape: `{
  title?: string
  overall?: { label: string, tone: tone }
  items: {
    name: string
    status: string             // "ok", "degraded", "down", "on track", "at risk", "blocked", "done"…
    detail?: md
    value?: string             // a figure: "99.98%", "38 of 45"
    updated?: string           // "10 min ago"
  }[]
  progress?: number            // 0 to 100: how far the whole has come
}`,
    example: {
      title: 'Kitchen renovation, 7 November',
      overall: { label: 'At risk: the finish moves to early December', tone: 'warn' },
      progress: 60,
      items: [
        { name: 'Demolition', status: 'done', updated: '19 Oct' },
        { name: 'Plumbing', status: 'done', detail: 'New supply lines and the dishwasher drain are in.', updated: '30 Oct' },
        { name: 'Electrical', status: 'on track', detail: 'Inspection booked for **Tuesday 10 Nov**.', value: '80%', updated: 'Today' },
        { name: 'Cabinets', status: 'at risk', detail: 'Delivery moved from 12 to 19 November.', value: '1 week late', updated: 'Yesterday' },
        { name: 'Countertops', status: 'blocked', detail: 'Cannot be measured until the cabinets are in.', updated: 'Yesterday' },
        { name: 'Budget', status: 'on track', value: '€18,400 of €21,000', updated: '5 Nov' },
      ],
    },
  },
  {
    id: 'go-no-go',
    title: 'Go or no-go',
    group: 'plans',
    use: 'A verdict on whether to go ahead (a drone flight, stargazing, a hike, a launch), each condition checked with its value and status.',
    keywords: 'go no-go decision conditions safe to fly hike stargazing weather check launch readiness verdict criteria',
    shape: `{
  title: string
  verdict: "go" | "caution" | "no-go"
  summary?: md
  checks: {
    name: string
    value?: string             // what it is: "12 km/h", "5%"
    status: "go" | "caution" | "no-go"
    note?: md
  }[]
}`,
    example: {
      title: 'Stargazing at Cherry Springs tonight',
      verdict: 'go',
      summary: 'A clear, moonless night, the best in weeks. Dress for frost, and expect dew after midnight.',
      checks: [
        { name: 'Cloud cover', value: '5%', status: 'go', note: 'Clear from dusk until dawn.' },
        { name: 'Moon', value: '4% crescent, rises 4:40', status: 'go', note: 'No moonlight all evening.' },
        { name: 'Transparency', value: 'Above average', status: 'go' },
        { name: 'Seeing', value: '3 of 5', status: 'caution', note: 'Fine for galaxies; planets will shimmer at high power.' },
        { name: 'Wind', value: '6 km/h', status: 'go' },
        { name: 'Dew', value: 'Dew point −2 °C, air −1 °C', status: 'caution', note: 'Frost on the optics after midnight: bring a dew heater or hand warmers.' },
        { name: 'Temperature', value: '−1 °C by 22:00', status: 'caution', note: 'Layers, a hat and a hot drink.' },
      ],
    },
  },
  {
    id: 'week',
    title: 'Week timetable',
    group: 'plans',
    use: 'A weekly timetable (classes, shifts, a study or training week): blocks on a grid of days and hours, clashes side by side, a line at the time now, details on a tap.',
    keywords: 'weekly timetable class schedule lessons lectures shifts rota study plan training routine school university semester',
    shape: `{
  title?: string
  days?: string[]              // the columns' names: Mon to Sun unless set
  start?: time                 // where the grid begins: the earliest block's hour unless set
  end?: time                   // where it ends: the latest block's end unless set
  blocks: {
    day: number | string       // its column: 0 for the first, or the column's name ("Tue")
    start: time
    end: time
    title: string              // blocks with the same title share a colour
    place?: string
    tone?: tone                // a colour of its own: a clash, a deadline
    note?: md                  // shown when the block is tapped
  }[]
}`,
    example: {
      title: 'Autumn term: classes and café shifts',
      blocks: [
        { day: 0, start: '09:00', end: '10:30', title: 'Calculus II', place: 'Hasbrouck 20' },
        { day: 0, start: '11:00', end: '12:15', title: 'Intro to Programming', place: 'ILC S131' },
        { day: 0, start: '14:30', end: '16:00', title: 'Linear Algebra', place: 'Lederle 1634' },
        { day: 1, start: '10:00', end: '11:15', title: 'Physics I', place: 'Hasbrouck 134' },
        { day: 1, start: '13:00', end: '16:00', title: 'Physics lab', place: 'Hasbrouck 109', note: 'Bring the lab notebook and goggles; the report is due a week later.' },
        { day: 2, start: '09:00', end: '10:30', title: 'Calculus II', place: 'Hasbrouck 20' },
        { day: 2, start: '11:00', end: '12:15', title: 'Intro to Programming', place: 'ILC S131' },
        { day: 2, start: '14:30', end: '16:00', title: 'Linear Algebra', place: 'Lederle 1634' },
        { day: 3, start: '10:00', end: '11:15', title: 'Physics I', place: 'Hasbrouck 134' },
        { day: 3, start: '11:00', end: '12:00', title: 'Calculus tutorial', place: 'LGRT 141', tone: 'warn', note: '**Clash** with Physics I: leave 15 minutes early, or move to the 13:00 tutorial.' },
        { day: 3, start: '13:00', end: '14:30', title: 'Programming lab', place: 'ILC N151' },
        { day: 4, start: '09:00', end: '10:30', title: 'Calculus II', place: 'Hasbrouck 20' },
        { day: 4, start: '11:00', end: '12:15', title: 'Intro to Programming', place: 'ILC S131' },
        { day: 5, start: '11:00', end: '17:00', title: 'Café shift', place: 'Blue Wall café', note: 'A half-hour break at 14:00.' },
        { day: 6, start: '10:00', end: '13:00', title: 'Study group', place: 'Du Bois Library, 22nd floor' },
        { day: 6, start: '14:00', end: '18:00', title: 'Café shift', place: 'Blue Wall café' },
      ],
    },
  },
  {
    id: 'gantt',
    title: 'Gantt chart',
    group: 'plans',
    use: 'A project schedule as bars over weeks or months, in groups, with milestones, progress, dependency arrows and a today line; details on hover, scrolling sideways when long.',
    keywords: 'gantt project schedule tasks dependencies milestones deadlines phases work plan bars progress critical path construction',
    shape: `{
  title?: string
  tasks: {
    id?: string                // what depends names it by
    name: string
    start: date
    end?: date                 // its last day (a milestone has none)
    progress?: number          // 0 to 100: how much is done (a plain bar without)
    group?: string             // the heading it goes under: "Design"
    depends?: string[]         // the ids (or names) of the tasks it waits for
    milestone?: boolean        // one day, drawn as a diamond: start only
    owner?: string
  }[]                          // in order, a group's tasks together
  today?: date                 // where the today line goes: today unless set
}`,
    example: {
      title: 'Opening the bakery café',
      tasks: [
        { id: 'lease', name: 'Lease signed', start: '2026-10-02', milestone: true, group: 'Permits' },
        { id: 'permit', name: 'Building permit', start: '2026-10-05', end: '2026-10-30', progress: 100, group: 'Permits', depends: ['lease'], owner: 'Dana' },
        { id: 'inspection', name: 'Health inspection', start: '2026-12-14', end: '2026-12-16', progress: 0, group: 'Permits', depends: ['counter'], owner: 'Dana' },
        { id: 'demolition', name: 'Demolition and plumbing', start: '2026-11-02', end: '2026-11-13', progress: 60, group: 'Build-out', depends: ['permit'], owner: 'Ruiz Builders' },
        { id: 'electrical', name: 'Electrical', start: '2026-11-16', end: '2026-11-27', progress: 0, group: 'Build-out', depends: ['demolition'], owner: 'Ruiz Builders' },
        { id: 'counter', name: 'Counter and shelves', start: '2026-11-30', end: '2026-12-11', progress: 0, group: 'Build-out', depends: ['electrical'], owner: 'Ruiz Builders' },
        { id: 'order', name: 'Order the oven and espresso machine', start: '2026-10-19', end: '2026-10-23', progress: 100, group: 'Kitchen', owner: 'Sam' },
        { id: 'install', name: 'Kitchen delivered and fitted', start: '2026-12-07', end: '2026-12-11', progress: 0, group: 'Kitchen', depends: ['order', 'electrical'], owner: 'Sam' },
        { id: 'recipes', name: 'Recipe testing', start: '2026-11-09', end: '2026-12-18', progress: 15, group: 'Kitchen', owner: 'Sam' },
        { id: 'hiring', name: 'Hire baristas and bakers', start: '2026-11-09', end: '2026-12-04', progress: 10, group: 'Team and launch', owner: 'Priya' },
        { id: 'training', name: 'Training week', start: '2026-12-28', end: '2027-01-08', progress: 0, group: 'Team and launch', depends: ['hiring', 'inspection', 'install'], owner: 'Priya' },
        { id: 'soft', name: 'Soft opening', start: '2027-01-11', milestone: true, group: 'Team and launch', depends: ['training'] },
        { id: 'grand', name: 'Grand opening', start: '2027-01-16', milestone: true, group: 'Team and launch', depends: ['soft'] },
      ],
    },
  },
  {
    id: 'timers',
    title: 'Timers',
    group: 'plans',
    use: 'Several named timers (tea, eggs, pasta), each started, paused and reset on its own, or a sequence run for rounds (intervals, breathing), with a beep when one ends.',
    keywords: 'timer kitchen timers tea eggs pasta interval tabata pomodoro hiit breathing rounds rest alarm beep',
    shape: `{
  title?: string
  timers: {
    label: string
    seconds: number            // how long it runs
    note?: md
  }[]
  mode?: "list" | "sequence"   // list: each runs on its own (unless set); sequence: one after another
  rounds?: number              // how many times a sequence runs through: 1 unless set
}`,
    example: {
      title: 'Weekend breakfast',
      timers: [
        { label: 'Jammy eggs', seconds: 390, note: 'Into boiling water straight from the fridge, then into iced water.' },
        { label: 'Steel-cut oats', seconds: 1500, note: 'Stir now and then; salt them at the end.' },
        { label: 'French press', seconds: 240, note: 'Coarse grind, 60 g a litre; push the plunger slowly.' },
        { label: 'Sencha', seconds: 90, note: 'Water at **75 °C**, not boiling.' },
      ],
    },
  },
  {
    id: 'tracking',
    title: 'Order tracking',
    group: 'plans',
    use: 'Where a parcel, an order or an application stands: its steps on a line with the current one marked, when each happened, the expected arrival, the number to copy and the carrier’s link.',
    keywords: 'parcel package delivery shipment courier carrier tracking number order shipped arrival eta application visa',
    shape: `{
  title?: string               // what it is: "Sony WH-1000XM6 headphones"
  carrier?: string             // "UPS"
  number?: string              // the tracking number
  status?: string              // where it stands, in a few words: "Out for delivery"
  eta?: date | datetime        // when it should arrive
  steps: {
    label: string
    time?: datetime            // when it happened
    place?: string
    done?: boolean             // it has happened: the last one done is where it stands
    note?: md
  }[]                          // first to last, those still to come included
  url?: url                    // the carrier's page for it
}`,
    example: {
      title: 'Sony WH-1000XM6 headphones',
      carrier: 'UPS',
      number: '1Z999AA10123456784',
      status: 'Out for delivery',
      eta: '2026-11-07T19:00',
      url: 'https://www.ups.com/track?tracknum=1Z999AA10123456784',
      steps: [
        { label: 'Ordered', time: '2026-11-03T14:12', place: 'Best Buy online', done: true },
        { label: 'Shipped', time: '2026-11-04T09:40', place: 'Louisville, KY', done: true, note: 'Label made and handed to UPS.' },
        { label: 'Arrived at a UPS facility', time: '2026-11-05T22:15', place: 'Hartford, CT', done: true },
        { label: 'Left the facility', time: '2026-11-06T04:30', place: 'Chicopee, MA', done: true },
        { label: 'Out for delivery', time: '2026-11-07T08:02', place: 'Amherst, MA', done: true, note: 'Expected by **7:00 PM**; no signature needed.' },
        { label: 'Delivered' },
      ],
    },
  },
  {
    id: 'proposal',
    title: 'Plan to approve',
    group: 'plans',
    use: 'A plan the agent proposes for the user to approve before acting: steps to tick on or off, each with time, cost and risk, totals of what is ticked, a comment box, and Go ahead sends the choice.',
    keywords: 'proposal plan approval approve confirm before acting steps opt in out permission go ahead options cost effort risk estimate scope sign-off',
    shape: `{
  title?: string
  summary?: md
  currency?: string            // "EUR" or "$": what the costs are in
  steps: {
    title: string
    text?: md
    time?: number | string     // minutes, or "45 min", "2 h": the ticked steps are added up
    cost?: number              // in the currency
    risk?: "low" | "medium" | "high"
    note?: md                  // a caveat, or what it touches
    required?: boolean         // cannot be left out
    on?: boolean               // ticked to begin with (true unless set)
  }[]
}`,
    example: {
      title: 'Move the blog to a new host',
      summary: 'Nothing is changed until you say go. Untick what you want left out, add a comment, and I will do the rest in this order.',
      currency: 'USD',
      steps: [
        { title: 'Back up the site and its database', text: 'A full copy to a folder here, so everything below can be undone.', time: '15 min', risk: 'low', required: true },
        { title: 'Create the new server and install the blog', text: 'A small VPS with the same PHP and database versions.', time: '1 h', cost: 6, risk: 'low', note: 'Billed monthly from the day it is created.' },
        { title: 'Import the posts, images and comments', time: '45 min', risk: 'medium', note: 'Comment authors’ emails are copied too; they are not shown on the site.' },
        { title: 'Set up redirects from the old addresses', text: 'So links and search results keep working.', time: '30 min', risk: 'medium' },
        { title: 'Switch the domain to the new server', text: 'The site may be unreachable for some visitors for up to an hour.', time: '20 min', risk: 'high', note: 'Done on a weekday evening, after your last post of the day.' },
        { title: 'Cancel the old hosting plan', time: '10 min', risk: 'high', on: false, note: 'Not undoable: I would wait a month before this one.' },
      ],
    },
  },
  {
    id: 'run-sheet',
    title: 'Run sheet',
    group: 'plans',
    use: 'Steps worked back from a target time (dinner at 18:00, a flight, a launch): a clock time for each, overlaps, a now line and ticks; change the target time and every step moves with it.',
    keywords: 'run sheet run of show schedule backwards back-timing plan target time dinner flight launch event day-of cooking timing what time to start deadline',
    shape: `{
  title?: string
  target: time | datetime      // when it must be ready or begin: "18:00" (today, unless date is set) or "2026-12-12T18:00"
  label?: string               // what the target is: "Dinner is served"
  date?: date                  // the day, for a target that is a time alone
  steps: {
    title: string
    before?: number | string   // how long before the target it starts: 90, "1 h 30 min" (negative: after it)
    duration?: number | string // how long it takes; without it, the step lasts until the next one starts
    note?: md
    who?: string
    place?: string
    tone?: tone
  }[]                          // in order: a step without before ends when the next one starts, and starts duration earlier
}`,
    example: {
      title: 'Sunday roast for eight',
      target: '18:00',
      label: 'Dinner is served',
      steps: [
        { title: 'Take the lamb out of the fridge', before: 150, duration: 30, note: 'Salt it now; it cooks more evenly from room temperature.' },
        { title: 'Peel and cut the potatoes', before: 135, duration: 25, who: 'Dana' },
        { title: 'Roast the lamb', before: 120, duration: 90, note: 'Oven at 180 °C; 63 °C in the middle for pink.', tone: 'accent' },
        { title: 'Potatoes into the oven', before: 75, duration: 60 },
        { title: 'Make the gravy', before: 40, duration: 25, note: 'Use the pan juices once the lamb comes out.' },
        { title: 'Rest the lamb under foil', before: 30, duration: 30, tone: 'warn' },
        { title: 'Set the table', duration: 15, who: 'Leo' },
        { title: 'Carve and plate', before: 15 },
        { title: 'Wash up', before: -45, duration: 30 },
      ],
    },
  },
  {
    id: 'habits',
    title: 'Habit tracker',
    group: 'plans',
    use: 'A habit tracker: habits by the days of a week or month to tick (kept on this device), with streaks, completion rates, today marked and each habit’s target, daily or so many days a week.',
    keywords: 'habit tracker habits streak daily routine weekly goal check in tick days consistency exercise water meditation reading chain',
    shape: `{
  title?: string
  period?: "week" | "month"    // the grid's span: week unless set
  start?: date                 // any day in the week or month to show: the current one unless set
  habits: {
    name: string
    target?: "daily" | number  // "daily" unless set, or days a week: 3, "4/week"
    done?: date[]              // days already ticked, also from before the days shown (they count for streaks)
    tone?: tone                // its colour
  }[]
}`,
    example: {
      title: 'Habits this week',
      period: 'week',
      start: '2026-11-30',
      habits: [
        { name: 'Drink 2 L of water', target: 'daily', done: ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'] },
        { name: 'Read 20 pages', target: 'daily', done: ['2026-11-24', '2026-11-25', '2026-11-27', '2026-11-29', '2026-11-30', '2026-12-01'] },
        { name: 'Run', target: 3, done: ['2026-11-17', '2026-11-19', '2026-11-21', '2026-11-24', '2026-11-26', '2026-11-28', '2026-11-30', '2026-12-02'] },
        { name: 'Meditate', target: 5, done: ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01'] },
        { name: 'No screens after 22:00', target: 'daily', done: ['2026-11-29', '2026-11-30'] },
      ],
    },
  },
  {
    id: 'availability',
    title: 'Find a time',
    group: 'plans',
    use: 'Finding a time that suits several people: people by time slots as free, busy or maybe, each in their own time zone; slots where everyone is free are highlighted and ranked, and a tap picks one to send.',
    keywords: 'availability scheduling poll find a time meeting when2meet doodle free busy time zones slots common time attendees who can make it best time',
    shape: `{
  title?: string
  timezone?: string            // the zone the times below are written in ("Europe/Athens"); the viewer's own unless set
  minutes?: number             // how long each slot is: 60 unless a slot has an end
  slots: (datetime | { start: datetime, end?: datetime })[]   // "2026-12-08T17:00"
  people: {
    name: string
    timezone?: string          // where they are ("America/New_York"): their own times show for the slot picked
    free?: datetime[]          // the slots they can do; a slot in neither free nor maybe counts as busy
    maybe?: datetime[]         // the slots they could do if needed
  }[]
}`,
    example: {
      title: 'Project sync: which time works?',
      timezone: 'Europe/Athens',
      minutes: 60,
      slots: ['2026-12-08T16:00', '2026-12-08T17:00', '2026-12-08T18:00', '2026-12-08T19:00', '2026-12-09T16:00', '2026-12-09T17:00', '2026-12-09T18:00', '2026-12-09T19:00'],
      people: [
        { name: 'Maya Chen', timezone: 'America/New_York', free: ['2026-12-08T17:00', '2026-12-08T18:00', '2026-12-08T19:00', '2026-12-09T16:00', '2026-12-09T17:00'], maybe: ['2026-12-08T16:00'] },
        { name: 'Leo Park', timezone: 'Europe/Athens', free: ['2026-12-08T16:00', '2026-12-08T17:00', '2026-12-08T18:00', '2026-12-09T16:00', '2026-12-09T17:00', '2026-12-09T18:00', '2026-12-09T19:00'] },
        { name: 'Priya Nair', timezone: 'Asia/Kolkata', free: ['2026-12-08T16:00', '2026-12-08T17:00', '2026-12-08T18:00', '2026-12-09T17:00', '2026-12-09T18:00'], maybe: ['2026-12-08T19:00'] },
        { name: 'Sam Rivera', timezone: 'America/Los_Angeles', free: ['2026-12-08T17:00', '2026-12-08T18:00', '2026-12-08T19:00', '2026-12-09T17:00', '2026-12-09T19:00'], maybe: ['2026-12-08T16:00', '2026-12-09T18:00'] },
      ],
    },
  },
  {
    id: 'date-calculator',
    title: 'Date calculator',
    group: 'plans',
    use: 'Days between two dates (with weeks, months and working days, minus holidays), and a date plus or minus days, weeks, months or working days, with its weekday; the dates and amounts can be changed.',
    keywords: 'date calculator days between dates how many days until add days weeks months working days business days weekday deadline duration holidays age difference',
    shape: `{
  title?: string
  mode?: "between" | "add"     // which side opens first: between unless set (add when only start is given)
  from?: date                  // between: the first date
  to?: date                    // between: the second date
  start?: date                 // add: the date to begin from
  amount?: number              // add: how many (negative to subtract)
  unit?: "days" | "weeks" | "months" | "years" | "working days"
  holidays?: (date | { date: date, name?: string })[]   // days that are not working days, besides the weekend
  weekend?: string[]           // the days off each week: ["sat", "sun"] unless set
}`,
    example: {
      title: 'From the contract to the handover',
      mode: 'between',
      from: '2026-12-02',
      to: '2027-03-15',
      start: '2026-12-02',
      amount: 60,
      unit: 'working days',
      holidays: [
        { date: '2026-12-25', name: 'Christmas Day' },
        { date: '2027-01-01', name: 'New Year’s Day' },
        { date: '2027-01-18', name: 'Martin Luther King Jr. Day' },
        { date: '2027-02-15', name: 'Presidents’ Day' },
      ],
    },
  },
  {
    id: 'content-calendar',
    title: 'Content calendar',
    group: 'plans',
    use: 'Posts planned across days and platforms, each with its date and time (also in the reader’s zone), text with a copy button and its length against the limit, media to attach. Filter by platform, tick as posted; a week grid when wide.',
    keywords: 'content calendar posting schedule dates times order social media posts X LinkedIn Bluesky newsletter launch week media files to attach',
    shape: `{
  title?: string
  timezone?: string             // IANA zone the times are in ("Europe/Athens"); each post may have its own; the reader's zone when left out
  posts: {
    date: date                  // the day, in that zone
    time?: time                 // "09:00"; leave out for "any time that day"
    platform: string            // X, LinkedIn, Instagram, Threads, Bluesky, Mastodon, Reddit, Hacker News, YouTube, TikTok, Facebook, newsletter, blog… (limits are known for these)
    status?: "idea" | "draft" | "scheduled" | "posted"
    title?: string              // what the post is, in a few words
    text?: string               // the post as it will be pasted: gets a copy button and its length against the platform's limit
    media?: string[]            // files to attach ("launch-demo.mp4"), or { name, url? }
    link?: url                  // the link in the post
    note?: md
    timezone?: string
  }[]
}`,
    example: {
      title: 'Launch week for Meridian, an open-source note app',
      timezone: 'Europe/Athens',
      posts: [
        { date: '2026-12-08', time: '10:00', platform: 'Hacker News', status: 'scheduled', title: 'Show HN: Meridian, notes that live in plain Markdown files', text: 'Show HN: Meridian – open-source notes in plain Markdown files', note: 'Post it yourself at 10:00 Athens (03:00 in New York) and stay on the thread for the first two hours.' },
        { date: '2026-12-08', time: '10:05', platform: 'X', status: 'scheduled', text: 'Meridian is out: an open-source note app where every note is a plain Markdown file you own.\n\nSync with any folder, search in a blink, no account needed.\n\nSource and downloads in the thread ↓', media: ['launch-demo.mp4', 'cover-1600x900.png'] },
        { date: '2026-12-08', time: '11:30', platform: 'LinkedIn', status: 'draft', title: 'The story behind it', text: 'Two years ago I lost three years of notes when a note app shut down.\n\nSo I built Meridian: every note is a plain Markdown file in a folder you choose, and the app is only a fast, friendly way of working with them.\n\nToday it is open source. If you have ever worried about where your notes would go, I would love your feedback.', media: ['founder-photo.jpg'] },
        { date: '2026-12-09', time: '09:00', platform: 'Bluesky', status: 'draft', text: 'Meridian, a note app that keeps your notes as plain Markdown files in a folder you own, is now open source. Feedback very welcome.', media: ['cover-1600x900.png'] },
        { date: '2026-12-10', time: '08:00', platform: 'newsletter', status: 'draft', title: 'Issue 12: why we chose plain files', text: 'Subject: Why Meridian keeps your notes as plain files\n\nThis week: the three decisions behind the format, what we gave up for it, and how to move your notes in from other apps.' },
        { date: '2026-12-11', time: '17:00', platform: 'YouTube', status: 'idea', title: 'Five-minute tour', text: 'Meridian in five minutes: notes, search, sync and plugins', media: ['tour-final.mp4', 'thumbnail.png'], note: 'Record once the first bug fixes ship.' },
        { date: '2026-12-12', platform: 'blog', status: 'idea', title: 'Release notes for 1.0', note: 'Write on Friday, after the week’s feedback.' },
      ],
    },
  },
  {
    id: 'seasons',
    title: 'Seasons by month',
    group: 'plans',
    use: 'Things by the 12 months as coloured bands of phases: in season and peak, sow, plant and harvest, best and avoid, open and closed, bloom. The current month is marked; filter by group, tap a row for its note. Not dated events (calendar).',
    keywords: 'seasons by month in season produce planting calendar best time to visit sow harvest bloom peak avoid open closed phases',
    shape: `{
  title?: string
  hemisphere?: "north" | "south" | string     // a note on which hemisphere the months are for
  phases?: (string | { name: string, tone?: tone })[]   // the legend, in order ("In season", "Peak"); any a row uses is added. Colours follow the name (peak, best, in season, sow, avoid, closed…) unless a tone is given
  rows: {
    name: string
    group?: string              // "Fruit", "Vegetables": the user can filter by it
    bands: { phase: string, from: string | number, to: string | number }[]   // months as "Jun" or 6; from Nov to Feb goes round the year's end; a later band wins where two overlap
    note?: md                   // shown on a tap
    image?: image
  }[]
  note?: md
}`,
    example: {
      title: 'Fruit and vegetables in season in the UK',
      hemisphere: 'north',
      phases: ['In season', 'Peak'],
      rows: [
        { name: 'Asparagus', group: 'Vegetables', bands: [{ phase: 'In season', from: 'Apr', to: 'Jun' }, { phase: 'Peak', from: 'May', to: 'May' }], note: 'A short season, so buy it as it arrives: the spears lose sweetness within days of cutting.' },
        { name: 'Strawberries', group: 'Fruit', bands: [{ phase: 'In season', from: 'Jun', to: 'Sep' }, { phase: 'Peak', from: 'Jun', to: 'Jul' }], note: 'British strawberries are at their best from late June, around Wimbledon.' },
        { name: 'Tomatoes', group: 'Vegetables', bands: [{ phase: 'In season', from: 'Jul', to: 'Oct' }, { phase: 'Peak', from: 'Aug', to: 'Sep' }], note: 'Outdoor tomatoes ripen late summer; greenhouse ones come earlier and later.' },
        { name: 'Blackberries', group: 'Fruit', bands: [{ phase: 'In season', from: 'Aug', to: 'Oct' }, { phase: 'Peak', from: 'Sep', to: 'Sep' }], note: 'Wild ones from hedgerows; the best are picked in September.' },
        { name: 'Apples', group: 'Fruit', bands: [{ phase: 'In season', from: 'Sep', to: 'Dec' }, { phase: 'Peak', from: 'Oct', to: 'Nov' }], note: 'Stored apples keep well into spring, but they are freshest in autumn.' },
        { name: 'Pumpkin and squash', group: 'Vegetables', bands: [{ phase: 'In season', from: 'Oct', to: 'Dec' }, { phase: 'Peak', from: 'Oct', to: 'Oct' }] },
        { name: 'Brussels sprouts', group: 'Vegetables', bands: [{ phase: 'In season', from: 'Oct', to: 'Mar' }, { phase: 'Peak', from: 'Dec', to: 'Jan' }], note: 'Sweeter after the first frosts.' },
        { name: 'Forced rhubarb', group: 'Vegetables', bands: [{ phase: 'In season', from: 'Jan', to: 'Mar' }, { phase: 'Peak', from: 'Feb', to: 'Feb' }], note: 'Grown in the dark in Yorkshire sheds, which makes the stalks pink and tender.' },
      ],
    },
  },
  {
    id: 'rota',
    title: 'Shift rota',
    group: 'plans',
    use: 'People by the days of a week, each cell a shift, off or leave; hours per person and day, cover against the people needed with gaps flagged, one person’s shifts, copy as text. Also a chore chart. Not one person’s timetable (week).',
    keywords: 'shift rota roster schedule staff rota work shifts hours per person cover gaps chore chart who works when on call leave',
    shape: `{
  title?: string
  days?: string[]               // the columns: "Mon"… or dates ("2026-12-07"); the week from Monday unless given, or start: date
  start?: date                  // the first column's date, when days are not given
  shifts?: { name: string, start?: time, end?: time, break?: number, needed?: number, color?: tone }[]   // "Early" 06:00-14:00; end before start is overnight; break in minutes; needed: people each day on this shift. No times: a chore chart
  needed?: number               // people needed each day in all
  people: {
    name: string
    role?: string
    days: (string | { shift?: string, start?: time, end?: time, note?: string })[]   // for each column: a shift's name, "off", "leave"/"holiday"/"sick", or "09:00-17:00"
  }[]
  note?: string
}`,
    example: {
      title: 'Café rota, week of 7 December',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      shifts: [
        { name: 'Open', start: '07:00', end: '15:00', break: 30, needed: 2 },
        { name: 'Close', start: '15:00', end: '23:00', break: 30, needed: 2 },
      ],
      people: [
        { name: 'Dana', role: 'Manager', days: ['Open', 'Open', 'off', 'Open', 'Open', 'off', 'off'] },
        { name: 'Marcus', role: 'Barista', days: ['Open', 'off', 'Open', 'Open', 'Open', 'Open', 'off'] },
        { name: 'Priya', role: 'Barista', days: ['Close', 'Close', 'Close', 'off', 'Close', 'Close', 'off'] },
        { name: 'Tom', role: 'Kitchen', days: ['Close', 'Close', 'off', 'Close', 'Close', 'Close', 'Open'] },
        { name: 'Elena', role: 'Barista', days: ['off', 'Open', 'Open', 'leave', 'leave', 'leave', 'leave'] },
        { name: 'Sam', role: 'Weekend', days: ['off', 'off', 'Close', 'Close', 'off', 'Open', 'Close'] },
      ],
      note: 'Sunday is short of people: ask Dana or Marcus to swap.',
    },
  },
  {
    id: 'maintenance',
    title: 'Maintenance schedule',
    group: 'plans',
    use: 'Jobs to do every so often by time and/or use (km, hours): next due date or reading worked out from when each was last done, overdue, due soon or fine, most urgent first. "Done today" resets a job; a calendar file of the dates.',
    keywords: 'maintenance schedule service interval car oil change every 10000 km every 12 months boiler filter vaccines due overdue servicing',
    shape: `{
  title?: string
  subject?: string              // "Honda Jazz 2019", "the boiler"
  as_of?: date                  // the day the readings are from; today unless set
  readings?: Record<string, number>   // the current reading of each unit used below: { "km": 71950 }; the user can change it
  tasks: {
    name: string
    every_months?: number       // by the calendar: 12 for a year (or every_years, every_weeks, every_days)
    every_use?: number          // and/or by use: 10000
    unit?: string               // what every_use counts: "km", "hours", "uses"
    last_done?: date            // leave out when unknown: it shows as no record until marked done
    last_use?: number           // the reading (in unit) when it was last done
    note?: md
    url?: url
  }[]
  note?: md
}`,
    example: {
      title: 'Service schedule',
      subject: 'Honda Jazz 2019',
      as_of: '2026-12-03',
      readings: { km: 71950 },
      tasks: [
        { name: 'Engine oil and filter', every_months: 12, every_use: 10000, unit: 'km', last_done: '2026-01-20', last_use: 62500, note: 'Use 0W-20 fully synthetic.' },
        { name: 'Brake fluid', every_months: 24, last_done: '2024-10-02', note: 'Absorbs water over time, which lowers its boiling point. Do it by the calendar, not by distance.' },
        { name: 'Cabin air filter', every_months: 12, last_done: '2025-12-15' },
        { name: 'Tyre rotation', every_use: 10000, unit: 'km', last_done: '2026-04-02', last_use: 66000 },
        { name: 'Annual inspection', every_months: 12, last_done: '2026-05-20' },
        { name: 'Spark plugs', every_use: 100000, unit: 'km', note: 'No record of the last change: check the service book.' },
      ],
    },
  },
];
