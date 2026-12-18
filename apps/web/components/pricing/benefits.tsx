import { BENEFITS } from '@/lib/plans';

/** Premium benefits. Unreleased ones are shown dimmed with a "Coming soon" tag. */
export function Benefits() {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {BENEFITS.map(({ icon: Icon, label, status }) => {
        const soon = status === 'soon';
        return (
          <li
            key={label}
            className={`flex items-center gap-3 rounded-2xl border p-4 ${soon ? 'border-white/5 bg-white/[0.02]' : 'border-white/10 bg-white/5'}`}
          >
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                soon ? 'bg-white/5 text-zinc-500' : 'bg-gradient-to-br from-rose-500/25 to-fuchsia-500/25 text-rose-300'
              }`}
            >
              <Icon className="size-5" />
            </span>
            <span className={`flex-1 font-medium ${soon ? 'text-zinc-500' : 'text-white'}`}>{label}</span>
            {soon && (
              <span className="shrink-0 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                Coming soon
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
