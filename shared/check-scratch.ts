// How the folders the agent checks work in are told from a person's own. A run makes its scratch folder in the temporary
// folder as `hydor-agent-checks-` and six random letters and digits (fs.mkdtemp), and everything its programs work in is
// inside it. The app in use leaves any transcript from there out of its sessions (server/indexer), so a run shows nowhere in it,
// not even while it goes; no folder of a person's is named like that.
export const CHECK_ROOT_PREFIX = 'hydor-agent-checks-';

const ROOT = /^hydor-agent-checks-[A-Za-z0-9]{6}$/;
const ENCODED = /(^|-)hydor-agent-checks-[A-Za-z0-9]{6}(-|$)/;

/** A path inside a scratch folder of the checks (or the folder itself). */
export const isCheckScratchPath = (p: string | null | undefined): boolean => !!p && p.split(/[\\/]/).some((s) => ROOT.test(s));

/**
 * The name of a Claude Code project folder, which is its working folder's path with every character that is not a letter or a digit
 * written as a dash, when that folder is in a scratch folder of the checks.
 */
export const isCheckScratchProjectDir = (name: string): boolean => ENCODED.test(name);
