// Automated tests for FR-2, FR-4, FR-7 (Most. Sumaiya Akter Shraboni)
import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseRepo, checkLive } from '../lib/github';
import { langShare, detectFrameworks } from '../lib/languages';

describe('FR-2 GitHub URL parsing', () => {
  it('AT-07 accepts a normal repository URL', () => {
    expect(parseRepo('https://github.com/facebook/react')).toEqual({ o: 'facebook', r: 'react' });
  });
  it('AT-08 removes .git and extra path parts', () => {
    expect(parseRepo('https://github.com/vitejs/vite.git')).toEqual({ o: 'vitejs', r: 'vite' });
    expect(parseRepo('https://github.com/vitejs/vite/tree/main/docs')).toEqual({ o: 'vitejs', r: 'vite' });
  });
  it('AT-09 rejects a URL without https or owner/repo', () => {
    expect(() => parseRepo('github.com/facebook/react')).toThrow('Invalid URL');
    expect(() => parseRepo('https://gitlab.com/a/b')).toThrow('Invalid URL');
    expect(() => parseRepo('https://github.com/onlyowner')).toThrow('Invalid URL');
  });
});

describe('FR-4 language share and framework detection', () => {
  it('AT-10 calculates language percentage by file size', () => {
    const r = langShare([{ path: 'a.ts', size: 300 }, { path: 'b.tsx', size: 300 }, { path: 'c.css', size: 400 }]);
    expect(r[0]).toMatchObject({ name: 'TypeScript', pct: 60 });
    expect(r[1]).toMatchObject({ name: 'CSS', pct: 40 });
  });
  it('AT-11 ignores files with unknown extensions', () => {
    expect(langShare([{ path: 'logo.png', size: 999 }, { path: 'x.py', size: 10 }])).toEqual([
      { name: 'Python', color: '#3572A5', pct: 100 },
    ]);
  });
  it('AT-12 detects frameworks from config file names', () => {
    const fw = detectFrameworks(['package.json', 'vite.config.ts', 'src/App.tsx', '.github/workflows/deploy.yml', 'manage.py']);
    expect(fw).toEqual(expect.arrayContaining(['React', 'Node.js', 'Vite', 'GitHub Actions', 'Django']));
  });
  it('AT-13 returns an empty list when nothing matches', () => {
    expect(detectFrameworks(['notes.txt', 'image.jpg'])).toEqual([]);
  });
});

describe('FR-7 live deployment check', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('AT-14 marks a link reachable when fetch succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null)));
    const r = await checkLive([['Homepage', 'https://example.org']]);
    expect(r).toEqual([{ label: 'Homepage', url: 'https://example.org', ok: true }]);
  });
  it('AT-15 marks a link unreachable when fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const r = await checkLive([['GitHub Pages', 'https://nobody.github.io/none/']]);
    expect(r[0].ok).toBe(false);
  });
  it('AT-16 skips an empty homepage value', async () => {
    vi.stubGlobal('fetch', vi.fn());
    expect(await checkLive([['Homepage', '']])).toEqual([]);
  });
});

// Real-project check: file list of github.com/dockersamples/example-voting-app (51 files)
import votingFiles from './fixtures/example-voting-app.files.json';

describe('Real project: example-voting-app', () => {
  it('AT-17 parseRepo reads owner and repo from the voting app URL', () => {
    expect(parseRepo('https://github.com/dockersamples/example-voting-app')).toEqual({ o: 'dockersamples', r: 'example-voting-app' });
  });
  it('AT-18 langShare finds 6 languages with JavaScript at 92.9%', () => {
    const r = langShare(votingFiles);
    expect(r.map(l => l.name)).toEqual(['JavaScript', 'C#', 'CSS', 'HTML', 'Python', 'Shell']);
    expect(r[0].pct).toBe(92.9);
  });
  it('AT-19 detectFrameworks finds Node.js, Flask/Python, Docker and GitHub Actions', () => {
    expect(detectFrameworks(votingFiles.map(f => f.path))).toEqual(['Node.js', 'Flask/Python', 'Docker', 'GitHub Actions']);
  });
});
