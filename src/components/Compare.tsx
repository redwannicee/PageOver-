// FR-9 · Owner: Most. Sumaiya Akter Shraboni (241-35-514) — side-by-side comparison (up to 3 projects + analyze a new project)
import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import type { Analysis } from '../types';
import { all } from '../lib/store';
import Submit from './Submit';

interface CompareProps {
  history?: Analysis[];
  selectedIds?: string[];
  onChangeIds?: (ids: string[]) => void;
}

const SLOT_META = [
  { label: 'Project A (Baseline)', color: '#6366f1', badge: 'bg-indigo-500/20 text-indigo-300' },
  { label: 'Project B', color: '#fb7185', badge: 'bg-rose-500/20 text-rose-300' },
  { label: 'Project C (Optional)', color: '#2dd4bf', badge: 'bg-teal-500/20 text-teal-300' },
] as const;

function Delta({ val, baseline, invert = false }: { val: number; baseline: number; invert?: boolean }) {
  const diff = val - baseline;
  if (diff === 0) return <span className="ml-1.5 text-xs text-slate-500">(0)</span>;
  const good = invert ? diff < 0 : diff > 0;
  return (
    <span className={`ml-1.5 text-xs font-medium ${good ? 'text-emerald-400' : 'text-rose-400'}`}>
      ({diff > 0 ? `+${diff}` : diff})
    </span>
  );
}

export default function Compare({ history, selectedIds, onChangeIds }: CompareProps) {
  const [, bump] = useState(0);
  const list = history && history.length >= all().length ? history : all();

  const [slots, setSlots] = useState<[string, string, string]>(() => {
    if (selectedIds && selectedIds.length > 0) {
      return [selectedIds[0] ?? '', selectedIds[1] ?? '', selectedIds[2] ?? ''];
    }
    return [list[0]?.id ?? '', list[1]?.id ?? '', ''];
  });

  const [targetSlot, setTargetSlot] = useState<0 | 1 | 2>(1);

  useEffect(() => {
    if (selectedIds && selectedIds.length > 0) {
      setSlots([selectedIds[0] ?? '', selectedIds[1] ?? '', selectedIds[2] ?? '']);
    }
  }, [selectedIds]);

  const updateSlot = (index: 0 | 1 | 2, id: string) => {
    const next: [string, string, string] = [...slots] as [string, string, string];
    next[index] = id;
    setSlots(next);
    onChangeIds?.(next.filter(Boolean));
  };

  const activeProjects = slots
    .map((id, idx) => {
      const item = list.find((x) => x.id === id);
      return item ? { item, idx } : null;
    })
    .filter((entry): entry is { item: Analysis; idx: number } => entry !== null);

  const sel = 'w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-400';
  const metrics = (x: Analysis) => [x.score, x.unique, x.ai, x.bugs.length, x.langs.length];

  // Determine highest overall score among active projects
  const sortedByScore = [...activeProjects].sort((a, b) => b.item.score - a.item.score);
  const top = sortedByScore[0]?.item;
  const runnerUp = sortedByScore[1]?.item;
  const isTie = Boolean(top && runnerUp && top.score === runnerUp.score);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Compare Projects</h1>
          <p className="text-sm text-slate-400">
            Compare 2 or 3 saved projects side-by-side, or scan a new project directly into a slot.
          </p>
        </div>
        {slots[2] && (
          <button
            type="button"
            onClick={() => updateSlot(2, '')}
            className="btn-o text-xs"
          >
            Clear Project C
          </button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {SLOT_META.map((meta, idx) => {
          const slotIndex = idx as 0 | 1 | 2;
          return (
            <div key={meta.label} className="box">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-semibold">{meta.label}</h3>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${meta.badge}`}>
                  Slot {idx === 0 ? 'A' : idx === 1 ? 'B' : 'C'}
                </span>
              </div>
              <select
                className={sel}
                value={slots[slotIndex]}
                onChange={(e) => updateSlot(slotIndex, e.target.value)}
              >
                <option value="">— select project —</option>
                {list.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({x.score}/100)
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      <details className="box">
        <summary className="cursor-pointer font-semibold">
          + Analyze a new project directly into comparison
        </summary>
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span>Load result into:</span>
            {(['Slot A', 'Slot B', 'Slot C'] as const).map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setTargetSlot(idx as 0 | 1 | 2)}
                className={`rounded-lg border px-3 py-1.5 font-medium transition ${
                  targetSlot === idx
                    ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                    : 'border-white/10 bg-slate-950 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Submit
            onDone={(x) => {
              bump((k) => k + 1);
              updateSlot(targetSlot, x.id);
            }}
          />
        </div>
      </details>

      {activeProjects.length >= 2 ? (
        <>
          <div className="box">
            <div className="h-72">
              <Bar
                data={{
                  labels: ['Overall', 'Uniqueness', 'AI usage', 'Bugs', 'Languages'],
                  datasets: activeProjects.map(({ item, idx }) => ({
                    label: item.name,
                    data: metrics(item),
                    backgroundColor: SLOT_META[idx].color,
                  })),
                }}
                options={{
                  maintainAspectRatio: false,
                  scales: {
                    x: { ticks: { color: '#94a3b8' } },
                    y: { ticks: { color: '#94a3b8' } },
                  },
                  plugins: {
                    legend: { labels: { color: '#94a3b8' } },
                  },
                }}
              />
            </div>
          </div>

          <div className="box overflow-x-auto">
            <h2 className="mb-3 font-semibold">Detailed Side-by-Side Breakdown</h2>
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                  <th className="py-2 pr-4">Metric</th>
                  {activeProjects.map(({ item, idx }) => (
                    <th key={`${item.id}-${idx}`} className="py-2 pr-4">
                      <span className={`mr-1.5 rounded px-1.5 py-0.5 text-[11px] ${SLOT_META[idx].badge}`}>
                        {idx === 0 ? 'A' : idx === 1 ? 'B' : 'C'}
                      </span>
                      {item.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                <tr>
                  <td className="py-2.5 pr-4 text-slate-400">Overall Score</td>
                  {activeProjects.map(({ item, idx }, i) => (
                    <td key={idx} className="py-2.5 pr-4 font-semibold text-indigo-300">
                      {item.score}/100
                      {i > 0 && <Delta val={item.score} baseline={activeProjects[0].item.score} />}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-400">Uniqueness (est.)</td>
                  {activeProjects.map(({ item, idx }, i) => (
                    <td key={idx} className="py-2.5 pr-4 text-teal-300">
                      {item.unique}%
                      {i > 0 && <Delta val={item.unique} baseline={activeProjects[0].item.unique} />}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-400">AI Usage (est.)</td>
                  {activeProjects.map(({ item, idx }, i) => (
                    <td key={idx} className="py-2.5 pr-4 text-purple-300">
                      {item.ai}%
                      {i > 0 && <Delta val={item.ai} baseline={activeProjects[0].item.ai} invert />}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-400">Total Bugs</td>
                  {activeProjects.map(({ item, idx }, i) => (
                    <td key={idx} className="py-2.5 pr-4 text-rose-300">
                      {item.bugs.length}
                      {i > 0 && <Delta val={item.bugs.length} baseline={activeProjects[0].item.bugs.length} invert />}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-400">Files Analyzed</td>
                  {activeProjects.map(({ item, idx }, i) => (
                    <td key={idx} className="py-2.5 pr-4 text-amber-300">
                      {item.files}
                      {i > 0 && <Delta val={item.files} baseline={activeProjects[0].item.files} />}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-400">Primary Language</td>
                  {activeProjects.map(({ item, idx }) => (
                    <td key={idx} className="py-2.5 pr-4 text-slate-200">
                      {item.langs[0] ? `${item.langs[0].name} (${item.langs[0].pct}%)` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-400">Frameworks</td>
                  {activeProjects.map(({ item, idx }) => (
                    <td key={idx} className="py-2.5 pr-4 text-slate-300">
                      {item.platforms.length ? item.platforms.join(', ') : 'None'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {top && runnerUp && (
            <div className="box text-center">
              <p className="text-slate-400">Verdict (overall score across {activeProjects.length} projects)</p>
              <p className="text-3xl font-bold text-indigo-300">
                {isTie ? 'Tie' : top.name}
              </p>
              <p className="text-sm text-slate-400">
                {isTie
                  ? `Tied at ${top.score}/100`
                  : `${top.score - runnerUp.score}-point lead over ${runnerUp.name}`}
              </p>
            </div>
          )}
        </>
      ) : (
        <p className="text-slate-400">Select at least two projects (up to three) to compare them.</p>
      )}
    </div>
  );
}
