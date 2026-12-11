// The app's tools for Antigravity CLI. Its model is shown only so much of a client's MCP server: measured with agy 1.5.21 over
// ACP (2026-12-01), it declares tools until their names, descriptions and schemas come to about 36,000 characters, and leaves
// out the rest, with no way to call them (its on-demand loader, call_mcp_tool, is not there over ACP). Which go is not the
// server's to say, nor the largest: of 20 tools of about 3,000 characters each, listed in order, the 1st and the 7th could not
// be called and the 13th and the 20th could; 60 small ones (6,600 characters) could all be.
// With the app's 135 tools that left out web_search, show_html and start_child_session, among 85. So a session of Antigravity
// CLI is offered the tools that matter most, as far as they fit, and one more that calls any of the others by name. The browser's
// and computer use's tools are among them when the session has them: an agent works with those step after step, and each call
// through call_tool costs it one more step and its arguments written as JSON in a string.

/** A tool as its MCP server lists and runs it. */
export interface FitTool<R> {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  run: (args: Record<string, any>) => Promise<R>;
}

/** The tool that calls those left out. */
export const CALL_TOOL = 'call_tool';

/** How much is offered, in characters: a tenth below what agy was seen to take. */
export const OFFERED_CHARS = 32_000;

/** What a session's agent is told of it. */
export const CALL_TOOL_NOTE =
  'Hydor’s tools you are told of that are not functions of yours (mcp_hydor_…) are called through mcp_hydor_call_tool: give it the tool’s name and its arguments as JSON. With no arguments it tells what that tool does and takes: ask that first for one you have not used in this conversation.';

/** Offered first, the most wanted one first; then the others, the smallest first. */
export const FIRST = [
  'start_child_session', 'child_sessions', 'message_child', 'step_up_child', 'step_up_session',
  'web_search', 'read_page',
  'browser_open', 'browser_act', 'browser_read', 'browser_tabs', 'browser_ask_user', 'browser_upload', 'computer_screenshot', 'computer_act',
  'find_ui', 'find_media', 'present_files', 'show_screenshots', 'read_document',
  'recall', 'remember', 'memory_search', 'knowledge_search', 'knowledge_read', 'wiki_search', 'wiki_read',
  'app_guide', 'use_app', 'find_apps', 'list_connections', 'run_with_secrets', 'ask_form', 'notify_user', 'search_sessions', 'read_session', 'message_session', 'sessions_at_work',
  'goal_report', 'goal_ask', 'goal_note',
  'plan_get', 'plan_set', 'plan_step', 'plan_note',
];

const sizeOf = (t: Pick<FitTool<unknown>, 'name' | 'description' | 'inputSchema'>) => JSON.stringify({ name: t.name, description: t.description, parameters: t.inputSchema }).length;

/** The tools to offer, and those left for CALL_TOOL (whose own listing, their names, is counted); nothing is left when all fit. */
export function fitTools<R, T extends FitTool<R>>(tools: T[], max = OFFERED_CHARS): { offered: T[]; left: T[] } {
  if (tools.reduce((n, t) => n + sizeOf(t), 0) <= max) return { offered: tools, left: [] };
  const rank = new Map(FIRST.map((n, i) => [n, i]));
  const order = [...tools].sort((a, b) => (rank.get(a.name) ?? FIRST.length) - (rank.get(b.name) ?? FIRST.length) || sizeOf(a) - sizeOf(b));
  // Every name at first: each tool offered gives its own back.
  let room = max - sizeOf(callTool(tools));
  const offered = new Set<T>();
  for (const t of order) {
    const cost = sizeOf(t) - (t.name.length + 2);
    if (cost > room) continue;
    room -= cost;
    offered.add(t);
  }
  return { offered: tools.filter((t) => offered.has(t)), left: tools.filter((t) => !offered.has(t)) };
}

/** The tool that calls one of `left` by its name, or, without arguments, says what it does and takes. */
export function callTool<R>(left: FitTool<R>[]): Omit<FitTool<R | string>, 'annotations'> {
  const names = left.map((t) => t.name).sort();
  return {
    name: CALL_TOOL,
    description: `Calls another of Hydor’s tools by its name. With no arguments it tells what that tool does and what it takes: ask that first for one you have not used in this conversation ("{}" calls one that takes none). They are: ${names.join(', ')}.`,
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'The tool’s name.' },
        arguments: { type: 'string', description: 'Its arguments, as a JSON object in a string. Leave it out to read what the tool takes.' },
      },
      required: ['tool'],
    },
    async run(a) {
      const name = String(a.tool ?? '').trim().replace(/^(?:mcp_{1,2})?hydor_{1,2}/, '');
      const t = left.find((x) => x.name === name);
      if (!t) throw new Error(`There is no tool “${name}” to call this way. They are: ${names.join(', ')}.`);
      const given = a.arguments;
      if (given === undefined || given === null || given === '') return `${t.name}: ${t.description}\n\nIt takes (JSON schema): ${JSON.stringify(t.inputSchema)}`;
      return t.run(argumentsOf(given, t.name));
    },
  };
}

/** The arguments of a call through CALL_TOOL: a JSON object, in a string or as it is. */
export function argumentsOf(given: unknown, tool = 'the tool'): Record<string, any> {
  let v = given;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch (e) {
      throw new Error(`The arguments of ${tool} are not JSON (${(e as Error).message}): give them as one JSON object in a string.`);
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`The arguments of ${tool} must be one JSON object.`);
  return v as Record<string, any>;
}
