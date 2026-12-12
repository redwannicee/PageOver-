// Automated tests for FR-01 / FR-03 ZIP upload and safe extraction (Md. Redwan Rashid Nice)
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { readZip } from '../lib/zip';

async function makeZip(files: Record<string, string>, name = 'project.zip') {
  const z = new JSZip();
  for (const [p, c] of Object.entries(files)) z.file(p, c);
  const buf = await z.generateAsync({ type: 'arraybuffer' });
  return new File([buf], name);
}

describe('FR-01/FR-03 ZIP upload and extraction', () => {
  it('AT-01 reads every file of a valid ZIP with path and size', async () => {
    const f = await makeZip({ 'app/index.html': '<h1>Hi</h1>', 'app/main.js': 'console.log(1)' });
    const out = await readZip(f);
    expect(out.map(x => x.path).sort()).toEqual(['app/index.html', 'app/main.js']);
    expect(out.find(x => x.path === 'app/main.js')!.text).toBe('console.log(1)');
  });
  it('AT-02 rejects a file that is not .zip', async () => {
    await expect(readZip(new File(['abc'], 'project.rar'))).rejects.toThrow('Only .zip files are supported.');
  });
  it('AT-03 rejects an empty file', async () => {
    await expect(readZip(new File([], 'empty.zip'))).rejects.toThrow('The file is empty.');
  });
  it('AT-04 rejects a damaged archive', async () => {
    await expect(readZip(new File(['not a zip'], 'broken.zip'))).rejects.toThrow('Not a valid or readable ZIP archive.');
  });
  it('AT-05 skips node_modules and .git folders', async () => {
    const f = await makeZip({ 'p/src/a.ts': 'let a = 1', 'p/node_modules/x/index.js': 'x', 'p/.git/HEAD': 'ref' });
    expect((await readZip(f)).map(x => x.path)).toEqual(['p/src/a.ts']);
  });
  it('AT-06 rejects a ZIP that only has skipped folders', async () => {
    const f = await makeZip({ 'p/node_modules/x/index.js': 'x' });
    await expect(readZip(f)).rejects.toThrow('The ZIP archive contains no analysable files.');
  });
});
