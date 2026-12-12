// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { escapeHtml, sanitizeHtml } from './sanitizeHtml';

describe('sanitizeHtml', () => {
  it('remove código executável', () => {
    expect(sanitizeHtml('oi<script>alert(1)</script>')).toBe('oi');
    expect(sanitizeHtml('<img src="x" onerror="alert(1)">')).toBe('<img src="x">');
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<svg><script>alert(1)</script></svg>')).not.toContain('script');
  });

  it('mantém a formatação comum dos cards do Anki', () => {
    const html = '<div style="color: red"><b>give</b> <i>up</i><br>desistir</div>';
    expect(sanitizeHtml(html)).toBe(html);
  });

  it('aceita valores vazios', () => {
    expect(sanitizeHtml(undefined)).toBe('');
  });

  it('escapa texto puro', () => {
    expect(escapeHtml('a < b & c')).toBe('a &lt; b &amp; c');
  });
});
