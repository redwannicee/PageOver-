import { useState } from 'react';
import type { Analysis, Bug, DetectionRule } from '../types';
import {
  deleteDetectionRule,
  getEffectiveRules,
  reanalyzeStored,
  resetDetectionRules,
  toggleDetectionRule,
  upsertDetectionRule,
} from '../lib/rules';
import { getFiles, save } from '../lib/store';

interface RulesProps {
  history: Analysis[];
  onRefreshHistory: () => void;
}

export default function Rules({ history, onRefreshHistory }: RulesProps) {
  const [rules, setRules] = useState<DetectionRule[]>(() => getEffectiveRules());
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [pattern, setPattern] = useState('');
  const [sev, setSev] = useState<Bug['sev']>('medium');
  const [extensions, setExtensions] = useState('');
  const [ignoreCase, setIgnoreCase] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [rescanning, setRescanning] = useState(false);

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !pattern.trim()) {
      setError('Rule name and regex pattern are required.');
      return;
    }
    try {
      new RegExp(pattern.trim(), ignoreCase ? 'i' : '');
    } catch (err) {
      setError(`Invalid regular expression: ${(err as Error).message}`);
      return;
    }

    const newRule: DetectionRule = {
      id: `custom-${Date.now().toString(36)}`,
      name: name.trim(),
      desc: desc.trim() || name.trim(),
      sev,
      pattern: pattern.trim(),
      flags: ignoreCase ? 'i' : '',
      extensions: extensions
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      enabled: true,
      isCustom: true,
    };

    setRules(upsertDetectionRule(newRule));
    setName('');
    setDesc('');
    setPattern('');
    setExtensions('');
    setStatusMsg('Custom rule saved.');
  };

  const handleSeverityChange = (rule: DetectionRule, nextSev: Bug['sev']) => {
    setRules(upsertDetectionRule({ ...rule, sev: nextSev }));
  };

  const handleRescanSaved = async () => {
    setRescanning(true);
    setStatusMsg('');
    let updatedCount = 0;
    const currentRules = getEffectiveRules();

    for (const item of history) {
      const files = await getFiles(item.id);
      if (files && files.length > 0) {
        const updated = reanalyzeStored(item, files, currentRules);
        save(updated);
        updatedCount++;
      }
    }

    onRefreshHistory();
    setRescanning(false);
    setStatusMsg(
      updatedCount > 0
        ? `Re-evaluated ${updatedCount} saved project(s) with updated rules.`
        : 'No full file payloads cached in IndexedDB yet — new scans will use these rules automatically.'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Detection Rules</h2>
          <p className="text-sm text-slate-400">
            Enable, disable, adjust severities, or add custom regex rules for future and saved scans.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleRescanSaved}
            disabled={rescanning || history.length === 0}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            {rescanning ? 'Re-scanning...' : 'Re-scan Saved Projects'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRules(resetDetectionRules());
              setStatusMsg('Restored default rules.');
            }}
            className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/5"
          >
            Reset Defaults
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
          {statusMsg}
        </div>
      )}

      <form onSubmit={handleAddRule} className="space-y-4 rounded-xl border border-white/10 bg-slate-900/60 p-5">
        <h3 className="font-semibold text-slate-200">Add Custom Detection Rule</h3>
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <div className="grid gap-3 md:grid-cols-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Rule name (e.g. Hardcoded IP)"
            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-rose-400"
          />
          <input
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="Regex pattern (e.g. \b\d{1,3}(\.\d{1,3}){3}\b)"
            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 font-mono text-sm outline-none focus:border-rose-400"
          />
          <select
            value={sev}
            onChange={(e) => setSev(e.target.value as Bug['sev'])}
            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-rose-400"
          >
            <option value="high">High Severity (-5 pts)</option>
            <option value="medium">Medium Severity (-2 pts)</option>
            <option value="low">Low Severity (Info)</option>
          </select>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Issue description shown in report"
            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-rose-400"
          />
          <input
            value={extensions}
            onChange={(e) => setExtensions(e.target.value)}
            placeholder="Extensions filter (optional: .ts,.js,.py)"
            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-rose-400"
          />
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={ignoreCase}
                onChange={(e) => setIgnoreCase(e.target.checked)}
                className="accent-rose-500"
              />
              Case-insensitive
            </label>
            <button
              type="submit"
              className="rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-400"
            >
              Add Rule
            </button>
          </div>
        </div>
      </form>

      <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-slate-900/40">
        {rules.map((rule) => (
          <div key={rule.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={rule.enabled}
                onChange={() => setRules(toggleDetectionRule(rule.id))}
                className="mt-1 h-4 w-4 accent-rose-500"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className={`font-medium ${rule.enabled ? 'text-slate-100' : 'text-slate-500 line-through'}`}>
                    {rule.name}
                  </span>
                  {rule.isCustom && (
                    <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-xs text-indigo-300">Custom</span>
                  )}
                </div>
                <p className="text-xs text-slate-400">{rule.desc}</p>
                {rule.pattern && (
                  <code className="mt-1 inline-block rounded bg-slate-950 px-2 py-0.5 text-xs text-amber-300">
                    /{rule.pattern}/{rule.flags || ''}
                  </code>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={rule.sev}
                onChange={(e) => handleSeverityChange(rule, e.target.value as Bug['sev'])}
                className="rounded border border-white/10 bg-slate-950 px-2.5 py-1 text-xs uppercase text-slate-200"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              {rule.isCustom && (
                <button
                  type="button"
                  onClick={() => setRules(deleteDetectionRule(rule.id))}
                  className="rounded border border-rose-500/30 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/10"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
