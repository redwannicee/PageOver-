// FR-5, FR-6 · Owner: Md. Redwan Rashid Nice (0242310005341105) — customizable rule-based bug scan, AI estimate, uniqueness, overall score
import type { Analysis, Bug, DetectionRule, FileItem } from '../types';
import { detectFrameworks, langShare } from './languages';
import { loadRules, saveRules } from './store';

export const DEFAULT_RULES: DetectionRule[] = [
  { id: 'rule-eval', name: 'eval() Usage', desc: 'Use of eval() — code injection risk', sev: 'high', pattern: '\\beval\\s*\\(', enabled: true },
  { id: 'rule-xss', name: 'DOM XSS Sink', desc: 'Possible XSS via innerHTML', sev: 'high', pattern: '\\.innerHTML\\s*=|dangerouslySetInnerHTML', enabled: true },
  { id: 'rule-sqli', name: 'SQL Injection', desc: 'Possible SQL injection (string-built query)', sev: 'high', pattern: '(SELECT|INSERT|UPDATE|DELETE)\\s[^;\\n]*(\\+\\s*\\$?\\w|\\$_(GET|POST|REQUEST)|\\$\\{)', flags: 'i', enabled: true },
  { id: 'rule-secret', name: 'Hard-coded Secret', desc: 'Hard-coded secret/credential', sev: 'high', pattern: '(password|passwd|secret|api[_-]?key|token)\\s*[:=]\\s*["\'][^"\']{6,}["\']', flags: 'i', enabled: true },
  { id: 'rule-hash', name: 'Weak Hashing', desc: 'Weak hashing (MD5/SHA-1)', sev: 'high', pattern: '\\bmd5\\s*\\(|createHash\\(\\s*[\'"](md5|sha1)[\'"]', flags: 'i', enabled: true },
  { id: 'rule-docwrite', name: 'document.write()', desc: 'document.write() usage', sev: 'medium', pattern: 'document\\.write\\s*\\(', enabled: true },
  { id: 'rule-empty-catch', name: 'Empty Catch Block', desc: 'Empty catch block swallows errors', sev: 'medium', pattern: 'catch\\s*(\\([^)]*\\))?\\s*\\{\\s*\\}', enabled: true },
  { id: 'rule-settimeout', name: 'String setTimeout', desc: 'setTimeout with string argument', sev: 'medium', pattern: 'setTimeout\\s*\\(\\s*["\']', enabled: true },
  { id: 'rule-console', name: 'Console Log', desc: 'console.log left in code', sev: 'low', pattern: 'console\\.log\\(', enabled: true },
  { id: 'rule-var', name: 'Legacy var', desc: 'var declaration (prefer const/let)', sev: 'low', pattern: '\\bvar\\s+\\w+', enabled: true },
  { id: 'rule-todo', name: 'Unresolved Marker', desc: 'Unresolved TODO/FIXME', sev: 'low', pattern: 'TODO|FIXME|HACK', enabled: true },
  { id: 'struct-env', name: 'Exposed .env', desc: '.env present without .gitignore', sev: 'high', pattern: '', enabled: true },
  { id: 'struct-readme', name: 'Missing README', desc: 'No README found', sev: 'low', pattern: '', enabled: true },
  { id: 'struct-license', name: 'Missing LICENSE', desc: 'No LICENSE found', sev: 'low', pattern: '', enabled: true },
];

const ORD: Record<Bug['sev'], number> = { high: 0, medium: 1, low: 2 };

export function getEffectiveRules(): DetectionRule[] {
  const saved = loadRules();
  if (!saved.length) return DEFAULT_RULES.map((r) => ({ ...r }));

  const savedMap = new Map(saved.map((r) => [r.id, r]));
  const mergedDefaults = DEFAULT_RULES.map((def) => {
    const override = savedMap.get(def.id);
    return override ? { ...def, ...override, isCustom: false } : { ...def };
  });

  const defaultIds = new Set(DEFAULT_RULES.map((r) => r.id));
  const customRules = saved
    .filter((r) => !defaultIds.has(r.id))
    .map((r) => ({ ...r, isCustom: true }));

  return [...mergedDefaults, ...customRules];
}

export function upsertDetectionRule(rule: DetectionRule): DetectionRule[] {
  const current = getEffectiveRules();
  const exists = current.some((r) => r.id === rule.id);
  const updated = exists
    ? current.map((r) => (r.id === rule.id ? { ...r, ...rule } : r))
    : [...current, { ...rule, isCustom: true }];
  saveRules(updated);
  return updated;
}

export function toggleDetectionRule(id: string): DetectionRule[] {
  const updated = getEffectiveRules().map((r) =>
    r.id === id ? { ...r, enabled: !r.enabled } : r
  );
  saveRules(updated);
  return updated;
}

export function deleteDetectionRule(id: string): DetectionRule[] {
  const updated = getEffectiveRules().filter((r) => r.id !== id || !r.isCustom);
  saveRules(updated);
  return updated;
}

export function resetDetectionRules(): DetectionRule[] {
  const defaults = DEFAULT_RULES.map((r) => ({ ...r }));
  saveRules(defaults);
  return defaults;
}

function compileRuleRegex(rule: DetectionRule): RegExp | null {
  if (!rule.pattern.trim()) return null;
  try {
    return new RegExp(rule.pattern, rule.flags ?? '');
  } catch {
    return null;
  }
}

function matchesExtension(filePath: string, extensions?: string[]): boolean {
  if (!extensions || extensions.length === 0) return true;
  const lower = filePath.toLowerCase();
  return extensions.some((ext) => {
    const normalized = ext.trim().toLowerCase();
    if (!normalized) return false;
    return lower.endsWith(normalized.startsWith('.') ? normalized : `.${normalized}`);
  });
}

function scan(t: FileItem[], paths: string[], rules: DetectionRule[]): Bug[] {
  const out: Bug[] = [];
  const seen = new Set<string>();
  const activeRules = rules.filter((r) => r.enabled);
  const compiledContentRules = activeRules
    .map((rule) => ({ rule, regex: compileRuleRegex(rule) }))
    .filter((entry): entry is { rule: DetectionRule; regex: RegExp } => entry.regex !== null);

  for (const f of t) {
    if (!f.text) continue;
    for (const { rule, regex } of compiledContentRules) {
      if (seen.has(rule.id)) continue;
      if (!matchesExtension(f.path, rule.extensions)) continue;
      if (regex.test(f.text)) {
        seen.add(rule.id);
        out.push({ sev: rule.sev, desc: rule.desc, file: f.path, ruleId: rule.id });
      }
    }
  }

  const ruleMap = new Map(activeRules.map((r) => [r.id, r]));
  const has = (re: RegExp) => paths.some((p) => re.test(p));

  const envRule = ruleMap.get('struct-env');
  if (envRule && has(/(^|\/)\.env$/) && !has(/\.gitignore$/)) {
    out.push({ sev: envRule.sev, desc: envRule.desc, file: '.env', ruleId: envRule.id });
  }

  const readmeRule = ruleMap.get('struct-readme');
  if (readmeRule && !has(/readme/i)) {
    out.push({ sev: readmeRule.sev, desc: readmeRule.desc, file: '/', ruleId: readmeRule.id });
  }

  const licenseRule = ruleMap.get('struct-license');
  if (licenseRule && !has(/licen[sc]e/i)) {
    out.push({ sev: licenseRule.sev, desc: licenseRule.desc, file: '/', ruleId: licenseRule.id });
  }

  return out.sort((a, b) => ORD[a.sev] - ORD[b.sev]).slice(0, 30);
}

function aiScore(t: FileItem[]) {
  if (!t.length) return 0;
  let cm = 0, nm = 0, bp = 0, un = 0;
  for (const f of t) {
    const x = f.text!, L = x.split('\n'); if (L.length < 4) continue;
    if (L.filter(l => /^\s*(\/\/|#|\/\*|\*)/.test(l)).length / L.length > 0.15) cm++;
    if (/^\s*\/\/\s*(Initialize|Handle|Check if|Step \d|Validate|Process)/m.test(x) || /@param|@returns/.test(x)) nm++;
    if (/placeholder|lorem ipsum|example\.com|your[_-]?api[_-]?key/i.test(x)) bp++;
    const ind = L.map(l => /^( +)/.exec(l)?.[1].length).filter((n): n is number => !!n);
    if (ind.length > 4 && ind.filter(n => n % 2 === 0).length / ind.length > 0.95) un++;
  }
  const n = t.length;
  return Math.max(2, Math.min(98, Math.round((un / n) * 25 + (cm / n) * 20 + (nm / n) * 40 + (bp / n) * 15)));
}

function uniqueness(p: string[], nl: number, nf: number) {
  const h = (re: RegExp) => p.some(x => re.test(x));
  const s = 50 + (nl >= 5 ? 18 : nl >= 3 ? 10 : nl >= 2 ? 5 : 0) + (nf > 200 ? 18 : nf > 80 ? 12 : nf > 20 ? 6 : nf < 5 ? -12 : 0)
    + (h(/readme/i) ? 6 : 0) + (h(/test|spec/i) ? 14 : 0) + (h(/(^|\/)docs\//i) ? 6 : 0) + (h(/\.github\//) ? 5 : 0) + (h(/licen[sc]e/i) ? 4 : 0);
  return Math.max(8, Math.min(100, s));
}

export function analyze(
  name: string,
  source: string,
  files: FileItem[],
  live: Analysis['live'] = [],
  desc = '',
  customRules?: DetectionRule[]
): Analysis {
  const paths = files.map(f => f.path);
  const langs = langShare(files);
  const texts = files.filter(f => f.text);
  const activeRules = customRules ?? getEffectiveRules();
  const bugs = scan(texts, paths, activeRules);
  const unique = uniqueness(paths, langs.length, files.length);
  const pen = bugs.filter(b => b.sev === 'high').length * 5 + bugs.filter(b => b.sev === 'medium').length * 2;
  const score = Math.max(5, Math.min(100, Math.min(25, langs.length * 5) + Math.round(unique * 0.35) + Math.min(25, Math.round(files.length / 4)) + 15 - Math.min(20, pen)));

  return {
    id: Date.now().toString(36),
    name,
    source,
    at: Date.now(),
    desc,
    langs,
    platforms: detectFrameworks(paths),
    bugs,
    ai: aiScore(texts),
    unique,
    score,
    files: files.length,
    live,
  };
}

// Re-evaluates a stored scan from IndexedDB whenever detection rules are modified
export function reanalyzeStored(existing: Analysis, files: FileItem[], customRules?: DetectionRule[]): Analysis {
  const fresh = analyze(existing.name, existing.source, files, existing.live, existing.desc, customRules);
  return {
    ...fresh,
    id: existing.id,
    at: existing.at,
    hasStoredFiles: existing.hasStoredFiles,
  };
}
