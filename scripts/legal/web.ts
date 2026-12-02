// The Terms of Use and the Privacy Policy as web pages (M1.4, Q275 A): petracity.siqexperiance.com/legal/terms and
// /legal/privacy, made from the same texts as the app (docs/legal/*.md, through legal.generated.ts), so the two never
// differ. Google's sign-in setup, and later Google Play and the App Store, ask for a public Privacy Policy link.
// `pnpm deploy:prepare` writes them into the deploy build; `node scripts/legal/web.ts --out <folder>` writes a preview.
// Plain static HTML with the brand tokens and the dashboard's own font files: no scripts, nothing from other sites.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inlineRuns, legalText } from '../../packages/shared/src/legal.ts';
import type { LegalBlock } from '../../packages/shared/src/legal.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The pages: their path under /legal/, the document and the menu label. */
export const LEGAL_PAGES = [
  { slug: 'terms', document: 'terms', label: 'Terms of Use' },
  { slug: 'privacy', document: 'privacy', label: 'Privacy Policy' },
] as const;
type Slug = (typeof LEGAL_PAGES)[number]['slug'];

/** The font files the pages use, from the dashboard's own font packages (latin subsets, OFL). */
const FONTS = [
  { family: 'Arimo', weight: 400, file: 'arimo-latin-400-normal.woff2', from: '@fontsource/arimo' },
  { family: 'Arimo', weight: 700, file: 'arimo-latin-700-normal.woff2', from: '@fontsource/arimo' },
  { family: 'Cinzel', weight: 700, file: 'cinzel-latin-700-normal.woff2', from: '@fontsource/cinzel' },
] as const;

interface Tokens {
  readonly color: Record<string, { readonly value: string }>;
}
const tokens = JSON.parse(readFileSync(join(root, 'brand', 'tokens.json'), 'utf8')) as Tokens;
const color = (name: string): string => {
  const value = tokens.color[name]?.value;
  if (!value) throw new Error(`brand/tokens.json has no color "${name}"`);
  return value;
};

const escape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A line of legal text as HTML: **bold** runs, and email addresses and https links made clickable. */
export function inlineHtml(text: string): string {
  return inlineRuns(text)
    .map((run) => {
      const html = escape(run.text).replace(
        /(https:\/\/[^\s<]+[^\s<.,;:)])|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
        (match, url: string | undefined) =>
          url ? `<a href="${url}" rel="noopener">${url}</a>` : `<a href="mailto:${match}">${match}</a>`,
      );
      return run.bold ? `<strong>${html}</strong>` : html;
    })
    .join('');
}

function blocksHtml(blocks: readonly LegalBlock[]): string {
  const out: string[] = [];
  let list: string[] = [];
  const closeList = () => {
    if (list.length > 0) out.push(`<ul>\n${list.join('\n')}\n</ul>`);
    list = [];
  };
  for (const block of blocks) {
    if (block.kind === 'bullet') {
      list.push(`<li>${inlineHtml(block.text)}</li>`);
      continue;
    }
    closeList();
    if (block.kind === 'heading') out.push(`<h2>${inlineHtml(block.text)}</h2>`);
    else if (block.kind === 'paragraph') out.push(`<p>${inlineHtml(block.text)}</p>`);
    else {
      const head = block.header.map((cell) => `<th scope="col">${inlineHtml(cell)}</th>`).join('');
      const rows = block.rows.map((row) => `<tr>${row.map((cell) => `<td>${inlineHtml(cell)}</td>`).join('')}</tr>`);
      out.push(
        `<div class="table" role="region" aria-label="Table" tabindex="0"><table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${rows.join('\n')}\n</tbody>\n</table></div>`,
      );
    }
  }
  closeList();
  return out.join('\n');
}

function css(): string {
  const fonts = FONTS.map(
    (f) =>
      `@font-face{font-family:${f.family};font-style:normal;font-weight:${f.weight};font-display:swap;src:url(../fonts/${f.file}) format("woff2")}`,
  ).join('\n');
  return `${fonts}
:root{color-scheme:dark;--page:${color('black')};--surface:${color('dark')};--accent:${color('sand')};--heading:${color('white')};--body:${color('gray-300')};--support:${color('gray-400')};--line:rgba(255,255,255,.1)}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--body);font:400 17px/27px Arimo,Arial,sans-serif;display:flex;flex-direction:column;min-height:100vh}
a{color:var(--accent);text-underline-offset:3px}
a:hover{color:var(--heading)}
a:focus-visible,.table:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}
.skip{position:absolute;inset-inline-start:-9999px}
.skip:focus{inset-inline-start:16px;top:16px;background:var(--surface);padding:12px 16px;z-index:1}
header,footer{border-block-end:1px solid var(--line)}
footer{border-block-end:0;border-block-start:1px solid var(--line)}
.bar{max-width:960px;margin:0 auto;padding:16px 24px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.brand{font:700 22px/28px Cinzel,Georgia,serif;color:var(--accent);letter-spacing:.5px}
nav{display:flex;flex-wrap:wrap;gap:8px}
nav a{min-height:48px;padding:0 14px;display:inline-flex;align-items:center;border-radius:12px;color:var(--body);text-decoration:none;font-size:16px}
nav a[aria-current="page"]{background:rgba(255,255,255,.06);color:var(--heading);font-weight:700}
main{flex:1}
article{max-width:760px;margin:0 auto;padding:48px 24px 64px;display:flex;flex-direction:column;gap:18px}
h1{margin:0;font:700 40px/48px Cinzel,Georgia,serif;color:var(--heading)}
h2{margin:16px 0 0;font-size:22px;line-height:30px;font-weight:700;color:var(--heading)}
p,ul{margin:0}
ul{padding-inline-start:22px;display:flex;flex-direction:column;gap:8px}
.table{overflow-x:auto;border:1px solid var(--line);border-radius:14px}
table{width:100%;min-width:560px;border-collapse:collapse;font-size:15px;line-height:22px}
th{background:var(--surface);color:var(--heading);font-weight:700;text-align:start;padding:12px 14px}
td{padding:12px 14px;vertical-align:top;border-block-start:1px solid var(--line)}
.small{font-size:14px;line-height:20px;color:var(--support)}
@media (max-width:480px){h1{font-size:32px;line-height:40px}article{padding-block-start:32px}}`;
}

/** One page, as a complete HTML document. */
export function legalPageHtml(slug: Slug): string {
  const page = LEGAL_PAGES.find((p) => p.slug === slug);
  if (!page) throw new Error(`No legal page "${slug}"`);
  const text = legalText(page.document);
  const nav = LEGAL_PAGES.map(
    (p) => `<a href="../${p.slug}/"${p.slug === slug ? ' aria-current="page"' : ''}>${escape(p.label)}</a>`,
  ).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(text.title)} · Petra City</title>
<meta name="description" content="${escape(`Petra City's ${text.title}.`)}">
<style>
${css()}
</style>
</head>
<body>
<a class="skip" href="#text">Skip to the text</a>
<header><div class="bar"><span class="brand">Petra City</span><nav aria-label="Legal">
${nav}
</nav></div></header>
<main id="text"><article>
<h1>${escape(text.title)}</h1>
${blocksHtml(text.blocks)}
</article></main>
<footer><div class="bar"><span class="small">SIQ (Siq for Creative Technical Solutions) · Wadi Musa, Petra District, Jordan · <a href="mailto:info@siqexperiance.com">info@siqexperiance.com</a></span></div></footer>
</body>
</html>
`;
}

/** Writes legal/terms/index.html, legal/privacy/index.html and legal/fonts/ into a folder. */
export function writeLegalPages(folder: string): void {
  for (const page of LEGAL_PAGES) {
    mkdirSync(join(folder, page.slug), { recursive: true });
    writeFileSync(join(folder, page.slug, 'index.html'), legalPageHtml(page.slug));
  }
  mkdirSync(join(folder, 'fonts'), { recursive: true });
  for (const font of FONTS) {
    cpSync(
      join(root, 'apps', 'dashboard', 'node_modules', font.from, 'files', font.file),
      join(folder, 'fonts', font.file),
    );
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const at = process.argv.indexOf('--out');
  if (at < 0 || !process.argv[at + 1]) {
    console.error('Usage: node scripts/legal/web.ts --out <folder>');
    process.exit(1);
  }
  const folder = resolve(process.argv[at + 1] as string);
  writeLegalPages(folder);
  console.log(`Wrote the legal pages into ${folder}`);
}
