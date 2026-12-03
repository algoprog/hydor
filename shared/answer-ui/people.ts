// Answer UIs for people and sports: profiles, people, org charts, matches, league tables, fixtures.
import type { AnswerUiSpec } from './types.ts';

export const PEOPLE: AnswerUiSpec[] = [
  {
    id: 'profile',
    title: 'Profile',
    group: 'people',
    use: 'One person at a glance: photo, role, a short bio, key facts, a timeline of their life or career, and links.',
    keywords: 'person profile biography bio who is about someone career life timeline facts famous author scientist founder',
    shape: `{
  name: string
  image?: image                // a portrait
  role?: string                // "Biochemist"
  org?: string                 // where they work or belong
  location?: string
  bio?: md                     // two or three sentences
  facts?: { label: string, value: md }[]       // born, known for, education, awards…
  links?: { label: string, url: url }[]
  tags?: string[]
  timeline?: { year: string | number, text: md }[]   // in order, oldest first
}`,
    example: {
      name: 'Katalin Karikó',
      image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Katalin_Karik%C3%B3_by_Christopher_Michel_in_2024_02.jpg/330px-Katalin_Karik%C3%B3_by_Christopher_Michel_in_2024_02.jpg',
      role: 'Biochemist',
      org: 'University of Szeged',
      bio: 'Hungarian-American biochemist whose work on **modified mRNA**, with Drew Weissman, made the COVID-19 mRNA vaccines possible. For decades the idea drew little funding; she kept at it, and the two shared the 2023 Nobel Prize.',
      tags: ['mRNA', 'Vaccines', 'Nobel laureate'],
      facts: [
        { label: 'Born', value: '17 January 1955, Szolnok, Hungary' },
        { label: 'Known for', value: 'Nucleoside-modified mRNA' },
        {
          label: 'Education',
          value: 'PhD in biochemistry, University of Szeged (1982)',
        },
        {
          label: 'Awards',
          value: 'Nobel Prize in Physiology or Medicine (2023), Lasker Award (2021)',
        },
        {
          label: 'Memoir',
          value: '*Breaking Through: My Life in Science* (2023)',
        },
      ],
      timeline: [
        {
          year: 1982,
          text: 'PhD at the University of Szeged; research at the Biological Research Centre',
        },
        {
          year: 1985,
          text: 'Leaves for Temple University in Philadelphia, with £900 sewn into her daughter’s teddy bear',
        },
        {
          year: 1989,
          text: 'Joins the University of Pennsylvania to work on messenger RNA',
        },
        {
          year: 2005,
          text: 'With Drew Weissman, shows that **modified nucleosides** keep mRNA from setting off inflammation',
        },
        {
          year: 2013,
          text: 'Joins BioNTech in Germany; senior vice president from 2019',
        },
        {
          year: 2023,
          text: 'Nobel Prize in Physiology or Medicine, shared with Weissman',
        },
      ],
      links: [
        {
          label: 'Wikipedia',
          url: 'https://en.wikipedia.org/wiki/Katalin_Karik%C3%B3',
        },
        {
          label: 'The 2023 Nobel Prize',
          url: 'https://www.nobelprize.org/prizes/medicine/2023/press-release/',
        },
      ],
    },
  },
  {
    id: 'people',
    title: 'People',
    group: 'people',
    use: 'Several people side by side, each with a photo, role and a line about them: a team, a cast, a panel of speakers, a crew.',
    keywords: 'people team members cast crew speakers panel staff who is who lineup founders board authors group',
    shape: `{
  title?: string
  people: {
    name: string
    image?: image              // a portrait
    role?: string              // their part: "Commander", "Keynote speaker"
    note?: md                  // a line or two about them
    url?: url
  }[]
}`,
    example: {
      title: 'The Artemis II crew',
      people: [
        {
          name: 'Reid Wiseman',
          role: 'Commander · NASA',
          image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Jsc2023e0016434_alt.jpg/330px-Jsc2023e0016434_alt.jpg',
          note: 'Navy test pilot; flew to the space station in 2014 and led the Astronaut Office from 2020 to 2022.',
          url: 'https://en.wikipedia.org/wiki/Reid_Wiseman',
        },
        {
          name: 'Victor Glover',
          role: 'Pilot · NASA',
          image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/Jsc2023e0016433_alt.jpg/330px-Jsc2023e0016433_alt.jpg',
          note: 'Piloted Crew-1, the first operational Crew Dragon flight, in 2020, then lived aboard the station for almost six months.',
          url: 'https://en.wikipedia.org/wiki/Victor_J._Glover',
        },
        {
          name: 'Christina Koch',
          role: 'Mission specialist · NASA',
          image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c3/Jsc2023e0016435_alt.jpg/330px-Jsc2023e0016435_alt.jpg',
          note: 'Engineer; holds the record for the longest single spaceflight by a woman and was on the first all-woman spacewalk.',
          url: 'https://en.wikipedia.org/wiki/Christina_Koch',
        },
        {
          name: 'Jeremy Hansen',
          role: 'Mission specialist · CSA',
          image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/50/Jsc2023e0016436_alt2.jpg/330px-Jsc2023e0016436_alt2.jpg',
          note: 'Canadian fighter pilot; on his first spaceflight he became the first person from outside the US to travel around the Moon.',
          url: 'https://en.wikipedia.org/wiki/Jeremy_Hansen',
        },
      ],
    },
  },
  {
    id: 'org-chart',
    title: 'Org chart',
    group: 'people',
    use: 'Who reports to whom: boxes from the top down joined by lines, the lower levels listed one under another when room is short.',
    keywords: 'org chart organization structure hierarchy reporting lines team tree management company departments who reports to',
    shape: `{
  title?: string
  root: Node
}
Node = { name: string, role?: string, image?: image, children?: Node[] }   // children: who reports to them`,
    example: {
      title: 'Larkspur Health, product and operations',
      root: {
        name: 'Maya Okafor',
        role: 'Chief executive',
        children: [
          {
            name: 'Daniel Reyes',
            role: 'Chief technology officer',
            children: [
              {
                name: 'Priya Natarajan',
                role: 'Engineering manager, Platform',
                children: [
                  { name: 'Tom Becker', role: 'Backend engineer' },
                  { name: 'Aiko Tanaka', role: 'Site reliability' },
                  { name: 'Luis Ortega', role: 'Backend engineer' },
                ],
              },
              {
                name: 'Sam Whitfield',
                role: 'Engineering manager, Apps',
                children: [
                  { name: 'Hannah Cole', role: 'iOS engineer' },
                  { name: 'Omar Haddad', role: 'Web engineer' },
                  { name: 'Elena Petrova', role: 'Product designer' },
                ],
              },
            ],
          },
          {
            name: 'Grace Liu',
            role: 'Chief operating officer',
            children: [
              { name: 'Marcus Bell', role: 'Customer success' },
              { name: 'Sofia Romano', role: 'Finance and people' },
              { name: 'Jonas Weber', role: 'Marketing' },
            ],
          },
        ],
      },
    },
  },
  {
    id: 'match',
    title: 'Match',
    group: 'people',
    use: 'A game’s scoreboard (live, final or upcoming), its goals, cards and substitutions minute by minute, and team stats as paired bars.',
    keywords: 'match game score result live scoreboard football soccer goals scorers cards stats possession fixture who won',
    shape: `{
  competition?: string
  date?: datetime              // kick-off
  status?: "scheduled" | "live" | "final"
  minute?: number | string     // while live: 67, "45+2"
  venue?: string
  home: Team
  away: Team
  events?: {
    minute: number | string
    team: "home" | "away"      // the side it counts for (an own goal: the side it was scored for)
    type: "goal" | "penalty" | "own-goal" | "yellow" | "red" | "sub"
    player: string             // a sub: who came on
    detail?: string            // the assist, or who came off
  }[]
  stats?: { label: string, home: number, away: number, unit?: string }[]   // unit: "%"
  note?: md
}
Team = { name: string, logo?: image, color?: string, score?: number }   // color: the kit's, "#EF0107"`,
    example: {
      competition: 'Premier League',
      date: '2026-11-07T17:30',
      status: 'final',
      venue: 'Emirates Stadium, London',
      home: {
        name: 'Arsenal',
        score: 2,
        color: '#EF0107',
        logo: 'https://upload.wikimedia.org/wikipedia/en/thumb/5/53/Arsenal_FC.svg/330px-Arsenal_FC.svg.png',
      },
      away: {
        name: 'Liverpool',
        score: 1,
        color: '#C8102E',
        logo: 'https://upload.wikimedia.org/wikipedia/en/thumb/0/0c/Liverpool_FC.svg/330px-Liverpool_FC.svg.png',
      },
      events: [
        {
          minute: 23,
          team: 'home',
          type: 'goal',
          player: 'Bukayo Saka',
          detail: 'Assist: Martin Ødegaard',
        },
        {
          minute: 41,
          team: 'away',
          type: 'yellow',
          player: 'Alexis Mac Allister',
        },
        {
          minute: 58,
          team: 'away',
          type: 'goal',
          player: 'Mohamed Salah',
          detail: 'Assist: Florian Wirtz',
        },
        {
          minute: 64,
          team: 'away',
          type: 'sub',
          player: 'Alexander Isak',
          detail: 'Hugo Ekitiké off',
        },
        {
          minute: 71,
          team: 'home',
          type: 'sub',
          player: 'Gabriel Martinelli',
          detail: 'Leandro Trossard off',
        },
        {
          minute: 77,
          team: 'home',
          type: 'penalty',
          player: 'Viktor Gyökeres',
        },
        { minute: '90+2', team: 'home', type: 'yellow', player: 'Declan Rice' },
      ],
      stats: [
        { label: 'Possession', home: 46, away: 54, unit: '%' },
        { label: 'Shots', home: 14, away: 11 },
        { label: 'Shots on target', home: 6, away: 4 },
        { label: 'Expected goals', home: 1.9, away: 1.2 },
        { label: 'Corners', home: 7, away: 5 },
        { label: 'Fouls', home: 11, away: 9 },
      ],
      note: 'Gyökeres’s penalty, after Van Dijk tripped Saka, settled it; Arsenal go three points clear at the top.',
    },
  },
  {
    id: 'standings',
    title: 'League table',
    group: 'people',
    use: 'A league’s standings: played, won, drawn, lost, goal difference, points and recent form, with promotion, qualification and relegation zones.',
    keywords: 'standings league table ranking points position promotion relegation zone form season division group football',
    shape: `{
  title?: string
  rows: {
    pos: number
    team: string
    logo?: image
    played?: number, won?: number, drawn?: number, lost?: number
    gd?: number                // goal difference
    points: number
    form?: string              // the last results, oldest first: "WWDLW"
  }[]
  zones?: { from: number, to: number, label: string, tone: tone }[]   // places that go up, qualify or go down
  highlight?: string           // a team to mark (the one asked about)
}`,
    example: {
      title: 'Riverside Sunday League · Division One',
      highlight: 'Clapton Park Rovers',
      zones: [
        { from: 1, to: 2, label: 'Promotion', tone: 'good' },
        { from: 3, to: 4, label: 'Promotion play-offs', tone: 'info' },
        { from: 9, to: 10, label: 'Relegation', tone: 'bad' },
      ],
      rows: [
        {
          pos: 1,
          team: 'Marsh Lane FC',
          played: 12,
          won: 9,
          drawn: 2,
          lost: 1,
          gd: 22,
          points: 29,
          form: 'WWWDW',
        },
        {
          pos: 2,
          team: 'Victoria Park Rangers',
          played: 12,
          won: 8,
          drawn: 2,
          lost: 2,
          gd: 15,
          points: 26,
          form: 'WLWWD',
        },
        {
          pos: 3,
          team: 'Lea Bridge Athletic',
          played: 12,
          won: 7,
          drawn: 3,
          lost: 2,
          gd: 12,
          points: 24,
          form: 'DWWLW',
        },
        {
          pos: 4,
          team: 'Millfields United',
          played: 11,
          won: 7,
          drawn: 1,
          lost: 3,
          gd: 8,
          points: 22,
          form: 'WWLWW',
        },
        {
          pos: 5,
          team: 'Hackney Downs',
          played: 12,
          won: 6,
          drawn: 2,
          lost: 4,
          gd: 5,
          points: 20,
          form: 'LWDWL',
        },
        {
          pos: 6,
          team: 'Clapton Park Rovers',
          played: 12,
          won: 4,
          drawn: 4,
          lost: 4,
          gd: 0,
          points: 16,
          form: 'DDWLD',
        },
        {
          pos: 7,
          team: 'Homerton Harriers',
          played: 12,
          won: 3,
          drawn: 3,
          lost: 6,
          gd: -6,
          points: 12,
          form: 'LWLDL',
        },
        {
          pos: 8,
          team: 'Springfield Albion',
          played: 12,
          won: 2,
          drawn: 1,
          lost: 9,
          gd: -14,
          points: 7,
          form: 'LLWLL',
        },
        {
          pos: 9,
          team: 'Walthamstow Marsh',
          played: 11,
          won: 2,
          drawn: 1,
          lost: 8,
          gd: -17,
          points: 7,
          form: 'LDLLW',
        },
        {
          pos: 10,
          team: 'Leyton Grange',
          played: 12,
          won: 1,
          drawn: 1,
          lost: 10,
          gd: -25,
          points: 4,
          form: 'LLDLL',
        },
      ],
    },
  },
  {
    id: 'fixtures',
    title: 'Fixtures and results',
    group: 'people',
    use: 'Matches by day: final scores, live games and kick-off times for those to come, with the venue.',
    keywords: 'fixtures results matches schedule games this weekend kick-off times scores matchday round calendar football',
    shape: `{
  title?: string
  matches: {
    date: datetime             // kick-off
    home: string
    away: string
    score?: string             // "2-1", once played or under way
    status?: "scheduled" | "live" | "final" | "postponed"
    venue?: string
    competition?: string       // when they are from several
  }[]
}`,
    example: {
      title: 'Premier League · Matchweek 11',
      matches: [
        {
          date: '2026-11-07T12:30',
          home: 'Chelsea',
          away: 'Newcastle United',
          score: '1-1',
          status: 'final',
          venue: 'Stamford Bridge',
        },
        {
          date: '2026-11-07T15:00',
          home: 'Aston Villa',
          away: 'Brighton',
          score: '2-0',
          status: 'final',
          venue: 'Villa Park',
        },
        {
          date: '2026-11-07T15:00',
          home: 'Fulham',
          away: 'Manchester City',
          score: '0-3',
          status: 'final',
          venue: 'Craven Cottage',
        },
        {
          date: '2026-11-07T17:30',
          home: 'Arsenal',
          away: 'Liverpool',
          score: '2-1',
          status: 'final',
          venue: 'Emirates Stadium',
        },
        {
          date: '2026-11-07T20:00',
          home: 'Crystal Palace',
          away: 'Tottenham Hotspur',
          score: '1-1',
          status: 'live',
          venue: 'Selhurst Park',
        },
        {
          date: '2026-11-08T14:00',
          home: 'Manchester United',
          away: 'Everton',
          status: 'scheduled',
          venue: 'Old Trafford',
        },
        {
          date: '2026-11-08T16:30',
          home: 'Brentford',
          away: 'Bournemouth',
          status: 'scheduled',
          venue: 'Gtech Community Stadium',
        },
      ],
    },
  },
  {
    id: 'contact',
    title: 'Contact cards',
    group: 'people',
    use: 'Contact details as cards with call, email, website and map buttons, hours and notes; each saves to the address book as a vCard, or copies.',
    keywords: 'contact details phone number email address call vcard vcf address book business card reach',
    shape: `{
  title?: string
  contacts: {
    name: string               // a person, or a place or business
    role?: string
    org?: string               // where they work
    image?: image              // a portrait or a logo
    phone?: string             // "+1 617-555-0134"
    email?: string
    website?: url
    address?: string
    lat?: number, lng?: number // where the address is: the map button goes there
    hours?: string             // "Mon–Fri 8:00–18:00"
    note?: md
  }[]
}`,
    example: {
      title: 'Your first week at Larkspur Health: who to ask',
      contacts: [
        { name: 'Priya Natarajan', role: 'Engineering manager, Platform · your manager', org: 'Larkspur Health', phone: '+1 617-555-0134', email: 'priya.natarajan@example.com', note: 'Book a 30-minute one-to-one with her on Monday: she will walk you through the on-call rota.' },
        { name: 'Aiko Tanaka', role: 'Site reliability engineer · your onboarding buddy', org: 'Larkspur Health', phone: '+1 617-555-0178', email: 'aiko.tanaka@example.com', note: 'Ask her anything, however small: laptop setup, how deploys work, where the good coffee is.' },
        { name: 'Sofia Romano', role: 'Finance and people', org: 'Larkspur Health', phone: '+1 617-555-0112', email: 'sofia.romano@example.com', note: 'Payroll, your parking permit, and benefits: enrol within **30 days** of your start date.' },
        { name: 'IT help desk', role: 'Laptops, accounts and door badges', org: 'Larkspur Health', phone: '+1 617-555-0100', email: 'help@example.com', website: 'https://example.com/it', address: 'One Broadway, 4th floor, Cambridge, MA 02142', lat: 42.3628, lng: -71.0835, hours: 'Mon–Fri 8:00–18:00' },
      ],
    },
  },
  {
    id: 'bracket',
    title: 'Knockout bracket',
    group: 'people',
    use: 'A knockout bracket: rounds as columns joined by lines, winners in bold, the champion at the end; hovering a team traces its path through it.',
    keywords: 'bracket knockout tournament cup draw elimination playoffs quarter-finals semi-finals final winner advances head to head',
    shape: `{
  title?: string
  rounds: {
    name: string               // "Quarter-finals"
    matches: {
      a: Side
      b: Side
      winner?: "a" | "b"       // once it is decided
      date?: date | datetime
      note?: string            // "After extra time", "France won 5–3 on penalties"
    }[]                        // in bracket order: matches 1 and 2 feed the next round's first, 3 and 4 its second…
  }[]                          // the first round first; the final's winner is the champion
}
Side = { name: string, seed?: number, score?: string, logo?: image }   // score: "2", or "1 (5)" with penalties`,
    example: {
      title: 'UEFA Euro 2024, knockout stage',
      rounds: [
        {
          name: 'Round of 16',
          matches: [
            { a: { name: 'Spain', score: '4' }, b: { name: 'Georgia', score: '1' }, winner: 'a', date: '2024-06-30' },
            { a: { name: 'Germany', score: '2' }, b: { name: 'Denmark', score: '0' }, winner: 'a', date: '2024-06-29' },
            { a: { name: 'Portugal', score: '0 (3)' }, b: { name: 'Slovenia', score: '0 (0)' }, winner: 'a', date: '2024-07-01', note: 'On penalties' },
            { a: { name: 'France', score: '1' }, b: { name: 'Belgium', score: '0' }, winner: 'a', date: '2024-07-01' },
            { a: { name: 'England', score: '2' }, b: { name: 'Slovakia', score: '1' }, winner: 'a', date: '2024-06-30', note: 'After extra time' },
            { a: { name: 'Switzerland', score: '2' }, b: { name: 'Italy', score: '0' }, winner: 'a', date: '2024-06-29' },
            { a: { name: 'Netherlands', score: '3' }, b: { name: 'Romania', score: '0' }, winner: 'a', date: '2024-07-02' },
            { a: { name: 'Austria', score: '1' }, b: { name: 'Turkey', score: '2' }, winner: 'b', date: '2024-07-02' },
          ],
        },
        {
          name: 'Quarter-finals',
          matches: [
            { a: { name: 'Spain', score: '2' }, b: { name: 'Germany', score: '1' }, winner: 'a', date: '2024-07-05', note: 'After extra time' },
            { a: { name: 'Portugal', score: '0 (3)' }, b: { name: 'France', score: '0 (5)' }, winner: 'b', date: '2024-07-05', note: 'On penalties' },
            { a: { name: 'England', score: '1 (5)' }, b: { name: 'Switzerland', score: '1 (3)' }, winner: 'a', date: '2024-07-06', note: 'On penalties' },
            { a: { name: 'Netherlands', score: '2' }, b: { name: 'Turkey', score: '1' }, winner: 'a', date: '2024-07-06' },
          ],
        },
        {
          name: 'Semi-finals',
          matches: [
            { a: { name: 'Spain', score: '2' }, b: { name: 'France', score: '1' }, winner: 'a', date: '2024-07-09' },
            { a: { name: 'England', score: '2' }, b: { name: 'Netherlands', score: '1' }, winner: 'a', date: '2024-07-10' },
          ],
        },
        {
          name: 'Final',
          matches: [{ a: { name: 'Spain', score: '2' }, b: { name: 'England', score: '1' }, winner: 'a', date: '2024-07-14', note: 'Olympiastadion, Berlin' }],
        },
      ],
    },
  },
  {
    id: 'family-tree',
    title: 'Family tree',
    group: 'people',
    use: 'People across generations with parents, partners and children, drawn top-down (a list on phones); a tap shows details and lights up ancestors and descendants. For families, dynasties and myths; an org chart gives each only one parent.',
    keywords: 'family tree genealogy ancestry ancestors descendants parents children spouse generations dynasty royal mythology characters',
    shape: `{
  title?: string
  note?: md
  focus?: string               // someone lit up at first (their id or name)
  people: {
    id?: string                // what others name them by (their name unless set)
    name: string
    born?: string | number     // a year, or as you write it: "c. 63 BC"
    died?: string | number
    role?: string              // "Physicist", "God of the sea"
    parents?: string[]         // ids or names, one or two
    partners?: string[]        // ids or names (two with a child together are joined anyway)
    image?: image
    note?: md
    url?: url
  }[]
}`,
    example: {
      title: 'The Curies: a family of Nobel prizes',
      note: 'Five Nobel prizes in three generations, counting Marie’s two.',
      people: [
        { id: 'eugene', name: 'Eugène Curie', born: 1827, died: 1910, role: 'Doctor' },
        { id: 'sophie', name: 'Sophie-Claire Depouilly', born: 1832, died: 1897, partners: ['eugene'] },
        { id: 'wladyslaw', name: 'Władysław Skłodowski', born: 1832, died: 1902, role: 'Physics teacher' },
        { id: 'bronislawa', name: 'Bronisława Skłodowska', born: 1835, died: 1878, role: 'Headmistress', partners: ['wladyslaw'] },
        { id: 'jacques', name: 'Jacques Curie', born: 1855, died: 1941, role: 'Physicist', parents: ['eugene', 'sophie'], note: 'Discovered **piezoelectricity** with his brother Pierre in 1880.' },
        { id: 'pierre', name: 'Pierre Curie', born: 1859, died: 1906, role: 'Physicist', parents: ['eugene', 'sophie'], image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Pierre_Curie_by_Dujardin_c1906.jpg/330px-Pierre_Curie_by_Dujardin_c1906.jpg', note: 'Nobel Prize in Physics, 1903.', url: 'https://en.wikipedia.org/wiki/Pierre_Curie' },
        { id: 'marie', name: 'Marie Skłodowska-Curie', born: 1867, died: 1934, role: 'Physicist and chemist', parents: ['wladyslaw', 'bronislawa'], partners: ['pierre'], image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/Marie_Curie_c._1920s.jpg/330px-Marie_Curie_c._1920s.jpg', note: 'Nobel Prizes in **Physics (1903)** and **Chemistry (1911)**.', url: 'https://en.wikipedia.org/wiki/Marie_Curie' },
        { id: 'dluska', name: 'Bronisława Dłuska', born: 1865, died: 1939, role: 'Doctor', parents: ['wladyslaw', 'bronislawa'], note: 'Marie’s sister, who helped her come to study in Paris.' },
        { id: 'irene', name: 'Irène Joliot-Curie', born: 1897, died: 1956, role: 'Chemist', parents: ['pierre', 'marie'], image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Ir%C3%A8ne_Joliot-Curie_working_in_1925_%28cropped%29.jpg/330px-Ir%C3%A8ne_Joliot-Curie_working_in_1925_%28cropped%29.jpg', note: 'Nobel Prize in Chemistry, 1935, with Frédéric.', url: 'https://en.wikipedia.org/wiki/Ir%C3%A8ne_Joliot-Curie' },
        { id: 'frederic', name: 'Frédéric Joliot-Curie', born: 1900, died: 1958, role: 'Physicist', partners: ['irene'], image: 'https://upload.wikimedia.org/wikipedia/commons/9/93/Joliot-Curie_Harcourt_1948_3.jpg', note: 'Nobel Prize in Chemistry, 1935, with Irène.' },
        { id: 'eve', name: 'Ève Curie', born: 1904, died: 2007, role: 'Writer', parents: ['pierre', 'marie'], image: 'https://upload.wikimedia.org/wikipedia/commons/7/7c/%C3%88ve_Curie_1937.jpg', note: 'Wrote her mother’s life, *Madame Curie* (1937).' },
        { id: 'labouisse', name: 'Henry Labouisse', born: 1904, died: 1987, role: 'Diplomat', partners: ['eve'], note: 'Accepted the 1965 Nobel Peace Prize for UNICEF, which he led.' },
        { id: 'helene', name: 'Hélène Langevin-Joliot', born: 1927, role: 'Nuclear physicist', parents: ['irene', 'frederic'] },
        { id: 'pierrejoliot', name: 'Pierre Joliot', born: 1932, died: 2026, role: 'Biologist', parents: ['irene', 'frederic'], note: 'Studied how plants capture light in photosynthesis.' },
      ],
    },
  },
  {
    id: 'lineup',
    title: 'Lineup',
    group: 'people',
    use: 'A team’s starters on the pitch or court by formation (football, basketball, rugby, hockey, volleyball), two teams facing, captain, substitutes and coach; a tap on a player shows a note. Who plays where, not the score (match).',
    keywords: 'lineup starting eleven five xi formation 4-3-3 pitch court squad positions football soccer basketball volleyball rotation tactics',
    shape: `{
  title?: string
  sport?: "football" | "basketball" | "rugby" | "hockey" | "field-hockey" | "volleyball"   // football unless set
  note?: md
  home: Team                   // the only team, or the one at the bottom
  away?: Team                  // facing it from the top
}
Team = {
  name?: string
  formation?: string           // "4-3-3", "4-2-3-1", "3-5-2": the lines from the back, the keeper left out
  color?: string               // shirt colour, hex
  players: Player[]            // the starters: keeper first, then line by line from the back
  subs?: Player[]
  coach?: string
}
Player = {
  name: string
  number?: number | string
  position?: string            // "GK", "LB", "RW", "PG", volleyball zone "1"–"6": sides and places follow it
  captain?: boolean
  note?: md                    // shown on a tap
  image?: image
  x?: number                   // 0–100 left to right, and y 0 (own goal) to 100, instead of the formation
  y?: number
}`,
    example: {
      title: 'World Cup final, Lusail, 18 December 2022',
      sport: 'football',
      home: {
        name: 'Argentina',
        formation: '4-3-3',
        color: '#75AADB',
        coach: 'Lionel Scaloni',
        players: [
          { name: 'Emiliano Martínez', number: 23, position: 'GK', note: 'Saved Coman’s penalty in the shoot-out.' },
          { name: 'Nahuel Molina', number: 26, position: 'RB' },
          { name: 'Cristian Romero', number: 13, position: 'RCB' },
          { name: 'Nicolás Otamendi', number: 19, position: 'LCB' },
          { name: 'Nicolás Tagliafico', number: 3, position: 'LB' },
          { name: 'Rodrigo De Paul', number: 7, position: 'RCM' },
          { name: 'Enzo Fernández', number: 24, position: 'CM', note: 'Named the tournament’s best young player.' },
          { name: 'Alexis Mac Allister', number: 20, position: 'LCM' },
          { name: 'Lionel Messi', number: 10, position: 'RW', captain: true, note: 'Two goals, a penalty in the shoot-out, and the Golden Ball.' },
          { name: 'Julián Álvarez', number: 9, position: 'ST' },
          { name: 'Ángel Di María', number: 11, position: 'LW', note: 'Won the first penalty and scored the second goal.' },
        ],
        subs: [
          { name: 'Marcos Acuña', number: 8 },
          { name: 'Gonzalo Montiel', number: 4, note: 'Scored the winning penalty.' },
          { name: 'Leandro Paredes', number: 5 },
          { name: 'Germán Pezzella', number: 6 },
          { name: 'Paulo Dybala', number: 21 },
          { name: 'Lautaro Martínez', number: 22 },
        ],
      },
      away: {
        name: 'France',
        formation: '4-2-3-1',
        color: '#1F2A63',
        coach: 'Didier Deschamps',
        players: [
          { name: 'Hugo Lloris', number: 1, position: 'GK', captain: true },
          { name: 'Jules Koundé', number: 5, position: 'RB' },
          { name: 'Raphaël Varane', number: 4, position: 'RCB' },
          { name: 'Dayot Upamecano', number: 18, position: 'LCB' },
          { name: 'Theo Hernández', number: 22, position: 'LB' },
          { name: 'Aurélien Tchouaméni', number: 8, position: 'RDM' },
          { name: 'Adrien Rabiot', number: 14, position: 'LDM' },
          { name: 'Ousmane Dembélé', number: 11, position: 'RW' },
          { name: 'Antoine Griezmann', number: 7, position: 'CAM' },
          { name: 'Kylian Mbappé', number: 10, position: 'LW', note: 'A hat-trick in a final, and the Golden Boot.' },
          { name: 'Olivier Giroud', number: 9, position: 'ST' },
        ],
        subs: [
          { name: 'Randal Kolo Muani', number: 12 },
          { name: 'Marcus Thuram', number: 26 },
          { name: 'Kingsley Coman', number: 20 },
          { name: 'Eduardo Camavinga', number: 25 },
          { name: 'Youssouf Fofana', number: 13 },
          { name: 'Ibrahima Konaté', number: 24 },
          { name: 'Axel Disasi', number: 3 },
        ],
      },
    },
  },
  {
    id: 'scoreboard',
    title: 'Scoreboard',
    group: 'people',
    use: 'Keeps score of a game, quiz, cards or golf: points by round added with + and − or typed, totals, leader and gaps, a target that names the winner, lowest-wins, undo. For a game being played, not a league table (standings).',
    keywords: 'scoreboard score keeper keeping points tally game night pub quiz trivia cards board game golf darts rounds winner',
    shape: `{
  title?: string
  rules?: md                   // how points work
  players: { name: string, scores?: number[] }[]   // players or teams; scores so far, a number a round
  rounds?: number | string[]   // how many, or their names: ["History", "Music"], ["Hole 1"]
  target?: number              // reaching it ends the game
  lowest?: boolean             // the lowest total wins (golf, hearts)
  unit?: string                // "points", "strokes"
  steps?: number[]             // buttons that add more than 1: [1, 5, 10]
}`,
    example: {
      title: 'Thursday pub quiz',
      rules: 'One point a right answer; each team may **double** one round, chosen before it starts.',
      rounds: ['History', 'Science', 'Music', 'Geography', 'Picture round'],
      unit: 'points',
      steps: [1, 5],
      players: [
        { name: 'Quizzard of Oz', scores: [7, 9, 5] },
        { name: 'The Know-It-Ales', scores: [8, 6, 9] },
        { name: 'Les Quizérables', scores: [6, 10, 6] },
        { name: 'Agatha Quiztie', scores: [9, 7, 4] },
      ],
    },
  },
  {
    id: 'teams',
    title: 'Team maker',
    group: 'people',
    use: 'Splits names into random teams by number or size, balanced by skill, keeping some together or apart; mark who is away, reshuffle, copy or send the teams. For dividing a group, not drawing one name (random picker).',
    keywords: 'team maker random teams generator split names into groups divide balanced skill shuffle sides class students workshop',
    shape: `{
  title?: string
  people: { name: string, skill?: number }[]   // skill: any scale, higher is better
  teams?: number               // how many teams (2)
  size?: number                // or how many a team
  names?: string[]             // the teams' names
  together?: string[][]        // names kept on one team: [["Ana", "Ben"]]
  apart?: string[][]           // names put on different teams
  note?: md
}`,
    example: {
      title: 'Sunday five-a-side',
      people: [
        { name: 'Nikos', skill: 5 },
        { name: 'Elena', skill: 4 },
        { name: 'Sam', skill: 3 },
        { name: 'Priya', skill: 4 },
        { name: 'Marco', skill: 2 },
        { name: 'Aiko', skill: 5 },
        { name: 'Jonas', skill: 3 },
        { name: 'Leila', skill: 2 },
        { name: 'Tom', skill: 1 },
        { name: 'Sofia', skill: 3 },
      ],
      teams: 2,
      names: ['Bibs', 'Shirts'],
      apart: [['Nikos', 'Aiko']],
      together: [['Marco', 'Leila']],
      note: 'Nikos and Aiko are the two who can play in goal.',
    },
  },
];
