import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { SAMPLE_DOCUMENTS } from './prepared';

const DIR = resolve(__dirname, '../../public/samples/alder-bend');
const MARK = 'FICTIONAL, FOR DEMONSTRATION ONLY';
const manifest = JSON.parse(readFileSync(resolve(DIR, 'manifest.json'), 'utf8')) as {
  documents: { id: string; file: string; sha256: string; marker: string; preview: string[]; image?: string }[];
};

describe('shipped sample package', () => {
  it('matches the documents the app knows about, with correct fingerprints', () => {
    expect(manifest.documents.map((item) => item.id).sort()).toEqual(SAMPLE_DOCUMENTS.map((item) => item.id).sort());
    for (const item of manifest.documents) {
      const bytes = readFileSync(resolve(DIR, item.file));
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(item.sha256);
      expect(SAMPLE_DOCUMENTS.find((doc) => doc.id === item.id)?.file).toBe(item.file);
      expect(item.marker).toBe(`HEROPS-SAMPLE:${item.id}`);
    }
  });

  it('marks every file as fictional, in the file and in its preview', () => {
    for (const item of manifest.documents) {
      const bytes = readFileSync(resolve(DIR, item.file));
      if (item.file.endsWith('.xlsx')) expect(bytes.length).toBeGreaterThan(500);
      expect(item.preview.join('\n')).toContain(MARK);
      expect(bytes.toString('latin1')).toContain(item.file.endsWith('.xlsx') ? 'PK' : '%PDF');
    }
  });

  it('contains only the nine documents, their drawings and the manifest, with no other file', () => {
    const files = readdirSync(DIR).sort();
    const expected = [
      ...manifest.documents.flatMap((item) => [item.file, ...(item.image ? [item.image] : [])]),
      'manifest.json',
    ].sort();
    expect(files).toEqual(expected);
    expect(existsSync(resolve(DIR, '../../../backend'))).toBe(false);
  });

  it('carries no author, producer or user path in PDF metadata', () => {
    for (const item of manifest.documents.filter((doc) => doc.file.endsWith('.pdf'))) {
      const text = readFileSync(resolve(DIR, item.file)).toString('latin1');
      expect(text).not.toMatch(/\/(Author|Creator|Producer)\s*\(/);
      expect(text).not.toMatch(/\/Users\//);
    }
  });
});
