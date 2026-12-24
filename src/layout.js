import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { html, esc } from './html.js';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url));
const FILES = { 'app.css': 'text/css; charset=utf-8', 'app.js': 'text/javascript; charset=utf-8', 'icon.svg': 'image/svg+xml', 'manifest.webmanifest': 'application/manifest+json' };
export const ASSETS = Object.fromEntries(Object.entries(FILES).map(([f, type]) => [f, { type, body: read(f) }]));
const swSource = read('sw.js').toString();
export const VERSION = createHash('sha256').update(Object.values(ASSETS).map((a) => a.body.toString()).join('') + swSource).digest('hex').slice(0, 10);
export const SW = swSource.replaceAll('__VERSION__', VERSION);
const at = (f) => `/s/${VERSION}/${f}`;

const NAV = [['/quiz', 'Quiz'], ['/careers', 'Careers'], ['/schools', 'Schools'], ['/opportunities', 'Scholarships'], ['/cv', 'CV help'], ['/advice', 'Advice']];

// Public pages look the same to everyone, signed in or not, so they can be stored for offline use.
export function page({ title, path = '', desc = '', body }) {
  const link = (h, t) => html`<a href="${h}"${path.startsWith(h) ? html` aria-current="page"` : ''}>${t}</a>`;
  return '<!doctype html>\n' + html`<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title === 'Home' ? 'Career Guide Liberia' : `${title} – Career Guide Liberia`}</title>
<meta name="description" content="${desc || 'Explore careers, schools, training, scholarships and jobs in Liberia. Free, and made for slow internet.'}">
<meta name="theme-color" content="#1d2a5c">
<link rel="stylesheet" href="${at('app.css')}">
<link rel="icon" href="${at('icon.svg')}" type="image/svg+xml">
<link rel="manifest" href="${at('manifest.webmanifest')}">
<script src="${at('app.js')}" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<header class="top"><div class="wrap">
<a class="brand" href="/">Career Guide <b>Liberia</b></a>
<nav aria-label="Main">${NAV.map(([h, t]) => link(h, t))}<span class="mine">${link('/me', 'My page')}</span></nav>
</div></header>
<p class="offline" id="offline" role="status" hidden>You are offline. You can still read pages you have saved.</p>
<main id="main" class="wrap" tabindex="-1">
${body}
</main>
<footer><div class="wrap">
<p><a href="/search">Search</a> <a href="/offline">Use offline</a> <a href="/about">About and privacy</a></p>
<p>Dates, fees and pay can change. Always check with the school or employer before you pay or travel.</p>
</div></footer>
</body>
</html>`.s;
}

export const options = (map, sel, any) => [any !== undefined ? html`<option value="">${any}</option>` : '',
  ...Object.entries(Array.isArray(map) ? Object.fromEntries(map.map((x) => [x, x])) : map).map(([k, t]) => html`<option value="${k}"${String(sel) === k ? html` selected` : ''}>${t}</option>`)];
export const select = (name, label, map, sel, any) => html`<label>${label}<select name="${name}">${options(map, sel, any)}</select></label>`;
// A word box that is always visible, with the other filters folded away so results stay on screen.
export const filterForm = ({ action, q, button, selects, on, open, extra = '' }) => html`<form class="filters" action="${action}" role="search">${extra}
<label>Search word<span class="row"><input name="q" type="search" value="${q}" maxlength="80"><button class="btn">${button}</button></span></label>
<details${open ? html` open` : ''}><summary>More filters${on ? ` (${on} on)` : ''}</summary><div class="grid">${selects}</div><button class="btn second">Use filters</button></details></form>`;
export const errorBox = (msg) => (msg ? html`<p class="msg bad" role="alert">${msg}</p>` : '');
export { esc };
