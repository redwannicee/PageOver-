// FR-10 · Owner: Md. Redwan Rashid Nice (0242310005341105) — searchable cross-session history log
import { useRef, useState } from 'react';
import type { Analysis } from '../types';
import { all, clear, exportHistory, importHistory, remove } from '../lib/store';

interface HistoryProps {
  history?: Analysis[];
  selectedIds?: string[];
  onChangeSelected?: (ids: string[]) => void;
  onCompare?: (ids: string[]) => void;
  onRefresh?: () => void;
}

export default function History({
  history,
  selectedIds = [],
  onChangeSelected,
  onCompare,
  onRefresh,
}: HistoryProps) {
  const [q, setQ] = useState('');
  const [, bump] = useState(0);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const items = history ?? all();
  const refresh = () => {
    bump((k) => k + 1);
    onRefresh?.();
  };

  const list = items.filter((a) => {
    const query = q.toLowerCase();
    return (
      a.name.toLowerCase().includes(query) ||
      a.source.toLowerCase().includes(query) ||
      a.langs.some((l) => l.name.toLowerCase().includes(query))
    );
  });

  const toggleSelect = (id: string) => {
    if (!onChangeSelected) return;
    if (selectedIds.includes(id)) {
      onChangeSelected(selectedIds.filter((item) => item !== id));
    } else if (selectedIds.length < 3) {
      onChangeSelected([...selectedIds, id]);
    }
  };

  const handleDelete = async (id: string) => {
    await remove(id);
    onChangeSelected?.(selectedIds.filter((item) => item !== id));
    refresh();
  };

  const handleClear = async () => {
    await clear();
    onChangeSelected?.([]);
    refresh();
  };

  const handleExport = () => {
    const json = exportHistory();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pageover-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus({ type: 'ok', msg: `Exported ${items.length} project(s) to JSON.` });
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const merged = importHistory(text);
      refresh();
      setStatus({ type: 'ok', msg: `Imported history (${merged.length} total saved projects).` });
    } catch (err) {
      setStatus({ type: 'err', msg: `Import failed: ${(err as Error).message}` });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">History</h1>
          <p className="text-xs text-slate-400">
            Select 2 or 3 saved projects below to compare side-by-side across sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, source, language…"
            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-400"
          />
          {selectedIds.length >= 2 && onCompare && (
            <button
              type="button"
              onClick={() => onCompare(selectedIds)}
              className="btn"
            >
              Compare Selected ({selectedIds.length}/3)
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={items.length === 0}
            className="btn-o disabled:opacity-40"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn-o"
          >
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn-o text-rose-300 hover:border-rose-400"
            disabled={items.length === 0}
            onClick={handleClear}
          >
            Clear
          </button>
        </div>
      </div>

      {status && (
        <div
          className={`rounded-lg border px-4 py-2 text-sm ${
            status.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {status.msg}
        </div>
      )}

      {list.length ? (
        list.map((a) => {
          const checked = selectedIds.includes(a.id);
          const selectionIndex = selectedIds.indexOf(a.id);
          const disableCheck = !checked && selectedIds.length >= 3;

          return (
            <div
              key={a.id}
              className={`box flex items-center justify-between gap-3 transition ${
                checked ? 'border-indigo-400 bg-indigo-500/5' : 'hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disableCheck}
                    onChange={() => toggleSelect(a.id)}
                    title={disableCheck ? 'Maximum 3 projects selected' : 'Select for comparison'}
                    className="h-4 w-4 accent-indigo-500 disabled:opacity-30"
                  />
                  {checked && (
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[11px] font-bold text-indigo-300">
                      #{selectionIndex + 1}
                    </span>
                  )}
                </label>

                <a href={`#/result/${a.id}`} className="min-w-0 flex-1">
                  <div className="truncate font-semibold hover:text-indigo-300">{a.name}</div>
                  <div className="truncate text-xs text-slate-400">
                    {new Date(a.at).toLocaleString()} · {a.langs[0]?.name ?? '—'} · {a.files} files
                    {a.hasStoredFiles ? ' · Cached for re-scan' : ''}
                  </div>
                </a>
              </div>

              <div className="flex shrink-0 items-center gap-2 text-xs">
                <span className="rounded-full bg-red-500/20 px-2 py-1 text-red-300">
                  {a.bugs.length} bugs
                </span>
                <span className="rounded-full bg-indigo-500/20 px-2 py-1 text-indigo-300">
                  {a.score}/100
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(a.id)}
                  title="Delete scan"
                  className="rounded-lg border border-white/10 px-2 py-1 text-slate-400 hover:border-rose-400/50 hover:text-rose-300"
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })
      ) : (
        <p className="text-slate-400">
          {items.length === 0
            ? 'No analyses yet. Saved projects persist across browser sessions automatically.'
            : 'No matching projects found.'}
        </p>
      )}
    </div>
  );
}
