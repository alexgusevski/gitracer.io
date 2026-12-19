#!/usr/bin/env node
// Tells Bing (and every IndexNow engine: Yandex, Seznam, Naver, Yep) which URLs are new or changed, right after a deploy.
// ChatGPT search and Copilot read Bing's index, so this gets new guides into AI answers faster. Google does not use IndexNow.
//
// Sends only URLs that are new or whose sitemap <lastmod> moved since the sitemap that was live before this deploy
// (`--previous <file>`, a copy of the live sitemap saved before `wrangler deploy`). Bing asks that unchanged URLs are
// never resubmitted: before this check, every deploy resent every page changed in the last 2 days . Without a usable snapshot it falls back to URLs with lastmod in the last DAYS days (default 2).
// `--all` sends every sitemap URL (use once after a big launch). Never fails the deploy: errors are logged, exit code 0.
//
//   node scripts/indexnow.mjs [--previous live-sitemap.xml] [--all] [--days 2] [--dry-run]
import { readFileSync } from 'node:fs';

const HOST = 'gitracer.io';
const KEY = '9f0aed018a2d889d50616c66dbc6964d'; // public by design: served at https://gitracer.io/<key>.txt (public/<key>.txt)
const SITEMAP = 'dist/sitemap.xml';

const args = process.argv.slice(2);
const all = args.includes('--all');
const dryRun = args.includes('--dry-run');
const days = Number(args[args.indexOf('--days') + 1]) || Number(process.env.INDEXNOW_DAYS) || 2;
const previousFile = args.includes('--previous') ? args[args.indexOf('--previous') + 1] : '';

const parse = xml => [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?\s*<\/url>/g)].map(m => ({ loc: m[1], lastmod: m[2] ?? '' }));
let entries = [];
try {
  entries = parse(readFileSync(SITEMAP, 'utf8'));
} catch (err) {
  console.log(`::warning::IndexNow: could not read ${SITEMAP} (${err.message}); nothing submitted (deploy is fine).`);
  process.exit(0);
}

let previous = null;
if (previousFile) {
  try {
    const list = parse(readFileSync(previousFile, 'utf8'));
    if (list.length) previous = new Map(list.map(e => [e.loc, e.lastmod]));
    else console.log(`IndexNow: ${previousFile} has no sitemap entries; falling back to the ${days}-day window`);
  } catch (err) {
    console.log(`IndexNow: could not read ${previousFile} (${err.message}); falling back to the ${days}-day window`);
  }
}

let urls, why;
if (all) {
  urls = entries.map(e => e.loc); why = 'all';
} else if (previous) {
  // New URL, or a lastmod newer than the one that was live. A page whose date moved backwards did not change for readers.
  urls = entries.filter(e => !previous.has(e.loc) || (e.lastmod && e.lastmod > previous.get(e.loc))).map(e => e.loc);
  why = 'new or changed since the live sitemap';
} else {
  const cutoff = new Date(Date.now() - days * 86400e3).toISOString().slice(0, 10);
  urls = entries.filter(e => e.lastmod && e.lastmod >= cutoff).map(e => e.loc);
  why = `lastmod >= ${cutoff}`;
}

console.log(`IndexNow: ${entries.length} URLs in sitemap, ${urls.length} to submit (${why})`);
for (const u of urls) console.log(`  ${u}`);
if (!urls.length || dryRun) process.exit(0);

try {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls.slice(0, 10000) }),
    signal: AbortSignal.timeout(20000),
  });
  const note = { 200: 'accepted', 202: 'accepted, key check pending', 400: 'bad request', 403: 'key not valid', 422: 'URL/host does not match key', 429: 'too many requests' }[res.status] ?? '';
  console.log(`IndexNow: HTTP ${res.status} ${note} ${(await res.text()).slice(0, 300)}`);
  if (res.status >= 400) console.log('::warning::IndexNow submission was not accepted (deploy is fine).');
} catch (err) {
  console.log(`::warning::IndexNow request failed: ${err.message} (deploy is fine).`);
}
