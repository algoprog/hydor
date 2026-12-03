// Answer UIs for writing: emails, alternatives to pick from, social posts, changes to a text, a text marked up with notes.
import type { AnswerUiSpec } from './types.ts';

export const WRITING: AnswerUiSpec[] = [
  {
    id: 'email',
    title: 'Email draft',
    group: 'writing',
    use: 'An email ready to send: switch between versions (shorter, firmer…), copy it, or open it in the mail app with everything filled in.',
    keywords: 'email draft write message letter reply follow-up mail compose subject line polite firm template send',
    shape: `{
  to?: string                  // "Mark Ellison <mark@example.com>"; several with commas
  cc?: string
  subject: string
  body: md                     // plain paragraphs; a line break shows as one
  label?: string               // this version's name in the switch ("Polite")
  variants?: { label: string, subject?: string, body: md }[]   // other versions: "Shorter", "Firmer"
}`,
    example: {
      to: 'Mark Ellison <mark.ellison@example.com>',
      subject: 'No heating at Flat 3, 14 Elm Road',
      label: 'Polite',
      body: 'Hi Mark,\n\nThe boiler at Flat 3 stopped heating on **Tuesday 3 November**: the radiators stay cold and the pressure gauge reads zero, even after I re-pressurised it as the manual says.\n\nWith nights near freezing, could you send an engineer **this week**? I’m home Wednesday and Thursday after 2 pm, or the engineer can collect a key from the concierge.\n\nThanks,\nAlex',
      variants: [
        {
          label: 'Firmer',
          subject: 'Second request: no heating at Flat 3, 14 Elm Road',
          body: 'Hi Mark,\n\nI wrote on Tuesday about the boiler at Flat 3, which hasn’t heated since **3 November**, and haven’t heard back.\n\nHeating repairs fall to the landlord (section 11 of the Landlord and Tenant Act 1985), and with temperatures near freezing this is now urgent. Please tell me by **Friday 13 November** when an engineer will come.\n\nRegards,\nAlex',
        },
        {
          label: 'Shorter',
          body: 'Hi Mark,\n\nThe boiler at Flat 3 has given no heat since 3 November (the pressure reads zero, even after re-pressurising). Could an engineer come this week? I’m in Wednesday and Thursday after 2 pm.\n\nThanks,\nAlex',
        },
      ],
    },
  },
  {
    id: 'variants',
    title: 'Options to pick from',
    group: 'writing',
    use: 'Alternatives to choose from (names, headlines, taglines, replies), each with a note and its length against a limit: copy one, or pick it to reply.',
    keywords: 'options alternatives variants ideas names headlines taglines slogans subject lines titles captions choose pick wording',
    shape: `{
  title?: string
  kind?: string                // what they are: "Subject lines", "Names"
  items: { text: string, note?: md, tag?: string }[]   // 3 to 10; tag: a short label ("Playful")
  limit?: number               // the most characters each may have: lengths show against it
}`,
    example: {
      title: 'The November newsletter',
      kind: 'Subject lines',
      limit: 50,
      items: [
        {
          text: 'Five slow Sunday recipes for colder days',
          tag: 'Safe',
          note: 'Plain and useful: what a list of home cooks opens.',
        },
        {
          text: 'Soup season starts now',
          tag: 'Short',
          note: 'Reads whole even in a narrow phone inbox.',
        },
        {
          text: 'The one-pot dinner readers made 3,000 times',
          tag: 'Proof',
          note: 'The number does the persuading.',
        },
        { text: 'Your weekend, sorted: a stew, a loaf, a pie', tag: 'Playful' },
        {
          text: 'Is this the easiest bread you will ever bake?',
          tag: 'Curious',
          note: 'Questions lift opens; make sure the recipe lives up to it.',
        },
        {
          text: 'What we are cooking this November, and why you should too',
          tag: 'Long',
          note: 'Over the limit: a phone’s inbox cuts the end off.',
        },
      ],
    },
  },
  {
    id: 'social-post',
    title: 'Social media post',
    group: 'writing',
    use: 'Posts or a thread previewed as the platform shows them (X, LinkedIn, Instagram, Threads, Bluesky, Facebook, Mastodon), with each one’s length against its limit and a copy button.',
    keywords: 'social media post tweet thread linkedin instagram caption threads bluesky facebook mastodon announcement character limit',
    shape: `{
  platform?: "x" | "linkedin" | "instagram" | "threads" | "bluesky" | "facebook" | "mastodon"   // x unless set
  author?: { name: string, handle?: string, avatar?: image, headline?: string }   // headline: LinkedIn's line under the name
  posts: {
    text: string               // as it will be posted: line breaks, #tags, @names and links as written
    image?: image
    alt?: string               // the picture's description
    note?: md                  // advice for this one, not posted ("Post at 9 am")
  }[]                          // several make a thread, in order
}`,
    example: {
      platform: 'x',
      author: { name: 'Priya Raman', handle: '@priyaraman_dev' },
      posts: [
        {
          text: 'We cut our CI from 22 minutes to 6 without new hardware. Four changes did almost all of it 🧵',
          note: 'Pin this one: it carries the thread.',
        },
        {
          text: '1/ Cache dependencies by lockfile hash, not by branch.\n\nCache hits went from 40% to 95%, which alone saved 7 minutes.',
        },
        {
          text: '2/ Split the tests by timing data, not by file count. Our eight shards now finish within 20 seconds of each other.',
        },
        {
          text: '3/ Run lint and type checks next to the tests instead of before them. A red lint still fails the build; it just doesn’t hold up the queue.',
        },
        {
          text: '4/ Skip the Docker build on pull requests that don’t touch its inputs. Most of ours skip it now.\n\nThe full write-up, with configs: https://example.com/blog/faster-ci #DevOps',
          note: 'Links cut reach on X: you could move this one to a reply.',
        },
      ],
    },
  },
  {
    id: 'diff',
    title: 'Changes to a text',
    group: 'writing',
    use: 'What changed between two versions of a text or code, marked word by word for prose or line by line for code, inline or side by side.',
    keywords: 'diff changes edits compare versions before after revision proofread track changes rewrite redline code changes',
    shape: `{
  title?: string
  before: string
  after: string
  lang?: string                // a code language ("ts", "python"): compared line by line; prose ("text", the default) word by word
  notes?: md[]                 // what changed and why
}`,
    example: {
      title: 'The opening announcement, edited',
      before:
        'The new library opens on Saturday the 14th. There will be a ribbon cutting at 10am, followed by tours of the building, a story time for kids and free coffee from the cafe next door. Parking is limited so we recommend to come by bus or bike.',
      after:
        'The new library opens on Saturday 14 November. A ribbon-cutting at 10 am starts the day, followed by building tours, story time for children and free coffee from the café next door. Parking is limited, so we recommend coming by bus or bike.',
      notes: ['The full date, so nobody has to work out which month.', '“We recommend coming”, not “to come”: *recommend* takes the *-ing* form.', 'A comma before *so* when it joins two full sentences.'],
    },
  },
  {
    id: 'citation',
    title: 'Citation',
    group: 'writing',
    use: 'A reference written out in APA, MLA, Chicago, IEEE, Harvard and BibTeX from its details, with how to cite it in the text; copy each.',
    keywords: 'citation reference cite bibliography apa mla chicago ieee harvard bibtex works cited paper doi reference list',
    shape: `{
  title?: string
  source: Source
  sources?: Source[]           // instead of source: several, as a reference list
  styles?: ("apa" | "mla" | "chicago" | "ieee" | "harvard" | "bibtex")[]   // all unless set
}
Source = {
  type: "article" | "book" | "chapter" | "conference" | "web" | "thesis" | "report"
  authors: string[]            // "Last, First Middle"; an organisation as its name
  title: string                // in sentence case, proper nouns capitalised: the styles that want title case make it
  container?: string           // the journal; a chapter's book; the proceedings; the website
  year: number
  month?: number               // 1–12
  volume?: string
  issue?: string
  pages?: string               // "4171–4186"
  publisher?: string           // a thesis: its university
  place?: string               // the publisher's city, or the conference's
  editors?: string[]           // "Last, First"
  edition?: number
  number?: string              // a report's number
  degree?: "phd" | "masters"   // a thesis
  doi?: string                 // "10.18653/v1/N19-1423"
  url?: url
  accessed?: date              // when a web page was read
}`,
    example: {
      title: 'The BERT paper',
      source: {
        type: 'conference',
        authors: ['Devlin, Jacob', 'Chang, Ming-Wei', 'Lee, Kenton', 'Toutanova, Kristina'],
        title: 'BERT: Pre-training of deep bidirectional transformers for language understanding',
        container: 'Proceedings of the 2019 Conference of the North American Chapter of the Association for Computational Linguistics: Human Language Technologies, Volume 1 (Long and Short Papers)',
        editors: ['Burstein, Jill', 'Doran, Christy', 'Solorio, Thamar'],
        year: 2019,
        month: 6,
        pages: '4171–4186',
        publisher: 'Association for Computational Linguistics',
        place: 'Minneapolis, Minnesota',
        doi: '10.18653/v1/N19-1423',
        url: 'https://aclanthology.org/N19-1423/',
      },
    },
  },
  {
    id: 'annotated-text',
    title: 'Annotated text',
    group: 'writing',
    use: 'A text with passages marked: tap one to read its note (a correction, a comment, a meaning) and its suggested change, filter notes by kind, and copy the text with every change made.',
    keywords: 'annotated text feedback corrections proofread grammar mistakes markup comments close reading highlights edit review essay sentences',
    shape: `{
  title?: string
  text: string                   // the text as it is, word for word (plain text; line breaks kept)
  notes: {
    quote: string                // the exact words of text the note is about
    at?: number                  // which time quote appears, from 1, when it appears more than once
    kind?: string                // "grammar", "spelling", "word choice", "clarity", "style", "tone", "fact", "strength"…: colours it and filters
    tone?: tone                  // its colour, when kind does not say
    note: md                     // why
    fix?: string                 // what to write instead ("" to cut it)
  }[]
  summary?: md                   // an overall comment
  language?: string              // the text's language ("es", "fr-FR"), for reading it aloud
}`,
    example: {
      title: 'Your cover letter, marked up',
      text: 'I am writing to apply for the Marketing Coordinator position at Brightside Coffee. I have worked in marketing since 3 years, and in that time I have grew our newsletter from 800 to 5,000 subscribers.\n\nI am very passionate about coffee and I think that I would be a really good fit for your team. In my current role I done everything from planning campaigns to writing the copy, which has taught me to be organised, and to work with deadlines.\n\nI look forward to hearing from you at your earliest convenience.',
      notes: [
        { quote: 'since 3 years', kind: 'grammar', note: 'Use **for** with a length of time (*for 3 years*) and **since** with a starting point (*since 2023*).', fix: 'for 3 years' },
        { quote: 'have grew', kind: 'grammar', note: 'After *have*, use the past participle: *have grown*.', fix: 'have grown' },
        { quote: 'our newsletter from 800 to 5,000 subscribers', kind: 'strength', note: 'A real number, and the strongest line in the letter: keep it, and put it first if you can.' },
        { quote: 'very', kind: 'word choice', note: '*Very passionate* is a phrase every cover letter has. Say it plainly, and let the examples show it.', fix: '' },
        { quote: 'I think that I would be a really good fit', kind: 'clarity', note: 'Drop *I think that* and *really*: hedging makes the claim weaker, and the sentence shorter without them.', fix: 'I would be a good fit' },
        { quote: 'I done', kind: 'grammar', note: 'The past of *do* is *did*; *done* needs *have* before it (*I have done*).', fix: 'I did' },
        { quote: 'organised, and to work with deadlines', kind: 'style', note: 'No comma before *and* when it joins two short items, and people work **to** deadlines, not *with* them.', fix: 'organised and to work to deadlines' },
        { quote: 'at your earliest convenience', kind: 'tone', note: 'Formal to the point of stiff. The sentence closes just as well without it.', fix: '' },
      ],
      summary: 'A clear letter with one standout fact. Most of the changes are small **grammar** slips in the first two sentences: fix those and it reads as confident as the numbers deserve.',
      language: 'en',
    },
  },
  {
    id: 'drafts',
    title: 'Texts to copy',
    group: 'writing',
    use: 'Several separate texts, each for somewhere (replies to issues, messages, a forum post, announcements): destination link and platform, text as written, length against a limit, Copy and a Done tick, and Copy all.',
    keywords: 'drafts texts to copy replies github issues messages forum post announcement copy button paste',
    shape: `{
  title?: string
  kind?: string                // what they are: "Replies to post", "Announcements"
  limit?: number               // the most characters each may have, unless an item sets its own
  items: {
    text: md                   // as it will be posted; Markdown is shown rendered and copied as plain text or as Markdown
    title?: string             // "Reply to #412: the crash on start"
    url?: url                  // where it goes: the issue, the thread, the submit page
    where?: string             // the destination in words ("Issue #412 in acme/tidewater")
    platform?: string          // "GitHub", "Reddit", "Hacker News", "LinkedIn": its icon is chosen from the url or this
    limit?: number
    note?: md                  // advice for this one, not part of the text ("Post it after the release")
  }[]
}`,
    example: {
      title: 'Announcing Tidewater 2.0',
      kind: 'Posts to publish',
      items: [
        {
          title: 'Show HN',
          platform: 'Hacker News',
          url: 'https://news.ycombinator.com/submit',
          limit: 80,
          text: 'Show HN: Tidewater 2.0, a backup tool that restores in one command',
          note: 'Post on a weekday morning (US Eastern), and stay for the first hour of comments.',
        },
        {
          title: 'r/selfhosted',
          platform: 'Reddit',
          url: 'https://www.reddit.com/r/selfhosted/submit',
          text: 'I have been working on **Tidewater** for two years: encrypted, deduplicated backups to any S3 bucket or a plain folder, and one command to bring a whole machine back.\n\n2.0 adds:\n\n- a **web page** for browsing snapshots\n- restores that **resume** after a dropped connection\n- 4x faster first backups (a rewritten chunker)\n\nIt is MIT-licensed and a single binary. I would love to hear what breaks on your setup.',
          note: 'Read the subreddit rules on self-promotion first: they ask for a flair.',
        },
        {
          title: 'Reply to the 2.0 question',
          platform: 'GitHub',
          where: 'Issue #412 in acme/tidewater',
          text: 'Thanks for the report. The crash on start comes from the old config file: 2.0 reads `repo.toml` instead of `config.json`.\n\nRunning `tidewater migrate` converts it in place and keeps a copy as `config.json.bak`. If it still fails after that, please paste the output of `tidewater doctor`.',
        },
        {
          title: 'LinkedIn',
          platform: 'LinkedIn',
          url: 'https://www.linkedin.com/feed/',
          limit: 3000,
          text: 'After two years of evenings and weekends, Tidewater 2.0 is out.\n\nIt is the backup tool I wanted when my own laptop died: encrypted, small, and able to bring a machine back with one command.\n\nWhat I learned building it: restore speed matters more than backup speed, and nobody tests a restore until they need one.\n\nThe code is open source: link in the first comment.',
        },
      ],
    },
  },
  {
    id: 'template',
    title: 'Fill-in template',
    group: 'writing',
    use: 'A text with {placeholders} filled in fields above it (text, long text, number, date or choice), previewed live with missing ones flagged, then copied, opened in mail or sent. For letters, requests and prompts.',
    keywords: 'template placeholders form letter email message adapt prompt merge fields variables customise',
    shape: `{
  title?: string
  kind?: string                // "Reference request"
  template: string             // the text with {placeholders}: {name}, {company}; a {{double}} brace works too; a placeholder used twice is filled once
  fields?: {
    key: string                // the placeholder's name, as written between the braces ("company"); shown as its label unless one is given
    label?: string
    type?: "text" | "long" | "number" | "date" | "choice"   // text unless set
    options?: string[]         // for a choice
    value?: string             // the first value (a date as YYYY-MM-DD)
    hint?: string              // shown in the empty box
    optional?: boolean         // an empty one is left out instead of flagged
  }[]                          // placeholders without a field here get a plain text field
  to?: string                  // for an email: its address (the mail button opens a message with it)
  subject?: string             // may have placeholders too
}`,
    example: {
      title: 'Ask a former manager to be a reference',
      kind: 'Email',
      to: 'dana.okafor@example.com',
      subject: 'Reference request: {your name}',
      template: 'Dear {recipient},\n\nI hope you are well. I am applying for the {position} role at {company} and would be grateful if you would act as one of my references. We worked together at {previous company} from {start date} to {end date}, where I {achievement}.\n\nThe employer will contact you {how}, and they need to hear from you by {deadline}. I am happy to send my CV and the job description first, so that you know what they are looking for.\n\nThank you for considering it,\n{your name}',
      fields: [
        { key: 'recipient', label: 'Their first name', value: 'Dana' },
        { key: 'your name', value: 'Sam Rivera' },
        { key: 'position', label: 'The role', hint: 'Senior data analyst' },
        { key: 'company', label: 'The new company', value: 'Brightwater Health' },
        { key: 'previous company', value: 'Northfield Analytics' },
        { key: 'start date', type: 'date', value: '2021-03-01' },
        { key: 'end date', type: 'date', value: '2024-08-30' },
        { key: 'achievement', type: 'long', hint: 'what you did that they will remember', value: 'built the forecasting dashboard the whole sales team used each week' },
        { key: 'how', label: 'How they will contact them', type: 'choice', options: ['by email', 'by phone', 'through an online form'], value: 'by email' },
        { key: 'deadline', type: 'date' },
      ],
    },
  },
  {
    id: 'readability',
    title: 'Readability',
    group: 'writing',
    use: 'A text’s readability worked out in the browser: Flesch ease, grade, Gunning fog and SMOG, reading time, long sentences, hard words and passive voice marked, paragraph grades, editable. English formulas.',
    keywords: 'readability reading level flesch kincaid gunning fog smog plain language passive voice reading time',
    shape: `{
  title?: string
  text: string                 // the text to score, as it is written (paragraphs by blank lines)
  target_grade?: number        // the grade it should be at or under (8 for the general public)
  language?: string            // "en" unless set: the formulas are English; for another language the card says the scores are rough
  note?: md
}`,
    example: {
      title: 'A notice to tenants, before and after plain-language edits',
      target_grade: 8,
      text: 'The tenant is hereby notified that the maintenance of the building’s heating infrastructure will be undertaken by the contractor on the dates specified below, and that access to individual apartments may be required in order that the necessary inspections can be performed in accordance with the relevant regulations.\n\nIf you are unable to be present on the day, a key can be left with the concierge. Your apartment will not be entered unless it is absolutely necessary.\n\nThe work will take about two days. You may notice that the hot water is turned off for a few hours each morning. We are sorry for the trouble this causes, and we thank you for your patience.',
      note: 'The first paragraph is one sentence of 47 words and mostly passive. Splitting it and using plain verbs brings it from college level to about 8th grade.',
    },
  },
];
