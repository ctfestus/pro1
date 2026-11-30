import { describe, expect, it } from 'vitest';
import { normalizeSheets, sheetsPlainText } from '@/lib/excel-sheet';
import { sanitizeFrameNote } from '@/lib/sanitize';

const sheetWith = (frames: unknown[]) => [{ name: 'S', cols: 4, rows: 4, cells: {}, frames }];

describe('Excel sheet frame notes', () => {
  it('keeps a note with text and drops one that is only empty markup', () => {
    const [s] = normalizeSheets(sheetWith([
      { a: 'A1', b: 'B2', note: '<p>Look at <strong>this</strong></p>' },
      { a: 'C1', b: 'C1', note: '<p></p>' },
      { a: 'D1', b: 'D1', note: 42 },
    ]));
    expect(s.frames[0].note).toBe('<p>Look at <strong>this</strong></p>');
    expect(s.frames[1]).not.toHaveProperty('note');
    expect(s.frames[2]).not.toHaveProperty('note');
  });

  it('adds notes to the plain text the lesson tutor reads', () => {
    const sheets = normalizeSheets(sheetWith([{ a: 'A1', b: 'B2', note: '<p>Churn <mark>rises</mark></p>' }]));
    expect(sheetsPlainText('Book', sheets)).toContain('Note 1 (A1:B2): Churn rises');
  });

  it('sanitizes a note to the editor formatting only', () => {
    const html = sanitizeFrameNote('<p onclick="x()">Hi <mark>there</mark><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a> <a href="https://example.com" target="_blank" rel="noopener">ok</a></p>');
    expect(html).not.toMatch(/onclick|script|<img|onerror|javascript:/);
    expect(html).toContain('<mark>there</mark>');
    expect(html).toContain('href="https://example.com"');
  });
});
