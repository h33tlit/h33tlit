// Builds the live README cards (repo cards, activity stats, contribution heatmap)
// from the GitHub API. Runs daily in .github/workflows/cards.yml.
// Usage: GITHUB_TOKEN=... node scripts/build-cards.mjs   (or DATA=data.json for offline)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'live');
const USER = 'h33tlit';
const REPOS = [
  ['secret-regex-list', 'Regex', 'Copy-paste regex for spotting leaked API keys, tokens and private keys.'],
  ['Jbin-website-secret-scraper', 'Python', 'Crawls every URL and JS file on a site and pulls out exposed secrets.'],
  ['Nuclei-and-Subfinder-API', 'Python', 'Self-hosted web API around Nuclei and Subfinder for automated scanning.'],
  ['SniffCon-Ultimate-Recon-Dashboard-For-Bug-Bounty-And-Pentesting', 'Recon', 'Recon dashboard that runs scans and organises results for bug bounty.', 'SniffCon'],
  ['Parameter-Reflect-Finder', 'Python', 'Finds reflected parameters worth testing for XSS and open redirects.'],
  ['interactive-portfolio-template', 'HTML', 'The animated comic-story portfolio behind jubaeralnazi.com. Free template.', 'Portfolio template'],
];
const DOT = { Python: '#3572A5', Go: '#00ADD8', Regex: '#ff6b1f', Recon: '#5cc8bf', HTML: '#e34c26' };

const font = (f) => readFileSync(join(ROOT, 'scripts', 'fonts', f)).toString('base64');
const FONTS = `<style>
@font-face{font-family:IS;src:url(data:font/woff2;base64,${font('instrument-serif-latin-400-normal.woff2')})}
@font-face{font-family:GM;src:url(data:font/woff2;base64,${font('geist-mono-latin-400-normal.woff2')})}
@font-face{font-family:GS;src:url(data:font/woff2;base64,${font('geist-sans-latin-400-normal.woff2')})}
.k{font:12px GM,monospace;letter-spacing:2px;fill:#a29eae}
.t{font:28px IS,Georgia,serif;fill:#ece8df}
.d{font:14px GS,Helvetica,Arial,sans-serif;fill:#cfcac0}
.n{font:56px IS,Georgia,serif;fill:#ece8df}
.s{font:13px GM,monospace;fill:#ece8df}
.m{font:13px GM,monospace;fill:#a29eae}
</style>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (n) => Number(n).toLocaleString('en-US');
const wrap = (s, max) => { const out = []; let line = ''; for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > max) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; };

async function gh(path, body) {
  const r = await fetch('https://api.github.com' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${process.env.STATS_TOKEN || process.env.GITHUB_TOKEN}`, 'User-Agent': USER, Accept: 'application/vnd.github+json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json();
}

async function load() {
  if (process.env.DATA) return JSON.parse(readFileSync(process.env.DATA, 'utf8'));
  const repos = {};
  for (const [name] of REPOS) { const j = await gh(`/repos/${USER}/${name}`); repos[name] = { stars: j.stargazers_count, forks: j.forks_count }; }
  const owned = await gh(`/users/${USER}/repos?per_page=100&type=owner`);
  const totalStars = owned.filter((r) => !r.fork).reduce((a, r) => a + r.stargazers_count, 0);
  const q = await gh('/graphql', { query: `{
    user(login:"${USER}"){ followers{totalCount}
      contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ contributionCount } } } } } }` });
  const u = q.data.user, cal = u.contributionsCollection.contributionCalendar;
  const count = async (path) => (await gh(path)).total_count;
  return {
    repos, totalStars, followers: u.followers.totalCount,
    contributions: cal.totalContributions,
    commits: await count(`/search/commits?q=author:${USER}&per_page=1`),
    prs: await count(`/search/issues?q=type:pr+author:${USER}&per_page=1`),
    merged: await count(`/search/issues?q=type:pr+is:merged+author:${USER}&per_page=1`),
    weeks: cal.weeks.map((w) => w.contributionDays.map((d) => d.contributionCount)),
  };
}

function repoCard([name, lang, desc, label], i, d) {
  const W = 400, H = 180, r = d.repos[name] || { stars: 0, forks: 0 };
  const hot = i === 0;
  const lines = wrap(desc, 44).map((l, j) => `<text class="d" x="24" y="${118 + j * 21}">${esc(l)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${FONTS}
<defs><radialGradient id="g" cx="1" cy="0" r="1"><stop offset="0" stop-color="#ff6b1f" stop-opacity=".22"/><stop offset=".6" stop-color="#ff6b1f" stop-opacity="0"/></radialGradient></defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" fill="#16141f" stroke="${hot ? 'rgba(255,107,31,.45)' : 'rgba(236,232,223,.1)'}"/>
${hot ? `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" fill="url(#g)"/>` : ''}
<text class="k" x="24" y="36">${esc(lang.toUpperCase())}</text>
<text class="s" x="${W - 24}" y="36" text-anchor="end">★ ${fmt(r.stars)}<tspan class="m">  ·  ⑂ ${fmt(r.forks)}</tspan></text>
<text class="t" x="24" y="84">${esc(label || name)}</text>${lines}
<circle cx="${W - 28}" cy="${H - 26}" r="5" fill="${DOT[lang] || '#a29eae'}"/></svg>`;
}

function statsCard(d) {
  const W = 1280, H = 170, tiles = [
    ['COMMITS', d.commits, 'all time'],
    ['PULL REQUESTS', d.prs, 'opened, all time'],
    ['MERGED PRS', d.merged, `${Math.round(100 * d.merged / Math.max(1, d.prs))}% merge rate`],
    ['STARS EARNED', d.totalStars, `on my repos · ${fmt(d.followers)} followers`],
  ];
  const tw = (W - 3 * 14) / 4;
  const body = tiles.map(([k, n, sub], i) => { const x = i * (tw + 14); return `<g transform="translate(${x},0)"><rect x=".5" y=".5" width="${tw - 1}" height="${H - 1}" rx="18" fill="#16141f" stroke="rgba(236,232,223,.1)"/>
<text class="k" x="24" y="38">${k}</text><text class="n" x="22" y="104">${fmt(n)}</text><text class="d" x="24" y="142">${esc(sub)}</text></g>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${FONTS}${body}</svg>`;
}

function heatmap(d) {
  const weeks = d.weeks.slice(-53), cell = 18, gap = 5, padX = 24, padY = 56;
  const W = 1280, H = padY + 7 * (cell + gap) + 30;
  const max = Math.max(1, ...weeks.flat());
  const shade = (v) => v === 0 ? 'rgba(236,232,223,.06)' : `rgba(255,107,31,${(0.25 + 0.75 * Math.min(1, v / Math.max(4, max * 0.6))).toFixed(2)})`;
  const step = (W - 2 * padX) / weeks.length;
  const sz = Math.min(cell, step - 4);
  let cells = '';
  weeks.forEach((w, x) => w.forEach((v, y) => { cells += `<rect x="${(padX + x * step).toFixed(1)}" y="${padY + y * (sz + 4)}" width="${sz.toFixed(1)}" height="${sz.toFixed(1)}" rx="3" fill="${shade(v)}"/>`; }));
  const h2 = padY + 7 * (sz + 4) + 30;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h2}" viewBox="0 0 ${W} ${h2}">${FONTS}
<rect x=".5" y=".5" width="${W - 1}" height="${h2 - 1}" rx="18" fill="#16141f" stroke="rgba(236,232,223,.1)"/>
<text class="k" x="${padX}" y="34">LAST 12 MONTHS</text><text class="s" x="${W - padX}" y="34" text-anchor="end">${fmt(d.contributions)} contributions</text>
${cells}</svg>`;
}

const d = await load();
mkdirSync(OUT, { recursive: true });
REPOS.forEach((r, i) => writeFileSync(join(OUT, `repo-${i}.svg`), repoCard(r, i, d)));
writeFileSync(join(OUT, 'activity.svg'), statsCard(d));
if (d.weeks?.length) writeFileSync(join(OUT, 'heatmap.svg'), heatmap(d));
console.log('cards built', JSON.stringify({ ...d, weeks: d.weeks?.length }));
