import { describe, it, expect } from 'vitest';
import { parseCsv, parseChromeCsv } from './csv';

describe('parseCsv', () => {
  it('parses simple rows', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('handles quoted fields with commas and escaped quotes', () => {
    expect(parseCsv('a,b\n"x,y","he said ""hi"""')).toEqual([
      ['a', 'b'],
      ['x,y', 'he said "hi"'],
    ]);
  });
  it('handles embedded newlines inside quotes', () => {
    expect(parseCsv('a\n"line1\nline2"')).toEqual([['a'], ['line1\nline2']]);
  });
  it('ignores a trailing newline', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('parseChromeCsv', () => {
  const header = 'name,url,username,password,note';
  it('maps columns by header regardless of order/case', () => {
    const text = `URL,Username,Password\nhttps://x.com,alice,secret`;
    expect(parseChromeCsv(text)).toEqual([
      { name: '', url: 'https://x.com', username: 'alice', password: 'secret', note: '' },
    ]);
  });
  it('parses the standard Chrome export', () => {
    const text = `${header}\nGitHub,https://github.com/login,bob,pw123,note here`;
    expect(parseChromeCsv(text)).toEqual([
      { name: 'GitHub', url: 'https://github.com/login', username: 'bob', password: 'pw123', note: 'note here' },
    ]);
  });
  it('skips blank lines', () => {
    const text = `${header}\nA,https://a.com,u,p,\n\n`;
    expect(parseChromeCsv(text)).toHaveLength(1);
  });
});
