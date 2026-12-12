import { describe, expect, it } from 'vitest';
import { parseSharedText } from './sharedText';

const parse = (params: Record<string, string>) => parseSharedText(new URLSearchParams(params));

describe('parseSharedText', () => {
  it('tira as aspas e o link que o Chrome acrescenta à seleção', () => {
    expect(parse({ share_text: '"I ran out of time."\n https://site.com/a#:~:text=I%20ran' })).toBe('I ran out of time.');
  });

  it('mantém aspas que fazem parte da frase', () => {
    expect(parse({ share_text: 'He said "wait" twice' })).toBe('He said "wait" twice');
  });

  it('usa o título quando só veio um link, e ignora o resto', () => {
    expect(parse({ share_text: 'https://site.com', share_title: 'Great article' })).toBe('Great article');
    expect(parse({})).toBeNull();
  });
});
