import type { AgentCatalog } from '@shared/types';
import type { ProgramTarget } from '@shared/programs';

type HandoffPick = Pick<ProgramTarget, 'agent' | 'acp'> & {
  model: string | null;
  effort?: string | null;
  mode?: string | null;
};

export function handoffOptions(pick: HandoffPick, catalog: AgentCatalog | undefined) {
  const { agent, acp, effort } = pick;
  // Codex needs a named default model because its config may name one the signed-in account cannot use.
  const model = pick.model ?? (agent === 'codex' ? catalog?.models.find((m) => m.isDefault)?.value ?? null : null);
  // Use the same permission choice the picker displays, including the destination's default.
  const modes = catalog?.modes ?? [];
  const mode = modes.find((m) => m.value === pick.mode) ?? modes.find((m) => m.value === catalog?.defaultMode);
  return { agent, acpAgent: acp, model, effort, mode: mode?.value };
}
