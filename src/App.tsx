import { useCallback, useEffect, useState } from 'react';
import type { Analysis } from './types';
import Submit from './components/Submit';
import Dashboard from './components/Dashboard';
import Compare from './components/Compare';
import History from './components/History';
import Rules from './components/Rules';
import { all } from './lib/store';

function parseHash(hash: string) {
  const clean = (hash || '#/').replace(/^#/, '');
  const [pathPart, queryPart = ''] = clean.split('?');
  const [, route = '', param = ''] = pathPart.split('/');
  const params = new URLSearchParams(queryPart);
  const queryIds = params.get('ids');
  const rawIds = param || queryIds || '';
  const compareIds = route === 'compare' && rawIds
    ? rawIds.split(',').filter(Boolean).slice(0, 3)
    : [];
  return { route, param, compareIds };
}

export default function App() {
  const [h, setH] = useState(location.hash || '#/');
  const [history, setHistory] = useState<Analysis[]>(() => all());
  const [compareIds, setCompareIds] = useState<string[]>(() => parseHash(location.hash).compareIds);

  const syncHistory = useCallback(() => {
    setHistory(all());
  }, []);

  useEffect(() => {
    const onHash = () => {
      const currentHash = location.hash || '#/';
      setH(currentHash);
      const parsed = parseHash(currentHash);
      if (parsed.compareIds.length > 0) {
        setCompareIds(parsed.compareIds);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'pageover:history') syncHistory();
    };
    addEventListener('hashchange', onHash);
    addEventListener('storage', onStorage);
    return () => {
      removeEventListener('hashchange', onHash);
      removeEventListener('storage', onStorage);
    };
  }, [syncHistory]);

  const { route, param } = parseHash(h);
  const cur = route === 'result' ? history.find((a) => a.id === param) : undefined;
  const previousProject = cur
    ? history.find((a) => a.id !== cur.id)
    : history[1];

  const handleScanDone = (a: Analysis) => {
    const prev = history[0];
    syncHistory();
    if (prev && prev.id !== a.id) {
      setCompareIds([prev.id, a.id]);
    } else {
      setCompareIds([a.id]);
    }
    location.hash = '#/result/' + a.id;
  };

  const openCompare = (ids: string[]) => {
    const valid = ids.filter(Boolean).slice(0, 3);
    setCompareIds(valid);
    location.hash = valid.length ? `#/compare/${valid.join(',')}` : '#/compare';
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <nav className="flex items-center justify-between border-b border-white/10 px-6 py-3">
        <a href="#/" className="flex items-center gap-2">
          <img src="./logo.png" alt="PageOver" className="h-10" />
        </a>
        <div className="flex items-center gap-5 text-sm text-slate-300">
          <a
            href={compareIds.length ? `#/compare/${compareIds.join(',')}` : '#/compare'}
            className={`transition hover:text-white ${route === 'compare' ? 'font-semibold text-rose-400' : ''}`}
          >
            Compare{compareIds.length > 0 ? ` (${compareIds.length}/3)` : ''}
          </a>
          <a
            href="#/history"
            className={`transition hover:text-white ${route === 'history' ? 'font-semibold text-rose-400' : ''}`}
          >
            History{history.length > 0 ? ` (${history.length})` : ''}
          </a>
          <a
            href="#/rules"
            className={`transition hover:text-white ${route === 'rules' ? 'font-semibold text-rose-400' : ''}`}
          >
            Rules
          </a>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-6xl flex-1 p-6">
        {route === 'compare' ? (
          <Compare
            history={history}
            selectedIds={compareIds}
            onChangeIds={openCompare}
          />
        ) : route === 'history' ? (
          <History
            history={history}
            selectedIds={compareIds}
            onChangeSelected={setCompareIds}
            onCompare={openCompare}
            onRefresh={syncHistory}
          />
        ) : route === 'rules' ? (
          <Rules history={history} onRefreshHistory={syncHistory} />
        ) : cur ? (
          <Dashboard
            a={cur}
            previous={previousProject}
            onCompareWithPrevious={
              previousProject ? () => openCompare([previousProject.id, cur.id]) : undefined
            }
          />
        ) : (
          <div className="space-y-8 py-10 text-center">
            <h1 className="text-5xl font-extrabold">
              Judge any project. <span className="text-rose-400">Instantly.</span>
            </h1>
            <p className="mx-auto max-w-xl text-slate-400">
              Upload a ZIP or paste a GitHub URL — languages, frameworks, bugs, AI usage and uniqueness, all analyzed in your browser.
            </p>
            <Submit onDone={handleScanDone} />
          </div>
        )}
      </main>

      <footer className="border-t border-white/10 p-5 text-center text-sm text-slate-500">
        PageOver · Developed by <b className="text-indigo-300">Md. Redwan Rashid Nice</b> &amp; <b className="text-indigo-300">Most. Sumaiya Akter Shraboni</b>
      </footer>
    </div>
  );
}
