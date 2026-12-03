// Answer UIs for code: code in tabs, a playground to run code in, a walkthrough of code and a program's run step by step, commands, API endpoints, errors, test results, JSON, regular expressions, shortcuts, repositories.
import type { AnswerUiSpec } from './types.ts';

export const CODE: AnswerUiSpec[] = [
  {
    id: 'code',
    title: 'Code in tabs',
    group: 'code',
    use: 'The same snippet in several languages, or several files that go together, in tabs: highlighted, each with a copy button.',
    keywords: 'code snippet example tabs languages files python javascript typescript go rust syntax highlighting source sample',
    shape: `{
  title?: string
  tabs: { label: string, lang: string, code: string }[]   // label: "Python", "app.ts"; lang: "python", "ts", "bash"…
  note?: md
}`,
    example: {
      title: 'Fetch JSON with a 10-second timeout',
      tabs: [
        {
          label: 'Python',
          lang: 'python',
          code: 'import requests\n\nresp = requests.get("https://api.github.com/repos/python/cpython", timeout=10)\nresp.raise_for_status()\nrepo = resp.json()\nprint(repo["stargazers_count"])\n',
        },
        {
          label: 'JavaScript',
          lang: 'js',
          code: 'const res = await fetch("https://api.github.com/repos/python/cpython", {\n  signal: AbortSignal.timeout(10_000),\n});\nif (!res.ok) throw new Error(`HTTP ${res.status}`);\nconst repo = await res.json();\nconsole.log(repo.stargazers_count);\n',
        },
        {
          label: 'Go',
          lang: 'go',
          code: 'client := &http.Client{Timeout: 10 * time.Second}\nresp, err := client.Get("https://api.github.com/repos/python/cpython")\nif err != nil {\n\tlog.Fatal(err)\n}\ndefer resp.Body.Close()\nif resp.StatusCode != http.StatusOK {\n\tlog.Fatalf("HTTP %d", resp.StatusCode)\n}\n\nvar repo struct {\n\tStars int `json:"stargazers_count"`\n}\nif err := json.NewDecoder(resp.Body).Decode(&repo); err != nil {\n\tlog.Fatal(err)\n}\nfmt.Println(repo.Stars)\n',
        },
        {
          label: 'curl',
          lang: 'bash',
          code: 'curl --fail --silent --max-time 10 \\\n  https://api.github.com/repos/python/cpython | jq .stargazers_count\n',
        },
      ],
      note: 'Each one stops at an HTTP error instead of reading an error page as JSON.',
    },
  },
  {
    id: 'commands',
    title: 'Commands to run',
    group: 'code',
    use: 'Shell commands to run in order, each with a copy button, what it does and what it prints, in tabs per operating system; copied steps are ticked off.',
    keywords: 'commands terminal shell steps install setup run cli bash powershell macos windows linux instructions copy paste',
    shape: `{
  title?: string
  os?: { label: string, steps: Step[] }[]    // a tab each: "macOS", "Windows", "Linux"
  steps?: Step[]                            // when they are the same everywhere
  note?: md
}
Step = { cmd: string, note?: md, output?: string }   // cmd: one command (several lines for one step are fine); output: what it prints`,
    example: {
      title: 'Set up a virtual environment for the project',
      os: [
        {
          label: 'macOS and Linux',
          steps: [
            {
              cmd: 'python3 -m venv .venv',
              note: 'Makes the environment in a `.venv` folder inside the project.',
            },
            {
              cmd: 'source .venv/bin/activate',
              note: 'Your prompt now starts with `(.venv)`.',
            },
            {
              cmd: 'python -m pip install -r requirements.txt',
              output: 'Successfully installed certifi-2025.10.5 charset-normalizer-3.4.4 idna-3.11 requests-2.32.5 urllib3-2.5.0',
            },
            {
              cmd: 'deactivate',
              note: 'When you are done: back to the system’s Python.',
            },
          ],
        },
        {
          label: 'Windows',
          steps: [
            {
              cmd: 'py -m venv .venv',
              note: 'Makes the environment in a `.venv` folder inside the project.',
            },
            {
              cmd: '.venv\\Scripts\\Activate.ps1',
              note: 'If PowerShell refuses to run it, allow scripts for your account once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.',
            },
            {
              cmd: 'python -m pip install -r requirements.txt',
              output: 'Successfully installed certifi-2025.10.5 charset-normalizer-3.4.4 idna-3.11 requests-2.32.5 urllib3-2.5.0',
            },
            {
              cmd: 'deactivate',
              note: 'When you are done: back to the system’s Python.',
            },
          ],
        },
      ],
    },
  },
  {
    id: 'api',
    title: 'API endpoint',
    group: 'code',
    use: 'An HTTP endpoint’s reference: method and path, authentication, parameters by where they go, an example request, and each response with its body.',
    keywords: 'api endpoint rest http request response parameters method get post route reference documentation status codes json',
    shape: `{
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  path: string                 // "/repos/{owner}/{repo}/issues": {names} or :names are its path parameters
  summary?: md
  auth?: string                // "Bearer token with Issues: write"
  params?: { name: string, in: "path" | "query" | "body" | "header", type: string, required?: boolean, description?: md }[]
  request?: { lang?: string, code: string }   // an example: curl, fetch…
  responses?: { status: number, description?: md, body?: string }[]   // body: JSON or text
}`,
    example: {
      method: 'POST',
      path: '/repos/{owner}/{repo}/issues',
      summary: 'Opens an issue in a repository. Anyone who can read the repository can open one, unless issues are turned off there.',
      auth: 'Bearer token; a fine-grained one needs Issues: write',
      params: [
        {
          name: 'owner',
          in: 'path',
          type: 'string',
          required: true,
          description: 'The account that owns the repository.',
        },
        {
          name: 'repo',
          in: 'path',
          type: 'string',
          required: true,
          description: 'The repository’s name, without `.git`.',
        },
        {
          name: 'X-GitHub-Api-Version',
          in: 'header',
          type: 'string',
          description: 'The API version to use: `2022-11-28`.',
        },
        {
          name: 'title',
          in: 'body',
          type: 'string',
          required: true,
          description: 'The issue’s title.',
        },
        {
          name: 'body',
          in: 'body',
          type: 'string',
          description: 'What the issue says, in Markdown.',
        },
        {
          name: 'labels',
          in: 'body',
          type: 'string[]',
          description: 'Labels to add. Only people with push access can set them; for others they are quietly dropped.',
        },
        {
          name: 'assignees',
          in: 'body',
          type: 'string[]',
          description: 'Logins of the people to assign.',
        },
      ],
      request: {
        lang: 'bash',
        code: 'curl -L -X POST \\\n  -H "Accept: application/vnd.github+json" \\\n  -H "Authorization: Bearer $GITHUB_TOKEN" \\\n  -H "X-GitHub-Api-Version: 2022-11-28" \\\n  https://api.github.com/repos/octocat/Hello-World/issues \\\n  -d \'{"title":"Login page fails on Safari","body":"Signing in shows a blank page.","labels":["bug"]}\'',
      },
      responses: [
        {
          status: 201,
          description: 'Created: the new issue, with its number and address.',
          body: '{"id":2981764531,"number":1347,"title":"Login page fails on Safari","state":"open","html_url":"https://github.com/octocat/Hello-World/issues/1347","labels":[{"name":"bug"}],"user":{"login":"octocat"},"created_at":"2026-11-07T14:02:11Z"}',
        },
        {
          status: 404,
          description: 'Not found: the repository doesn’t exist, or the token can’t see it.',
        },
        {
          status: 410,
          description: 'Gone: issues are turned off in this repository.',
        },
        {
          status: 422,
          description: 'Validation failed: a field is missing or wrong.',
          body: '{"message":"Validation Failed","errors":[{"resource":"Issue","code":"missing_field","field":"title"}],"documentation_url":"https://docs.github.com/rest/issues/issues#create-an-issue","status":"422"}',
        },
      ],
    },
  },
  {
    id: 'error',
    title: 'Error explained',
    group: 'code',
    use: 'An error message explained: its likely causes from most to least likely, the fix for each with code, how to avoid it next time, and links.',
    keywords: 'error exception traceback stack trace bug crash fix debug troubleshoot why failing message cause solution',
    shape: `{
  error: string                // the message as it appeared (a traceback's lines too)
  where?: string               // what printed it: "python app.py (Python 3.12, macOS)"
  causes: {
    cause: md
    likelihood?: "high" | "medium" | "low"
    fix: md
    code?: string              // a command or code for the fix
    lang?: string
  }[]                          // the most likely first
  prevent?: md[]
  docs?: { label: string, url: url }[]
}`,
    example: {
      error: 'Traceback (most recent call last):\n  File "/Users/sam/weather/app.py", line 1, in <module>\n    import requests\nModuleNotFoundError: No module named \'requests\'',
      where: 'python app.py (Python 3.12, macOS)',
      causes: [
        {
          cause: '**requests** isn’t installed in the Python that runs the script.',
          likelihood: 'high',
          fix: 'Install it with that same Python, so the installer and the script agree:',
          code: 'python -m pip install requests',
          lang: 'bash',
        },
        {
          cause: 'It is installed in a virtual environment that isn’t active.',
          likelihood: 'medium',
          fix: 'Activate the environment, then run the script again:',
          code: 'source .venv/bin/activate\npython app.py',
          lang: 'bash',
        },
        {
          cause: 'Your editor runs a different Python from your terminal.',
          likelihood: 'medium',
          fix: 'In VS Code, run **Python: Select Interpreter** (Ctrl+Shift+P) and pick the one in `.venv`.',
        },
        {
          cause: 'The install from `requirements.txt` stopped partway.',
          likelihood: 'low',
          fix: 'Run it again and read the first error it prints:',
          code: 'python -m pip install -r requirements.txt',
          lang: 'bash',
        },
      ],
      prevent: [
        'Install with `python -m pip`, never a bare `pip`: that one may belong to another Python.',
        'Keep one virtual environment per project, with its packages listed in `requirements.txt`.',
        'When something imports on one computer but not another, compare `which python` (`where python` on Windows).',
      ],
      docs: [
        {
          label: 'Installing packages',
          url: 'https://packaging.python.org/en/latest/tutorials/installing-packages/',
        },
        {
          label: 'venv: virtual environments',
          url: 'https://docs.python.org/3/library/venv.html',
        },
      ],
    },
  },
  {
    id: 'tests',
    title: 'Test results',
    group: 'code',
    use: 'A test run at a glance: passed, failed and skipped counts, each failure to open with its message and trace, and results by suite.',
    keywords: 'test results test run passed failed skipped failures pytest jest vitest ci unit tests suite coverage report',
    shape: `{
  title?: string               // the run: "vitest, web app"
  passed: number
  failed: number
  skipped?: number
  duration?: string            // "38.2 s"
  failures?: { name: string, file?: string, message: string, trace?: string }[]   // file: "src/cart/total.test.ts:48"
  suites?: { name: string, passed: number, failed: number, skipped?: number }[]
}`,
    example: {
      title: 'vitest run, web app',
      passed: 214,
      failed: 3,
      skipped: 4,
      duration: '38.2 s',
      failures: [
        {
          name: 'cart total › applies a percentage coupon after tax',
          file: 'src/cart/total.test.ts:48',
          message: 'AssertionError: expected 107.99 to be 108 // Object.is equality',
          trace: '- Expected\n+ Received\n\n- 108\n+ 107.99\n\n ❯ src/cart/total.test.ts:52:31\n ❯ src/cart/total.ts:31:10',
        },
        {
          name: 'useDebounce › fires once after the delay',
          file: 'src/hooks/useDebounce.test.ts:21',
          message: 'Error: Test timed out in 5000ms.',
          trace: 'If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".\n ❯ src/hooks/useDebounce.test.ts:21:3',
        },
        {
          name: 'LoginForm › shows an error for a wrong password',
          file: 'src/auth/LoginForm.test.tsx:63',
          message: 'TestingLibraryElementError: Unable to find an element with the text: /wrong email or password/i',
          trace: 'Ignored nodes: comments, script, style\n<body>\n  <div>\n    <form aria-label="Sign in">…</form>\n  </div>\n</body>\n ❯ src/auth/LoginForm.test.tsx:71:25',
        },
      ],
      suites: [
        { name: 'src/api', passed: 62, failed: 0, skipped: 2 },
        { name: 'src/cart', passed: 48, failed: 1 },
        { name: 'src/components', passed: 46, failed: 0 },
        { name: 'src/hooks', passed: 31, failed: 1, skipped: 2 },
        { name: 'src/auth', passed: 27, failed: 1 },
      ],
    },
  },
  {
    id: 'json',
    title: 'JSON viewer',
    group: 'code',
    use: 'JSON as a tree to open and close level by level, with sizes of what is folded; copy any value or its path.',
    keywords: 'json viewer tree explorer api response data structure object array inspect nested keys values path payload',
    shape: `{
  title?: string               // what it is: "GET /v1/orders/ord_9Lk2mQ"
  data: any                    // the JSON value itself
  open?: number                // how many levels start open (2 unless set)
}`,
    example: {
      title: 'GET /v1/orders/ord_9Lk2mQ',
      data: {
        id: 'ord_9Lk2mQ',
        status: 'shipped',
        created: '2026-11-05T09:41:27Z',
        customer: {
          name: 'Dana Whitfield',
          email: 'dana@example.com',
          vip: true,
        },
        items: [
          {
            sku: 'MUG-CER-12',
            name: 'Ceramic mug, 12 oz',
            qty: 2,
            price: 14.5,
          },
          {
            sku: 'BEAN-ETH-250',
            name: 'Ethiopia Guji, whole bean, 250 g',
            qty: 1,
            price: 16,
          },
          {
            sku: 'FILT-V60-100',
            name: 'Paper filters, size 02 (100)',
            qty: 1,
            price: 6.25,
          },
        ],
        shipping: {
          carrier: 'UPS',
          tracking: '1Z999AA10123456784',
          eta: '2026-11-09',
          address: {
            line1: '41 Orchard St',
            city: 'Amherst',
            region: 'MA',
            postal: '01002',
            country: 'US',
          },
        },
        totals: {
          subtotal: 51.25,
          shipping: 0,
          tax: 3.2,
          total: 54.45,
          currency: 'USD',
        },
        gift_note: null,
        tags: ['first-order', 'free-shipping'],
      },
    },
  },
  {
    id: 'regex',
    title: 'Regular expression',
    group: 'code',
    use: 'A regular expression taken apart piece by piece, with a tester: edit the sample text and every match, and what it captured, lights up.',
    keywords: 'regex regular expression pattern match explain tester validate capture groups find replace syntax',
    shape: `{
  pattern: string              // as JavaScript reads it, without slashes (backslashes doubled in JSON)
  flags?: string               // "i", "m", "s", "u"
  explain: { part: string, meaning: md }[]   // the pattern's pieces in order, each exactly as it appears in it
  tests?: string[]             // sample lines for the tester, matching and not
}`,
    example: {
      pattern: '\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])\\b',
      explain: [
        {
          part: '\\b',
          meaning: 'A word boundary: the date can’t be glued to other letters or digits.',
        },
        {
          part: '(?<year>\\d{4})',
          meaning: 'The **year**: any four digits, captured as *year*.',
        },
        { part: '-', meaning: 'A hyphen.' },
        {
          part: '(?<month>0[1-9]|1[0-2])',
          meaning: 'The **month**: 01 to 09, or 10 to 12.',
        },
        { part: '-', meaning: 'Another hyphen.' },
        {
          part: '(?<day>0[1-9]|[12]\\d|3[01])',
          meaning: 'The **day**: 01 to 31. It doesn’t know how long each month is, so 30 February passes.',
        },
        {
          part: '\\b',
          meaning: 'Another boundary, so 2026-11-071 doesn’t match.',
        },
      ],
      tests: [
        'Invoice 2026-11-07, paid on 2026-11-09',
        'Due 2026-13-01: there is no 13th month',
        '2026-02-30 slips through: it doesn’t check month lengths',
        '07/11/2026 isn’t written the ISO way, so no match',
        'Build 20261107-1 isn’t a date either',
      ],
    },
  },
  {
    id: 'shortcuts',
    title: 'Keyboard shortcuts',
    group: 'code',
    use: 'Keyboard shortcuts by group, drawn as keys, with a switch between Mac and Windows keys and a filter when there are many.',
    keywords: 'keyboard shortcuts hotkeys keybindings key combinations cheat sheet mac windows vs code editor app keys',
    shape: `{
  title?: string
  app?: string
  groups: {
    name: string
    keys: {
      keys: string             // "Ctrl+Shift+P"; a sequence with a space: "Ctrl+K Ctrl+S"
      mac?: string             // the Mac's, when it differs: "Cmd+Shift+P"
      action: string
    }[]
  }[]
}`,
    example: {
      title: 'The VS Code shortcuts worth learning first',
      app: 'Visual Studio Code',
      groups: [
        {
          name: 'Everyday',
          keys: [
            {
              keys: 'Ctrl+Shift+P',
              mac: 'Cmd+Shift+P',
              action: 'Run any command',
            },
            { keys: 'Ctrl+P', mac: 'Cmd+P', action: 'Open a file by name' },
            {
              keys: 'Ctrl+`',
              mac: 'Ctrl+`',
              action: 'Show or hide the terminal',
            },
            {
              keys: 'Ctrl+B',
              mac: 'Cmd+B',
              action: 'Show or hide the sidebar',
            },
            {
              keys: 'Ctrl+K Ctrl+S',
              mac: 'Cmd+K Cmd+S',
              action: 'Change shortcuts',
            },
          ],
        },
        {
          name: 'Editing',
          keys: [
            {
              keys: 'Ctrl+D',
              mac: 'Cmd+D',
              action: 'Select the next match too',
            },
            {
              keys: 'Ctrl+Alt+Down',
              mac: 'Cmd+Option+Down',
              action: 'Add a cursor below',
            },
            { keys: 'Alt+Up', mac: 'Option+Up', action: 'Move the line up' },
            {
              keys: 'Shift+Alt+Down',
              mac: 'Shift+Option+Down',
              action: 'Copy the line down',
            },
            { keys: 'Ctrl+/', mac: 'Cmd+/', action: 'Comment the line out' },
            {
              keys: 'Shift+Alt+F',
              mac: 'Shift+Option+F',
              action: 'Format the file',
            },
          ],
        },
        {
          name: 'Finding your way',
          keys: [
            { keys: 'F12', action: 'Go to the definition' },
            { keys: 'F2', action: 'Rename a symbol everywhere' },
            {
              keys: 'Ctrl+Shift+O',
              mac: 'Cmd+Shift+O',
              action: 'Go to a function in the file',
            },
            { keys: 'Ctrl+G', mac: 'Ctrl+G', action: 'Go to a line' },
            { keys: 'Alt+Left', mac: 'Ctrl+-', action: 'Go back' },
            {
              keys: 'Ctrl+Shift+F',
              mac: 'Cmd+Shift+F',
              action: 'Search all files',
            },
          ],
        },
      ],
    },
  },
  {
    id: 'repo',
    title: 'Repositories',
    group: 'code',
    use: 'Code repositories as cards: what each is, stars, forks, language, licence, when it last changed, topics, and its install command to copy.',
    keywords: 'github repository repo open source project library package stars forks license install alternatives tools',
    shape: `{
  title?: string
  repos: {
    name: string               // "owner/repo"
    url: url
    description?: md
    stars?: number
    forks?: number
    language?: string
    license?: string           // "MIT"
    updated?: date             // the last change
    topics?: string[]
    install?: string           // the command that installs it
  }[]
}`,
    example: {
      title: 'Static site generators worth a look',
      repos: [
        {
          name: 'gohugoio/hugo',
          url: 'https://github.com/gohugoio/hugo',
          description: 'The world’s fastest framework for building websites.',
          stars: 86400,
          forks: 7900,
          language: 'Go',
          license: 'Apache-2.0',
          updated: '2026-11-06',
          topics: ['static-site-generator', 'go', 'cms', 'blog-engine'],
          install: 'brew install hugo',
        },
        {
          name: 'withastro/astro',
          url: 'https://github.com/withastro/astro',
          description: 'The web framework for content-driven websites.',
          stars: 55800,
          forks: 3000,
          language: 'TypeScript',
          license: 'MIT',
          updated: '2026-11-07',
          topics: ['static-site-generator', 'islands', 'content', 'ssr'],
          install: 'npm create astro@latest',
        },
        {
          name: '11ty/eleventy',
          url: 'https://github.com/11ty/eleventy',
          description: 'A simpler site generator. Transforms a directory of templates (of varying types) into HTML.',
          stars: 18900,
          forks: 520,
          language: 'JavaScript',
          license: 'MIT',
          updated: '2026-11-03',
          topics: ['static-site-generator', 'javascript', 'templates'],
          install: 'npm install @11ty/eleventy',
        },
        {
          name: 'getzola/zola',
          url: 'https://github.com/getzola/zola',
          description: 'A fast static site generator in a single binary with everything built in.',
          stars: 16200,
          forks: 1000,
          language: 'Rust',
          license: 'MIT',
          updated: '2026-10-29',
          topics: ['static-site-generator', 'rust', 'sass', 'single-binary'],
          install: 'brew install zola',
        },
      ],
    },
  },
  {
    id: 'logs',
    title: 'Log viewer',
    group: 'code',
    use: 'Log lines to read: filter by level, search, wrap long lines or not; errors and warnings stand out, chosen words are marked, and they copy.',
    keywords: 'logs log lines viewer server console tail journal syslog levels warnings filter grep kubernetes nginx',
    shape: `{
  title?: string
  source?: string              // where they come from: "checkout-api (Kubernetes, prod)", "/var/log/nginx/error.log"
  lines: string | Line[]       // a string: the lines as printed (each one's time and level are read from it)
  highlight?: string[]         // words to mark wherever they appear: an id, a host
  note?: md
}
Line = { time?: string, level?: "debug" | "info" | "warn" | "error" | "fatal", message: string, source?: string }`,
    example: {
      title: 'checkout-api, the seconds before the outage',
      source: 'checkout-api-7f9c6d · Kubernetes, prod',
      lines: `2026-11-07T14:02:11.204Z INFO  [http] GET /api/cart/ord_9Lk2mQ 200 38ms
2026-11-07T14:02:11.871Z INFO  [http] POST /api/checkout 201 412ms
2026-11-07T14:02:12.015Z DEBUG [db] pool: total=20 idle=2 waiting=0
2026-11-07T14:02:14.330Z WARN  [db] slow query (2,184 ms): SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC
2026-11-07T14:02:15.002Z DEBUG [db] pool: total=20 idle=0 waiting=7
2026-11-07T14:02:16.448Z WARN  [db] pool exhausted: 12 requests waiting for a connection to pg-primary
2026-11-07T14:02:19.517Z ERROR [http] POST /api/checkout 503 5003ms: timeout acquiring a connection from the pool
    at Pool.acquire (node_modules/pg-pool/index.js:208:19)
    at async OrderRepo.create (src/orders/repo.ts:41:18)
    at async checkout (src/routes/checkout.ts:77:21)
2026-11-07T14:02:19.900Z INFO  [http] GET /api/health 200 3ms
2026-11-07T14:02:21.233Z ERROR [payments] charge failed for ord_9Lk2mQ: Stripe answered 502 (try 1 of 3)
2026-11-07T14:02:23.640Z INFO  [payments] charge succeeded for ord_9Lk2mQ on try 2
2026-11-07T14:02:24.118Z ERROR [http] POST /api/checkout 503 5001ms: timeout acquiring a connection from the pool
2026-11-07T14:02:24.702Z WARN  [k8s] readiness probe failed: GET /api/ready answered 503
2026-11-07T14:02:26.015Z FATAL [db] lost connection to pg-primary:5432 (ECONNRESET); exiting so the pod restarts`,
      highlight: ['pg-primary', 'ord_9Lk2mQ'],
      note: 'The pool ran dry three seconds before the first 503: the **slow query** on `orders` holds its connections. An index on `orders (customer_id, created_at)` should end it.',
    },
  },
  {
    id: 'cron',
    title: 'Cron schedule',
    group: 'code',
    use: 'A cron expression explained in words, field by field, with its next runs worked out in its time zone; edit it to try another.',
    keywords: 'cron crontab expression job recurring hourly daily weekly next runs time zone timer github actions',
    shape: `{
  expression: string           // 5 fields (minute hour day month weekday), 6 with seconds first, or @daily, @hourly…
  tz?: string                  // the zone it runs in (IANA): "Europe/Athens"; the device's own unless set
  command?: string             // what it runs: shown as the crontab line to copy
  explain?: { field: string, meaning: md }[]   // your words for each field, in order
  next?: number                // how many next runs to list (5 unless set)
  note?: md
}`,
    example: {
      expression: '*/15 8-18 * * 1-5',
      tz: 'America/Chicago',
      command: 'node /srv/inventory/sync.js',
      explain: [
        { field: '*/15', meaning: 'Every 15 minutes: at :00, :15, :30 and :45.' },
        { field: '8-18', meaning: 'From the 8 am hour to the 6 pm hour, so the last run is at **18:45**.' },
        { field: '*', meaning: 'Any day of the month.' },
        { field: '*', meaning: 'Every month.' },
        { field: '1-5', meaning: 'Monday to Friday: the warehouse is closed at weekends.' },
      ],
      next: 5,
      note: 'Cron reads these times on the server’s clock, set to **Chicago time**; a hosted scheduler such as GitHub Actions would read them in UTC.',
    },
  },
  {
    id: 'walkthrough',
    title: 'Code walkthrough',
    group: 'code',
    use: 'Code explained as a guided tour: numbered steps beside the code, each lighting up the lines it explains; go step by step, or tap a line to open its step.',
    keywords: 'walkthrough code tour explain how this code works annotated lines guided read understand function snippet onboarding teach',
    shape: `{
  title?: string
  file?: string                  // the file's name: "retry.py"
  lang?: string                  // "python", "ts", "go"…; from the file's extension when left out
  code: string                   // the code, its lines numbered from 1 (or from firstLine)
  firstLine?: number             // the first line's number, when the code is part of a longer file
  steps: {
    title: string                // a few words: "Back off, with jitter"
    lines: string                // the lines it explains, numbered as shown: "13-16", "9" or "4-5, 12"
    text: md                     // what they do and why, in a few sentences
  }[]                            // in reading order; a line may belong to no step
  step?: number                  // the step shown first, from 1
}`,
    example: {
      title: 'How fetch_with_retry backs off',
      file: 'retry.py',
      lang: 'python',
      code: 'import random, time\nimport requests\n\ndef fetch_with_retry(url, tries=5, base=0.5, cap=8.0):\n    """GET a URL, retrying on errors and 5xx answers."""\n    for attempt in range(tries):\n        try:\n            r = requests.get(url, timeout=10)\n            if r.status_code < 500:\n                return r\n        except requests.ConnectionError:\n            pass\n        if attempt == tries - 1:\n            break\n        delay = min(cap, base * 2 ** attempt)\n        time.sleep(random.uniform(0, delay))\n    raise RuntimeError(f"gave up on {url} after {tries} tries")\n',
      steps: [
        { title: 'The knobs', lines: '4-5', text: 'Five tries, a first wait of 0.5 s (`base`), and never more than 8 s between tries (`cap`).' },
        { title: 'Try, and keep good answers', lines: '6-10', text: 'Each try is a GET with a 10-second timeout. Anything under 500 comes straight back: a **404** will not fix itself by waiting.' },
        { title: 'A dropped connection is not fatal', lines: '11-12', text: 'It is swallowed, so the loop falls through to the wait and tries again.' },
        { title: 'Back off, with jitter', lines: '13-16', text: 'The wait doubles each time (0.5, 1, 2, 4 s, up to the cap), and a random point inside it is picked, “full jitter”, so a thousand clients that failed together do not all come back at the same instant.' },
        { title: 'Give up loudly', lines: '17', text: 'After the last try it raises an error that names the URL, so the log says what failed.' },
      ],
      step: 4,
    },
  },
  {
    id: 'trace',
    title: 'Run it step by step',
    group: 'code',
    use: 'A program run line by line: the line it is on, its variables with what changed marked, the call stack and the output at each step, with a slider and play; predict the output first.',
    keywords: 'trace execution step through debugger variables call stack recursion loop state visualize python tutor learn programming',
    shape: `{
  title?: string
  lang?: string                  // "python", "javascript"…
  code: string                   // the program, its lines numbered from 1
  steps: {
    line: number                 // the line this step runs
    note?: md                    // what happens, in a few words: "8 is even, so s becomes 8"
    frames?: {                   // the call stack after this step, outermost first ("Global", then each call); left out: as the step before
      name: string
      vars: Record<string, value>  // value: any JSON (a list is drawn as cells, an object as a small table), or { show: string } for text shown as is: "function", "→ nums"
      returns?: value            // what the call hands back, on the step it returns
    }[]
    out?: string                 // what this step prints, added to the output so far
  }[]                            // in the order they run; record a real run (Python's sys.settrace) rather than guess
  predict?: { question?: md, answer: string }   // asked before stepping ("What will it print?" when no question); a typed answer is checked against it
  step?: number                  // the step shown first, from 1
}`,
    example: {
      title: 'Adding up the even numbers',
      lang: 'python',
      code: 'def total(items):\n    s = 0\n    for x in items:\n        if x % 2 == 0:\n            s += x\n    return s\n\nnums = [3, 8, 5, 6]\nprint(total(nums))\n',
      steps: [
        { line: 1, note: 'Python reads the function; nothing in it runs yet.', frames: [{ name: 'Global', vars: { total: { show: 'function' } } }] },
        { line: 8, note: '`nums` is now a list of four numbers.', frames: [{ name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } }] },
        {
          line: 9,
          note: '`total(nums)` is called: a new frame opens, and `items` is the same list as `nums`.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' } } },
          ],
        },
        {
          line: 2,
          note: '`s` starts at 0.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 0 } },
          ],
        },
        {
          line: 3,
          note: '`x` takes the first item, 3.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 0, x: 3 } },
          ],
        },
        { line: 4, note: '`3 % 2 == 0` is False: 3 is odd, so it is skipped.' },
        {
          line: 3,
          note: '`x` takes the next item, 8.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 0, x: 8 } },
          ],
        },
        { line: 4, note: '`8 % 2 == 0` is True: 8 is even.' },
        {
          line: 5,
          note: '`s += x` makes `s` 8.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 8, x: 8 } },
          ],
        },
        {
          line: 3,
          note: '`x` takes the next item, 5.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 8, x: 5 } },
          ],
        },
        { line: 4, note: '5 is odd: skipped.' },
        {
          line: 3,
          note: '`x` takes the last item, 6.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 8, x: 6 } },
          ],
        },
        { line: 4, note: '6 is even.' },
        {
          line: 5,
          note: '`s += x` makes `s` 14.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 14, x: 6 } },
          ],
        },
        { line: 3, note: 'No items left: the loop ends.' },
        {
          line: 6,
          note: '`return s` hands 14 back to the caller.',
          frames: [
            { name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } },
            { name: 'total', vars: { items: { show: '→ nums' }, s: 14, x: 6 }, returns: 14 },
          ],
        },
        { line: 9, note: '`print` shows the 14, and the `total` frame is gone.', frames: [{ name: 'Global', vars: { total: { show: 'function' }, nums: [3, 8, 5, 6] } }], out: '14\n' },
      ],
      predict: { answer: '14' },
      step: 9,
    },
  },
  {
    id: 'playground',
    title: 'Code playground',
    group: 'code',
    use: 'Code to run and change in place: JavaScript, Python or a web page runs in a sealed-off frame with its output under it; edit it and run again, reset it, or send it to be checked.',
    keywords: 'playground run code execute try it sandbox repl editor interactive learn programming snippet python javascript html live console output exercise',
    shape: `{
  title?: string
  language: "javascript" | "python" | "html"   // html: a page with its CSS and scripts, shown as it looks
  code: string
  tasks?: md[]                   // things to try changing
  packages?: string[]            // Python packages to load first (numpy, pandas, matplotlib…: those Pyodide has)
  autorun?: boolean              // run it as soon as it is shown (html runs at once unless false; javascript and python wait for Run unless true)
}`,
    example: {
      title: 'Count the words in a sentence',
      language: 'python',
      code: 'sentence = "the quick brown fox jumps over the lazy dog the end"\n\ncounts = {}\nfor word in sentence.split():\n    counts[word] = counts.get(word, 0) + 1\n\nfor word, n in sorted(counts.items(), key=lambda item: -item[1]):\n    print(word, n)\n',
      tasks: ['Change the sentence and run it again.', 'Print only the words that appear more than once.', 'Sort the words alphabetically instead of by count.'],
      autorun: true,
    },
  },
  {
    id: 'password',
    title: 'Password generator',
    group: 'code',
    use: 'Makes new passwords in the browser, never taken from your data, to your options: length, character sets, symbols a site refuses, or a pronounceable style; shows strength, copies.',
    keywords: 'password generator random strong secure passphrase pronounceable wifi login credentials entropy crack create',
    shape: `{
  title?: string
  note?: md                     // the site's rules, or advice; never a password
  style?: "random" | "pronounceable"   // pronounceable: built from syllables, easier to type and read out
  length?: number               // 20 unless set
  lower?: boolean               // a–z, on unless false
  upper?: boolean               // A–Z
  digits?: boolean              // 0–9
  symbols?: boolean | string    // false for none, or only these ("!@#-_")
  forbid?: string               // characters the site refuses ("<>&\\"")
  avoidAmbiguous?: boolean      // leave out look-alikes (O 0 l 1 I)
  minLength?: number            // the site's limits
  maxLength?: number
  count?: number                // how many to offer, 1 to 8
}`,
    example: {
      title: 'A password for your new bank account',
      note: 'The bank asks for 12 to 32 characters and refuses spaces, quotes and `<` `>`.',
      length: 20,
      symbols: true,
      forbid: '<>"\'',
      avoidAmbiguous: true,
      minLength: 12,
      maxLength: 32,
      count: 3,
    },
  },
  {
    id: 'changelog',
    title: 'Changelog',
    group: 'code',
    use: 'Release notes by version: dates, a summary and changes tagged new, improved, fixed, breaking or security, with links; filter by tag and search. What changed in software or a product.',
    keywords: 'changelog release notes versions releases what’s new updates upgrade fixes breaking changes security history',
    shape: `{
  title?: string
  url?: url                     // the project or its releases page
  note?: md
  versions: {
    version: string
    date?: date
    title?: string
    summary?: md
    url?: url                   // this release's notes
    changes?: {
      type?: "new" | "improved" | "fixed" | "breaking" | "security"
      text: md
      area?: string             // the part it touches: "API", "iOS"
      ref?: string              // what its link says: "#1234", a CVE's number
      url?: url
    }[]
  }[]                           // newest first
}`,
    example: {
      title: 'React 19',
      url: 'https://react.dev/versions',
      versions: [
        {
          version: '19.3.0', date: '2026-09-09', title: 'View Transitions and Fragment Refs', url: 'https://react.dev/blog/2026/09/09/react-19-3',
          summary: 'Two APIs that were experimental are now stable.',
          changes: [
            { type: 'new', text: '`<ViewTransition>` animates elements as they enter, leave, move or resize.', area: 'react', url: 'https://react.dev/reference/react/ViewTransition' },
            { type: 'new', text: 'Support for Trusted Types.', area: 'react-dom' },
            { type: 'improved', text: 'Transitions render independently, so a slow one no longer holds up unrelated ones.', area: 'react', ref: '#37290', url: 'https://github.com/react/react/pull/37290' },
            { type: 'fixed', text: '`useDeferredValue` no longer gets stuck on an old value.', area: 'react', ref: '#36134', url: 'https://github.com/react/react/pull/36134' },
            { type: 'fixed', text: 'A `<ViewTransition>` crash in Mobile Safari.', area: 'react-dom', ref: '#35337', url: 'https://github.com/react/react/pull/35337' },
          ],
        },
        {
          version: '19.2.1', date: '2025-12-03', url: 'https://github.com/react/react/releases/tag/v19.2.1',
          summary: 'A security release: upgrade at once if you use React Server Components.',
          changes: [{ type: 'security', text: 'Fixes a critical remote code execution flaw in React Server Components, rated CVSS 10.0.', ref: 'CVE-2025-55182', url: 'https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components' }],
        },
        {
          version: '19.2.0', date: '2025-10-01', url: 'https://react.dev/blog/2025/10/01/react-19-2',
          changes: [
            { type: 'new', text: '`<Activity />` hides part of the app while keeping its state.' },
            { type: 'new', text: '`useEffectEvent` reads the latest values in an Effect without re-running it.' },
            { type: 'new', text: 'Performance Tracks in Chrome DevTools profiles.' },
            { type: 'improved', text: 'Server rendering reveals Suspense boundaries in batches.' },
          ],
        },
        {
          version: '19.0.0', date: '2024-12-05', title: 'React 19', url: 'https://react.dev/blog/2024/12/05/react-19',
          changes: [
            { type: 'new', text: 'Actions, with `useActionState` and `useOptimistic`.' },
            { type: 'new', text: 'The `use` API reads a promise or context during render.' },
            { type: 'improved', text: '`ref` is a plain prop of function components: no `forwardRef` needed.' },
            { type: 'breaking', text: '`ReactDOM.render` and `ReactDOM.hydrate` are removed: use `createRoot` and `hydrateRoot`.', url: 'https://react.dev/blog/2024/04/25/react-19-upgrade-guide' },
            { type: 'breaking', text: 'String refs are removed, as are `propTypes` and `defaultProps` on function components.', url: 'https://react.dev/blog/2024/04/25/react-19-upgrade-guide' },
          ],
        },
      ],
    },
  },
  {
    id: 'schema',
    title: 'Database schema',
    group: 'code',
    use: 'Database tables with columns, keys, defaults, foreign keys and indexes: relations listed and drawn, search, and Copy as SQL giving CREATE TABLE statements for Postgres, MySQL or SQLite.',
    keywords: 'database schema sql erd entity relationship diagram data model columns foreign key postgres mysql sqlite ddl',
    shape: `{
  title?: string
  note?: md
  dialect?: "postgres" | "mysql" | "sqlite"    // the SQL shown first (postgres unless set)
  tables: {
    name: string
    note?: string
    columns: Column[]
    indexes?: { columns: string[], unique?: boolean, name?: string }[]
  }[]
}
Column = {
  name: string
  type: string                  // "bigserial", "uuid", "text", "varchar(120)", "timestamptz"…
  pk?: boolean                  // the primary key (on several columns: one key of them all)
  nullable?: boolean            // may be NULL; NOT NULL unless true
  unique?: boolean
  default?: string | number | boolean    // as SQL ("now()"); a plain word is quoted
  fk?: string                   // "table.column" it points to
  onDelete?: "cascade" | "set null" | "restrict"
  note?: string
}`,
    example: {
      title: 'A small library’s loans',
      dialect: 'postgres',
      tables: [
        {
          name: 'members', note: 'Everyone with a library card',
          columns: [
            { name: 'id', type: 'bigserial', pk: true },
            { name: 'email', type: 'text', unique: true },
            { name: 'full_name', type: 'text' },
            { name: 'joined_at', type: 'timestamptz', default: 'now()' },
          ],
        },
        {
          name: 'books',
          columns: [
            { name: 'id', type: 'bigserial', pk: true },
            { name: 'isbn', type: 'varchar(13)', unique: true, nullable: true },
            { name: 'title', type: 'text' },
            { name: 'author', type: 'text' },
            { name: 'year', type: 'integer', nullable: true },
          ],
          indexes: [{ columns: ['author', 'title'] }],
        },
        {
          name: 'copies', note: 'Each physical copy on the shelves',
          columns: [
            { name: 'id', type: 'bigserial', pk: true },
            { name: 'book_id', type: 'bigint', fk: 'books.id', onDelete: 'cascade' },
            { name: 'shelf', type: 'varchar(20)' },
            { name: 'condition', type: 'text', default: 'good' },
          ],
        },
        {
          name: 'loans',
          columns: [
            { name: 'id', type: 'bigserial', pk: true },
            { name: 'copy_id', type: 'bigint', fk: 'copies.id', onDelete: 'restrict' },
            { name: 'member_id', type: 'bigint', fk: 'members.id', onDelete: 'cascade' },
            { name: 'loaned_on', type: 'date', default: 'current_date' },
            { name: 'due_on', type: 'date' },
            { name: 'returned_on', type: 'date', nullable: true, note: 'Empty while the book is out' },
          ],
          indexes: [{ columns: ['member_id'] }, { columns: ['copy_id', 'returned_on'] }],
        },
      ],
    },
  },
  {
    id: 'git-graph',
    title: 'Git graph',
    group: 'code',
    use: 'Commits as dots on branch lanes with merges, branch and tag labels and HEAD; tap a commit for details. With steps, a command’s before and after (rebase, merge, reset, cherry-pick) with what changed.',
    keywords: 'git graph history commits branches merge rebase cherry-pick reset squash log lanes head tag version control repository visualize',
    shape: `{
  title?: string
  head?: string                // the branch HEAD is on ("main"), or a commit's hash for a detached HEAD
  commits?: Commit[]           // newest first, up to 60; the lanes are worked out from the parents
  steps?: { title?: string, command?: string, note?: md, head?: string, commits: Commit[] }[]   // instead of commits: the history before a command and after each one, each step's commits in full; what is new, moved or gone is marked
  note?: md
}
Commit = {
  id: string                   // the hash; its first seven characters are shown
  parents?: string[]           // hashes of its parents (none for the first commit, two for a merge); left out on every commit: each one's parent is the next in the list
  message: string
  body?: string                // the rest of the message, shown when it is tapped
  author?: string
  date?: date
  branches?: string[]          // the branches that end on it ("main", "feature/login")
  tags?: string[]              // "v1.2.0"
  head?: boolean
}`,
    example: {
      title: 'Rebase a feature branch onto main, then fast-forward main',
      head: 'feature',
      steps: [
        {
          title: 'Before',
          note: '`feature` forked from main two commits ago, and main has moved on.',
          head: 'feature',
          commits: [
            { id: 'e91c4a2d07b3', parents: ['c40b9d71a5e2'], message: 'Bump dependencies', author: 'Maya Chen', date: '2026-11-24', branches: ['main'] },
            { id: '7bd03f19c6a4', parents: ['3a5e8c0b2d91'], message: 'Retry failed uploads three times', author: 'Jonas Weber', date: '2026-11-23', branches: ['feature'] },
            { id: 'c40b9d71a5e2', parents: ['8f21d6ea4c05'], message: 'Fix the timezone bug in weekly reports', author: 'Maya Chen', date: '2026-11-21' },
            { id: '3a5e8c0b2d91', parents: ['8f21d6ea4c05'], message: 'Report upload errors with their status code', author: 'Jonas Weber', date: '2026-11-20' },
            { id: '8f21d6ea4c05', parents: [], message: 'Add the uploader', author: 'Maya Chen', date: '2026-11-12', tags: ['v0.3.0'] },
          ],
        },
        {
          title: 'Rebase',
          command: 'git rebase main',
          note: 'Git replays your two commits on top of main. They get new hashes; the old ones are no longer on any branch.',
          head: 'feature',
          commits: [
            { id: 'b6e01c8f93d7', parents: ['5d2f9a4e18b0'], message: 'Retry failed uploads three times', author: 'Jonas Weber', date: '2026-11-23', branches: ['feature'] },
            { id: '5d2f9a4e18b0', parents: ['e91c4a2d07b3'], message: 'Report upload errors with their status code', author: 'Jonas Weber', date: '2026-11-20' },
            { id: 'e91c4a2d07b3', parents: ['c40b9d71a5e2'], message: 'Bump dependencies', author: 'Maya Chen', date: '2026-11-24', branches: ['main'] },
            { id: 'c40b9d71a5e2', parents: ['8f21d6ea4c05'], message: 'Fix the timezone bug in weekly reports', author: 'Maya Chen', date: '2026-11-21' },
            { id: '8f21d6ea4c05', parents: [], message: 'Add the uploader', author: 'Maya Chen', date: '2026-11-12', tags: ['v0.3.0'] },
          ],
        },
        {
          title: 'Fast-forward',
          command: 'git switch main && git merge --ff-only feature',
          note: 'main only moves its label forward: no merge commit, a straight history.',
          head: 'main',
          commits: [
            { id: 'b6e01c8f93d7', parents: ['5d2f9a4e18b0'], message: 'Retry failed uploads three times', author: 'Jonas Weber', date: '2026-11-23', branches: ['main', 'feature'] },
            { id: '5d2f9a4e18b0', parents: ['e91c4a2d07b3'], message: 'Report upload errors with their status code', author: 'Jonas Weber', date: '2026-11-20' },
            { id: 'e91c4a2d07b3', parents: ['c40b9d71a5e2'], message: 'Bump dependencies', author: 'Maya Chen', date: '2026-11-24' },
            { id: 'c40b9d71a5e2', parents: ['8f21d6ea4c05'], message: 'Fix the timezone bug in weekly reports', author: 'Maya Chen', date: '2026-11-21' },
            { id: '8f21d6ea4c05', parents: [], message: 'Add the uploader', author: 'Maya Chen', date: '2026-11-12', tags: ['v0.3.0'] },
          ],
        },
      ],
    },
  },
  {
    id: 'timestamp',
    title: 'Timestamp converter',
    group: 'code',
    use: 'A Unix time (seconds to nanoseconds, told apart by size) or a date-time turned into ISO 8601, RFC 2822, other time zones, a live “3 days ago” and ISO week; several log timestamps in order with the gaps.',
    keywords: 'timestamp unix epoch time converter date iso 8601 rfc 2822 time zone utc milliseconds nanoseconds log gap duration relative week number',
    shape: `{
  title?: string
  value?: number | string      // a Unix time (1700000000, 1700000000123, microseconds, nanoseconds) or a date-time ("2026-11-24T10:00:00+02:00", "Tue, 14 Nov 2023 22:13:20 GMT"); with no zone, UTC. The reader can type another
  zones?: string[]             // IANA time zones to show the moment in ("Europe/Athens", "America/New_York"), besides UTC and the reader's own
  values?: { value: number | string, label?: string }[]   // several timestamps (from logs): listed in time order with the gaps between them; tapping one converts it
  note?: md
}
Give the moments as written: the forms, zones, weekday, ISO week, relative time and gaps are worked out. The unit of a Unix time is told by its size.`,
    example: {
      title: 'When did the deploy start, fail and recover?',
      value: 1795860000,
      zones: ['Europe/Athens', 'America/New_York', 'Asia/Tokyo'],
      values: [
        { value: 1795860000, label: 'Deploy started' },
        { value: 1795860187421, label: 'First 502 from the gateway' },
        { value: '2026-11-28T10:12:41Z', label: 'Rollback finished' },
        { value: 1795861423, label: 'Error rate back to normal' },
      ],
      note: 'The gateway log writes milliseconds, the deploy tool seconds, the rollback script ISO text: all read as the same clock.',
    },
  },
  {
    id: 'dependencies',
    title: 'Dependencies',
    group: 'code',
    use: 'A project’s packages with the version in use and the latest: the jump (patch, minor, major, 0.x) worked out, licence, vulnerabilities with fixes, breaking changes, filters, and upgrade commands.',
    keywords: 'dependencies packages outdated upgrade npm pip cargo go gem composer maven gradle vulnerabilities audit semver major minor patch licence update versions',
    shape: `{
  title?: string
  manager?: "npm" | "pnpm" | "yarn" | "pip" | "uv" | "poetry" | "cargo" | "go" | "gem" | "composer" | "maven" | "gradle"   // gives each upgrade command; left out: none shown
  packages: {
    name: string               // "lodash", "org.slf4j:slf4j-api", "github.com/gin-gonic/gin"
    current: string            // the version in use
    latest: string
    license?: string           // "MIT"
    released?: date            // when the latest version came out
    dev?: boolean              // a development dependency
    deprecated?: boolean
    url?: url
    note?: string
    vulnerabilities?: { id: string, severity: "critical" | "high" | "medium" | "low", title?: string, url?: url, fixed_in?: string }[]   // those that affect the current version
    breaking?: { text: string, url?: url }[]    // breaking changes to read before upgrading
  }[]
  note?: md
}
Give versions as written: the size of the jump (patch, minor, major, or a 0.x minor that may break), the urgency order, which upgrades are safe and every command are worked out.`,
    example: {
      title: 'web-shop: dependency audit',
      manager: 'npm',
      packages: [
        {
          name: 'axios',
          current: '0.27.2',
          latest: '1.22.0',
          license: 'MIT',
          released: '2026-12-02',
          vulnerabilities: [
            { id: 'GHSA-hfxv-24rg-xrqf', severity: 'high', title: 'Regular expression denial of service via cookie name injection', url: 'https://github.com/advisories/GHSA-hfxv-24rg-xrqf', fixed_in: '0.32.0' },
            { id: 'GHSA-9fr6-4gfg-395g', severity: 'medium', title: 'Prototype-pollution gadget in the default instance', url: 'https://github.com/advisories/GHSA-9fr6-4gfg-395g', fixed_in: '0.34.0' },
          ],
          breaking: [{ text: 'Release notes of 1.x', url: 'https://github.com/axios/axios/releases' }],
        },
        {
          name: 'zod',
          current: '3.23.8',
          latest: '4.6.7',
          license: 'MIT',
          released: '2026-10-12',
          vulnerabilities: [{ id: 'GHSA-mrhx-c7xc-m3w5', severity: 'high', title: 'Can exhaust memory while validating oversized constrained collections', url: 'https://github.com/advisories/GHSA-mrhx-c7xc-m3w5', fixed_in: '4.6.6' }],
          breaking: [{ text: 'Zod 4 changelog', url: 'https://zod.dev/v4/changelog' }],
        },
        {
          name: 'express',
          current: '4.18.2',
          latest: '5.3.0',
          license: 'MIT',
          released: '2026-10-09',
          vulnerabilities: [
            { id: 'GHSA-rv95-896h-c2vc', severity: 'medium', title: 'Open redirect in malformed URLs', url: 'https://github.com/advisories/GHSA-rv95-896h-c2vc', fixed_in: '4.19.2' },
            { id: 'GHSA-qw6h-vgh9-j6wx', severity: 'low', title: 'XSS via response.redirect()', url: 'https://github.com/advisories/GHSA-qw6h-vgh9-j6wx', fixed_in: '4.20.0' },
          ],
          breaking: [{ text: 'Migrating to Express 5', url: 'https://expressjs.com/en/guide/migrating-5.html' }],
        },
        {
          name: 'lodash',
          current: '4.17.21',
          latest: '4.18.1',
          license: 'MIT',
          released: '2026-04-01',
          vulnerabilities: [
            { id: 'GHSA-r5fr-rjxr-66jc', severity: 'high', title: 'Code injection via _.template imports key names', url: 'https://github.com/advisories/GHSA-r5fr-rjxr-66jc', fixed_in: '4.18.0' },
            { id: 'GHSA-xxjr-mmjv-4gpg', severity: 'medium', title: 'Prototype pollution in _.unset, _.omit and _.pull', url: 'https://github.com/advisories/GHSA-xxjr-mmjv-4gpg', fixed_in: '4.17.23' },
          ],
        },
        { name: 'react', current: '18.2.0', latest: '19.3.1', license: 'MIT', released: '2026-10-14', breaking: [{ text: 'React 19 upgrade guide', url: 'https://react.dev/blog/2024/04/25/react-19-upgrade-guide' }] },
        { name: 'dayjs', current: '1.11.10', latest: '1.11.23', license: 'MIT', released: '2026-08-17' },
        {
          name: 'vite',
          current: '5.4.0',
          latest: '8.4.1',
          license: 'MIT',
          released: '2026-12-02',
          dev: true,
          vulnerabilities: [{ id: 'GHSA-93m4-6634-74q7', severity: 'medium', title: 'server.fs.deny bypass via backslash on Windows', url: 'https://github.com/advisories/GHSA-93m4-6634-74q7', fixed_in: '5.4.21' }],
        },
        { name: 'typescript', current: '5.6.3', latest: '7.0.2', license: 'Apache-2.0', released: '2026-07-08', dev: true },
      ],
      note: 'Checked against the GitHub advisory database. The safe upgrades keep each package inside its current major version.',
    },
  },
  {
    id: 'pull-requests',
    title: 'Pull requests',
    group: 'code',
    use: 'Several pull or merge requests at a glance: status, checks (failed ones named), size, reviewers and age, with a worked-out verdict each (ready to merge, needs work, blocked, waiting) and its reason.',
    keywords: 'pull requests merge requests pr overview review status checks ci size reviewers approved changes requested draft merged ready to merge blocked github gitlab',
    shape: `{
  title?: string
  repo?: string                // "owner/name", shown under the title
  required_approvals?: number  // approvals a request needs before it can merge (1 unless set)
  pulls: {
    title: string
    number?: number
    url?: url
    author: string | { name: string, avatar?: image }   // a name, or a name with the address of a picture (https://github.com/<login>.png)
    branch?: string            // the branch it comes from
    base?: string              // the branch it merges into ("main")
    status?: "draft" | "open" | "approved" | "changes requested" | "merged" | "closed"   // worked out from the reviews when left out
    draft?: boolean
    created: date              // when it was opened: its age is worked out
    additions?: number         // lines added and removed, files changed: the size is worked out
    deletions?: number
    files?: number
    checks?: { name: string, state: "passed" | "failed" | "running" | "skipped", url?: url }[] | { passed?: number, failed?: number, running?: number, skipped?: number, failing?: { name: string, url?: url }[] }   // each check, or counts with the failed ones named
    reviewers?: { name: string, state: "approved" | "changes requested" | "commented" | "pending", avatar?: image }[]
    labels?: string[]          // a label such as "do not merge" or "on hold" blocks it
    conflicts?: boolean        // has merge conflicts
    blocked_by?: string        // what it waits for ("needs #1204 first")
  }[]
  note?: md
}
Give the facts only: statuses, the verdict and its reasons, the size, the age and the order are worked out.`,
    example: {
      title: 'Open pull requests on vitejs/vite',
      repo: 'vitejs/vite',
      pulls: [
        { title: 'refactor(asset): remove unnecessary variables', number: 24288, url: 'https://github.com/vitejs/vite/pull/24288', author: { name: 'btea', avatar: 'https://github.com/btea.png' }, base: 'main', created: '2026-12-02', additions: 1, deletions: 4, files: 1, checks: { passed: 13, skipped: 4 } },
        { title: 'fix(deps): don’t drop chokidar change events when polling', number: 24283, url: 'https://github.com/vitejs/vite/pull/24283', author: { name: 'james-elicx', avatar: 'https://github.com/james-elicx.png' }, base: 'main', created: '2026-12-01', additions: 19, deletions: 7, files: 2, checks: { passed: 12, skipped: 2 } },
        { title: 'docs(static-deploy): add AWS Amplify user guide link', number: 24298, url: 'https://github.com/vitejs/vite/pull/24298', author: { name: 'mdang', avatar: 'https://github.com/mdang.png' }, branch: 'docs/aws-amplify-gen3', base: 'main', created: '2026-12-02', additions: 4, deletions: 0, files: 1, checks: { passed: 7, skipped: 5 } },
        { title: 'fix(server): drop stale transform cache when a file is deleted (fix #24258)', number: 24295, url: 'https://github.com/vitejs/vite/pull/24295', author: { name: 'm1rn', avatar: 'https://github.com/m1rn.png' }, base: 'main', created: '2026-12-02', additions: 92, deletions: 0, files: 2, checks: { passed: 12, failed: 1, skipped: 4, failing: [{ name: 'Build&Test: node-26, windows-latest', url: 'https://github.com/vitejs/vite/actions/runs/46958893934/job/143741103494' }] } },
        { title: 'chore(optimizer): update outdated esbuild references in scan comments', number: 24292, url: 'https://github.com/vitejs/vite/pull/24292', author: { name: 'btea', avatar: 'https://github.com/btea.png' }, base: 'main', status: 'merged', created: '2026-12-02', additions: 9, deletions: 9, files: 1, checks: { passed: 13, skipped: 8 }, reviewers: [{ name: 'sapphi-red', state: 'approved' }], labels: ['p1-chore'] },
      ],
    },
  },
];
