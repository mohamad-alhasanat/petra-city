import { describe, expect, it } from 'vitest';
import { legalText } from '../../packages/shared/src/legal.ts';
import { inlineHtml, legalPageHtml } from './web.ts';

describe('the legal pages on the web (M1.4, Q275 A)', () => {
  it('are made from the same text as the app', () => {
    for (const [slug, document] of [
      ['terms', 'terms'],
      ['privacy', 'privacy'],
    ] as const) {
      const html = legalPageHtml(slug);
      const text = legalText(document);
      expect(html).toContain(`<h1>${text.title}</h1>`);
      expect(html).toContain(`<title>${text.title} · Petra City</title>`);
      const headings = text.blocks.filter((b) => b.kind === 'heading');
      expect(html.match(/<h2>/g)).toHaveLength(headings.length);
      // The page it is on is marked in the menu.
      expect(html).toMatch(new RegExp(`<a href="\\.\\./${slug}/" aria-current="page">`));
    }
  });

  it('say what Google sign-in shares', () => {
    expect(legalPageHtml('privacy')).toContain('If you sign in with Google: the ID Google gives your Google account');
    expect(legalPageHtml('terms')).toContain('the Google account you sign in with');
  });

  it('load nothing from other sites and run no scripts', () => {
    for (const slug of ['terms', 'privacy'] as const) {
      const html = legalPageHtml(slug);
      expect(html).not.toMatch(/<script|<link|@import|url\(https?:/i);
    }
  });

  it('write bold runs, links and addresses safely', () => {
    expect(inlineHtml('**Google,** a <b> & info@siqexperiance.com, see https://visitpetra.jo.')).toBe(
      '<strong>Google,</strong> a &lt;b&gt; &amp; <a href="mailto:info@siqexperiance.com">info@siqexperiance.com</a>, see <a href="https://visitpetra.jo" rel="noopener">https://visitpetra.jo</a>.',
    );
  });
});
