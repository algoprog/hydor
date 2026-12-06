// What a project keeps in step with its copy on another machine, and what stays on each machine: two short lists, in the
// Send to another machine dialog (Use a shared folder) and in the sync badge's panel (SyncMark.tsx). `shared`: the two are
// one folder that both machines have, so its files are not copied.
import { tr } from '../../i18n/runtime';

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="mb-1 text-[12px] font-medium text-fg-3">{title}</div>
      <ul className="space-y-0.5 text-[12.5px] leading-snug text-fg-2">
        {items.map((x) => (
          <li key={x} className="flex gap-2">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-fg-3" aria-hidden />
            <span className="min-w-0">{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function InStepLists({ shared, className }: { shared?: boolean; className?: string }) {
  return (
    <div className={className ?? 'space-y-2.5'}>
      <List
        title={tr('In step')}
        items={[
          shared ? tr('Its files: one folder that both use') : tr('Its files, but not Git’s own folder nor what Git ignores'),
          tr('Its name, colour, description and guidelines'),
          tr('Its agents, the agent its sessions start as, and its settings'),
          tr('Its skills, and which skills are on or off for it'),
          tr('Its notes, findings and wiki'),
          ...(!shared ? [tr('Changes reach its other copies through the machine that connects them')] : []),
        ]}
      />
      <List
        title={tr('On each machine')}
        items={[
          tr('Its conversations and experiment runs'),
          tr('Its schedules, which you can move one by one'),
          tr('The documents added to its Memory, and its share links'),
          tr('The other folders it works with'),
          tr('Programs, sign-ins and keys'),
        ]}
      />
    </div>
  );
}
