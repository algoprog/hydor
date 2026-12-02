import type { ReactNode } from 'react';
import { AgentIcon } from '../../components/AgentIcon';
import type { Program } from './programs';

/** A program's mark, as the session rows draw it. */
export function ProgramIcon({ program, name, size = 13 }: { program: Exclude<Program, 'all'>; name: string; size?: number }): ReactNode {
  return program === 'claude' || program === 'codex' ? <AgentIcon agent={program} size={size} /> : <AgentIcon agent="acp" name={name} size={size} />;
}
