#!/usr/bin/env node
/**
 * Profile generator — zero dependencies, Node >= 20.
 *
 *  - Fetches live data from the GitHub API (GraphQL, with REST fallback)
 *  - Renders animated SVG cards (dark + light) into ./assets
 *  - Rewrites the <!--TAG:START--> ... <!--TAG:END--> blocks inside README.md
 *
 * Env:
 *   GH_TOKEN / GITHUB_TOKEN  token (a PAT with `read:user` also counts private contributions)
 *   GH_USER                  profile owner (defaults to profile.config.json -> username)
 *   MOCK=1                   use synthetic data (offline preview)
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const README = path.join(ROOT, 'README.md');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile.config.json'), 'utf8'));

const USER = process.env.GH_USER || process.env.GITHUB_REPOSITORY_OWNER || cfg.username;
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const MOCK = process.env.MOCK === '1';

/* ------------------------------------------------------------------ helpers */

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmt = (n) => {
  if (n == null) return '—';
  if (n >= 10000) return (n / 1000).toFixed(0) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
};

const niceCeil = (v) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const write = (file, content) => {
  fs.writeFileSync(path.join(ASSETS, file), content);
  console.log('  wrote assets/' + file);
};

/* --------------------------------------------------------------- data layer */

const QUERY = `
query ($login: String!) {
  user(login: $login) {
    name
    login
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, first: 100,
                 orderBy: { field: PUSHED_AT, direction: DESC }) {
      totalCount
      nodes {
        name description url stargazerCount forkCount pushedAt isArchived
        primaryLanguage { name color }
        languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount weekday } }
      }
    }
  }
}`;

async function gql() {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-metrics',
    },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error('GraphQL: ' + JSON.stringify(json.errors));
  return json.data.user;
}

function normalizeGraphQL(u) {
  const nodes = u.repositories.nodes;
  const langMap = new Map();
  for (const r of nodes)
    for (const e of r.languages.edges) {
      const cur = langMap.get(e.node.name) || { name: e.node.name, color: e.node.color || '#8b949e', size: 0 };
      cur.size += e.size;
      langMap.set(e.node.name, cur);
    }
  const cc = u.contributionsCollection;
  return {
    login: u.login,
    name: u.name || u.login,
    followers: u.followers.totalCount,
    publicRepos: u.repositories.totalCount,
    stars: nodes.reduce((s, r) => s + r.stargazerCount, 0),
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    totalContributions: cc.contributionCalendar.totalContributions,
    calendar: cc.contributionCalendar.weeks.map((w) =>
      w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, weekday: d.weekday }))
    ),
    langs: [...langMap.values()].sort((a, b) => b.size - a.size),
    repos: nodes.map((r) => ({
      name: r.name,
      description: r.description,
      url: r.url,
      stars: r.stargazerCount,
      pushedAt: r.pushedAt,
      archived: r.isArchived,
      lang: r.primaryLanguage?.name || null,
    })),
  };
}

async function rest(p) {
  const res = await fetch('https://api.github.com' + p, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'profile-metrics',
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`REST ${p} -> HTTP ${res.status}`);
  return res.json();
}

/** Fallback when no token / GraphQL fails: no contribution calendar, no PR/issue/commit counts. */
async function fetchRest() {
  const [u, all] = await Promise.all([
    rest(`/users/${USER}`),
    rest(`/users/${USER}/repos?per_page=100&sort=pushed&type=owner`),
  ]);
  const repos = all.filter((r) => !r.fork);
  const langMap = new Map();
  for (const r of repos)
    if (r.language) {
      const cur = langMap.get(r.language) || { name: r.language, color: '#8b949e', size: 0 };
      cur.size += 1;
      langMap.set(r.language, cur);
    }
  return {
    login: u.login,
    name: u.name || u.login,
    followers: u.followers,
    publicRepos: u.public_repos,
    stars: repos.reduce((s, r) => s + r.stargazers_count, 0),
    commits: null,
    prs: null,
    issues: null,
    totalContributions: null,
    calendar: null,
    langs: [...langMap.values()].sort((a, b) => b.size - a.size),
    repos: repos.map((r) => ({
      name: r.name,
      description: r.description,
      url: r.html_url,
      stars: r.stargazers_count,
      pushedAt: r.pushed_at,
      archived: r.archived,
      lang: r.language,
    })),
  };
}

function mockData() {
  const r = rng(7);
  const days = 371;
  const end = new Date();
  const start = new Date(end.getTime() - (days - 1) * 86400000);
  const flat = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const busy = r() > 0.35;
    flat.push({ date: d.toISOString().slice(0, 10), count: busy ? Math.floor(r() * r() * 14) : 0, weekday: d.getUTCDay() });
  }
  const weeks = [];
  let cur = [];
  for (const d of flat) {
    if (d.weekday === 0 && cur.length) {
      weeks.push(cur);
      cur = [];
    }
    cur.push(d);
  }
  if (cur.length) weeks.push(cur);
  return {
    login: USER,
    name: 'Tom',
    followers: 12,
    publicRepos: 9,
    stars: 34,
    commits: 612,
    prs: 18,
    issues: 7,
    totalContributions: flat.reduce((s, d) => s + d.count, 0),
    calendar: weeks,
    langs: [
      { name: 'Java', color: '#b07219', size: 52000 },
      { name: 'Python', color: '#3572A5', size: 31000 },
      { name: 'TypeScript', color: '#3178c6', size: 22000 },
      { name: 'JavaScript', color: '#f1e05a', size: 9000 },
      { name: 'C++', color: '#f34b7d', size: 6000 },
      { name: 'Dockerfile', color: '#384d54', size: 2500 },
      { name: 'Shell', color: '#89e051', size: 1200 },
      { name: 'CSS', color: '#563d7c', size: 900 },
    ],
    repos: [
      { name: 'fbu_chat_rag', description: 'AI university assistant (RAG)', url: `https://github.com/${USER}/fbu_chat_rag`, stars: 5, pushedAt: new Date().toISOString(), archived: false, lang: 'Java' },
    ],
  };
}

async function loadData() {
  if (MOCK) return mockData();
  if (TOKEN) {
    try {
      return normalizeGraphQL(await gql());
    } catch (e) {
      console.warn('! GraphQL failed, falling back to REST:', e.message);
    }
  } else {
    console.warn('! No token set — using REST fallback (contribution calendar disabled).');
  }
  return fetchRest();
}

/* ----------------------------------------------------------------- analysis */

function streaks(calendar) {
  const days = calendar.flat();
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].count > 0) current++;
    else if (i === days.length - 1) continue; // today may not have a commit yet
    else break;
  }
  return { current, longest };
}

/* ------------------------------------------------------------------- themes */

const THEMES = {
  dark: {
    bg: '#0d1117', border: '#30363d', text: '#e6edf3', muted: '#8b949e', accent: '#58a6ff', accent2: '#bc8cff',
    track: '#21262d', heat: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'],
  },
  light: {
    bg: '#ffffff', border: '#d0d7de', text: '#1f2328', muted: '#59636e', accent: '#0969da', accent2: '#8250df',
    track: '#eaeef2', heat: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
  },
};

const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif`;
const MONO = `ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace`;

const css = () => `
text{font-family:${FONT}}
.mono{font-family:${MONO}}
.fade{opacity:0;animation:fade .6s ease-out forwards}
.pop{opacity:0;transform-box:fill-box;transform-origin:center;animation:pop .45s cubic-bezier(.2,.9,.3,1.4) forwards}
.bar{transform:scaleX(0);transform-box:fill-box;transform-origin:left center;animation:grow 1.1s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes fade{to{opacity:1}}
@keyframes pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}
@keyframes grow{to{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01s!important;animation-delay:0s!important}}
`;

const card = (w, h, t, title, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">` +
  `<title>${esc(title)}</title><style>${css()}</style>` +
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${t.accent}"/><stop offset="1" stop-color="${t.accent2}"/></linearGradient></defs>` +
  `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>${inner}</svg>`;

const liveDot = (w, t) =>
  `<circle cx="${w - 92}" cy="30" r="4" fill="#3fb950"><animate attributeName="opacity" values="1;.25;1" dur="2s" repeatCount="indefinite"/></circle>` +
  `<text x="${w - 82}" y="34" font-size="10" fill="${t.muted}">auto-updated</text>`;

/* -------------------------------------------------------------------- cards */

function statsSvg(d, t) {
  const W = 410, H = 220;
  const items = [
    ['Stars earned', d.stars], ['Commits (1y)', d.commits],
    ['Pull requests', d.prs], ['Issues', d.issues],
    ['Public repos', d.publicRepos], ['Followers', d.followers],
  ];
  let s = `<text x="24" y="36" font-size="16" font-weight="700" fill="${t.text}">GitHub stats · @${esc(d.login)}</text>${liveDot(W, t)}`;
  items.forEach(([label, val], i) => {
    const x = 24 + (i % 2) * 186;
    const y = 80 + Math.floor(i / 2) * 50;
    const full = 170;
    const ratio = val ? Math.min(1, val / niceCeil(val * 1.2)) : 0;
    const w = val ? Math.max(5, full * ratio) : 0;
    const delay = (0.15 + i * 0.1).toFixed(2);
    s += `<g class="fade" style="animation-delay:${delay}s">` +
      `<text x="${x}" y="${y}" font-size="12" fill="${t.muted}">${label}</text>` +
      `<text x="${x + full}" y="${y}" font-size="14" font-weight="700" text-anchor="end" fill="${t.text}">${fmt(val)}</text>` +
      `<rect x="${x}" y="${y + 9}" width="${full}" height="5" rx="2.5" fill="${t.track}"/></g>`;
    if (w) s += `<rect class="bar" x="${x}" y="${y + 9}" width="${w.toFixed(1)}" height="5" rx="2.5" fill="url(#g)" style="animation-delay:${delay}s"/>`;
  });
  return card(W, H, t, `GitHub stats for ${d.login}`, s);
}

function langsSvg(d, t) {
  const W = 410, H = 220, bx = 24, bw = 362;
  let s = `<text x="24" y="36" font-size="16" font-weight="700" fill="${t.text}">Top languages</text>${liveDot(W, t)}`;
  if (!d.langs.length) {
    s += `<text x="24" y="110" font-size="13" fill="${t.muted}">No language data yet.</text>`;
    return card(W, H, t, 'Top languages', s);
  }
  const list = d.langs.slice(0, 7);
  const rest = d.langs.slice(7).reduce((a, l) => a + l.size, 0);
  if (rest > 0) list.push({ name: 'Other', color: '#6e7681', size: rest });
  const total = list.reduce((a, l) => a + l.size, 0) || 1;

  let x = bx;
  let segs = '';
  for (const l of list) {
    const w = (bw * l.size) / total;
    segs += `<rect x="${x.toFixed(2)}" y="58" width="${w.toFixed(2)}" height="12" fill="${esc(l.color)}"/>`;
    x += w;
  }
  s += `<clipPath id="reveal"><rect x="${bx}" y="58" width="0" height="12" rx="6"><animate attributeName="width" from="0" to="${bw}" dur="1.2s" begin="0.2s" fill="freeze" calcMode="spline" keySplines=".2 .8 .2 1" keyTimes="0;1"/></rect></clipPath>`;
  s += `<rect x="${bx}" y="58" width="${bw}" height="12" rx="6" fill="${t.track}"/><g clip-path="url(#reveal)">${segs}</g>`;

  list.forEach((l, i) => {
    const lx = 24 + (i % 2) * 186;
    const ly = 102 + Math.floor(i / 2) * 28;
    const pct = ((l.size / total) * 100).toFixed(1);
    s += `<g class="fade" style="animation-delay:${(0.5 + i * 0.08).toFixed(2)}s">` +
      `<circle cx="${lx + 5}" cy="${ly - 4}" r="5" fill="${esc(l.color)}"/>` +
      `<text x="${lx + 18}" y="${ly}" font-size="12" fill="${t.text}">${esc(l.name)}</text>` +
      `<text x="${lx + 170}" y="${ly}" font-size="12" text-anchor="end" fill="${t.muted}">${pct}%</text></g>`;
  });
  return card(W, H, t, 'Top languages', s);
}

function contribSvg(d, t) {
  const W = 760, H = 270, step = 13, ox = 38, oy = 78;
  let s = `<text x="24" y="36" font-size="16" font-weight="700" fill="${t.text}">Contribution activity</text>${liveDot(W, t)}`;

  if (!d.calendar) {
    for (let w = 0; w < 53; w++)
      for (let r = 0; r < 7; r++)
        s += `<rect x="${ox + w * step}" y="${oy + r * step}" width="10" height="10" rx="2.5" fill="${t.heat[0]}"/>`;
    s += `<text x="${W / 2}" y="${oy + 52}" font-size="13" text-anchor="middle" fill="${t.muted}">Add a METRICS_TOKEN secret to show the contribution calendar</text>`;
    return card(W, H, t, 'Contribution activity', s);
  }

  const max = Math.max(1, ...d.calendar.flat().map((x) => x.count));
  const level = (c) => (c === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((4 * c) / max))));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  ['Mon', 'Wed', 'Fri'].forEach((n, i) => {
    s += `<text x="24" y="${oy + (1 + i * 2) * step + 9}" font-size="9" fill="${t.muted}" text-anchor="end">${n}</text>`;
  });

  let lastMonth = -1;
  let lastX = -100;
  d.calendar.forEach((week, wi) => {
    const m = new Date(week[0].date + 'T00:00:00Z').getUTCMonth();
    const x = ox + wi * step;
    if (m !== lastMonth && x - lastX > 30) {
      s += `<text x="${x}" y="${oy - 8}" font-size="10" fill="${t.muted}">${MONTHS[m]}</text>`;
      lastX = x;
    }
    lastMonth = m;
    for (const day of week) {
      s += `<rect class="pop" x="${x}" y="${oy + day.weekday * step}" width="10" height="10" rx="2.5" fill="${t.heat[level(day.count)]}" style="animation-delay:${(0.15 + wi * 0.014).toFixed(3)}s"/>`;
    }
  });

  const lastWeek = d.calendar.length - 1;
  const lastDay = d.calendar[lastWeek][d.calendar[lastWeek].length - 1];
  s += `<rect x="${ox + lastWeek * step - 1.5}" y="${oy + lastDay.weekday * step - 1.5}" width="13" height="13" rx="3.5" fill="none" stroke="${t.accent}" stroke-width="1.5"><animate attributeName="opacity" values="1;.15;1" dur="1.8s" begin="1s" repeatCount="indefinite"/></rect>`;

  const st = streaks(d.calendar);
  const stats = [
    [fmt(d.totalContributions), 'contributions in the last year'],
    [`${st.current}`, 'current streak (days)'],
    [`${st.longest}`, 'longest streak (days)'],
  ];
  stats.forEach(([v, label], i) => {
    const x = 38 + i * 230;
    s += `<g class="fade" style="animation-delay:${(1 + i * 0.15).toFixed(2)}s">` +
      `<text x="${x}" y="212" font-size="26" font-weight="800" fill="url(#g)">${v}</text>` +
      `<text x="${x}" y="230" font-size="11" fill="${t.muted}">${label}</text></g>`;
  });

  // legend
  let lg = `<text x="${W - 24 - 5 * 13 - 34}" y="254" font-size="10" fill="${t.muted}" text-anchor="end">Less</text>`;
  t.heat.forEach((c, i) => (lg += `<rect x="${W - 24 - 5 * 13 - 26 + i * 13}" y="245" width="10" height="10" rx="2.5" fill="${c}"/>`));
  lg += `<text x="${W - 24 - 14}" y="254" font-size="10" fill="${t.muted}">More</text>`;
  s += lg;

  return card(W, H, t, 'Contribution activity', s);
}

/* ------------------------------------------------- header / footer / divider */

function wave(W, y, amp, p, H, fill, dur, reverse = false) {
  const total = W + p;
  let d = `M0,${y} Q${p / 4},${y - amp} ${p / 2},${y}`;
  let x = p / 2;
  while (x < total) {
    x += p / 2;
    d += ` T${x},${y}`;
  }
  d += ` L${x},${H} L0,${H} Z`;
  const [from, to] = reverse ? [`-${p} 0`, '0 0'] : ['0 0', `-${p} 0`];
  return `<path d="${d}" fill="${fill}"><animateTransform attributeName="transform" type="translate" from="${from}" to="${to}" dur="${dur}s" repeatCount="indefinite"/></path>`;
}

function typingTimeline(lines, { type = 0.07, hold = 1.8, erase = 0.03, gap = 0.45 } = {}) {
  const frames = [];
  let t = 0;
  lines.forEach((s, i) => {
    for (let k = 1; k <= s.length; k++) {
      frames.push({ t, i, k });
      t += type;
    }
    t += hold - type;
    for (let k = s.length - 1; k >= 0; k--) {
      frames.push({ t, i, k });
      t += erase;
    }
    t += gap;
  });
  return { frames, total: t };
}

function headerSvg() {
  const W = 1200, H = 280, cw = 14.4, fs = 24, ty = 196;
  const lines = cfg.taglines;
  const { frames, total } = typingTimeline(lines);
  const dur = total.toFixed(2) + 's';
  const kt = frames.map((f) => (f.t / total).toFixed(5)).join(';');
  const lineX = lines.map((l) => W / 2 - (l.length * cw) / 2);

  let clips = '';
  let texts = '';
  lines.forEach((l, i) => {
    const vals = frames.map((f) => (f.i === i ? (f.k * cw).toFixed(1) : '0')).join(';');
    clips += `<clipPath id="c${i}"><rect x="${lineX[i].toFixed(1)}" y="${ty - fs}" width="0" height="${fs + 12}"><animate attributeName="width" calcMode="discrete" dur="${dur}" repeatCount="indefinite" keyTimes="${kt}" values="${vals}"/></rect></clipPath>`;
    texts += `<text class="mono" x="${lineX[i].toFixed(1)}" y="${ty}" font-size="${fs}" fill="#7ee787" textLength="${(l.length * cw).toFixed(1)}" lengthAdjust="spacing" clip-path="url(#c${i})">${esc(l)}</text>`;
  });
  const cursorVals = frames.map((f) => (lineX[f.i] + f.k * cw + 3).toFixed(1)).join(';');

  const r = rng(42);
  let stars = '';
  for (let i = 0; i < 26; i++) {
    const x = (r() * W).toFixed(0), y = (r() * 190 + 10).toFixed(0), rad = (0.8 + r() * 1.6).toFixed(1);
    const sp = (2.5 + r() * 4).toFixed(1);
    stars += `<circle cx="${x}" cy="${y}" r="${rad}" fill="#fff" opacity=".1"><animate attributeName="opacity" values=".08;.85;.08" dur="${sp}s" begin="-${(r() * 5).toFixed(1)}s" repeatCount="indefinite"/></circle>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hi, I’m ${esc(cfg.name)}">
<title>Hi, I’m ${esc(cfg.name)}</title>
<style>text{font-family:${FONT}}.mono{font-family:${MONO}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1020"/><stop offset=".55" stop-color="#1a1f4d"/><stop offset="1" stop-color="#3b1f6b"/></linearGradient>
<linearGradient id="name" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#79c0ff"/><stop offset="1" stop-color="#d2a8ff"/></linearGradient>
<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="60"/></filter>
<clipPath id="round"><rect width="${W}" height="${H}" rx="18"/></clipPath>
${clips}
</defs>
<g clip-path="url(#round)">
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle cx="200" cy="120" r="150" fill="#58a6ff" opacity=".28" filter="url(#blur)"><animate attributeName="cx" values="200;1000;200" dur="16s" repeatCount="indefinite"/></circle>
<circle cx="1000" cy="80" r="130" fill="#bc8cff" opacity=".22" filter="url(#blur)"><animate attributeName="cx" values="1000;300;1000" dur="20s" repeatCount="indefinite"/></circle>
${stars}
<text x="${W / 2}" y="70" font-size="14" letter-spacing="5" text-anchor="middle" fill="#9fb3ff" opacity=".9">${esc(cfg.eyebrow)}</text>
<text x="${W / 2}" y="138" font-size="64" font-weight="800" text-anchor="middle" fill="url(#name)">Hi, I’m ${esc(cfg.name)}<animate attributeName="opacity" from="0" to="1" dur="1s" fill="freeze"/></text>
${texts}
<rect y="${ty - fs + 1}" width="2.5" height="${fs + 2}" rx="1" fill="#7ee787"><animate attributeName="x" calcMode="discrete" dur="${dur}" repeatCount="indefinite" keyTimes="${kt}" values="${cursorVals}"/><animate attributeName="opacity" values="1;1;0;0" keyTimes="0;.5;.5;1" dur="1s" repeatCount="indefinite"/></rect>
${wave(W, 238, 10, 600, H, 'rgba(255,255,255,.06)', 14)}
${wave(W, 250, 9, 400, H, 'rgba(255,255,255,.09)', 10, true)}
${wave(W, 262, 8, 800, H, 'rgba(255,255,255,.14)', 18)}
</g>
</svg>`;
}

function footerSvg() {
  const W = 1200, H = 110;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Thanks for visiting">
<title>Thanks for visiting</title>
<style>text{font-family:${FONT}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b1f6b"/><stop offset="1" stop-color="#0b1020"/></linearGradient><clipPath id="round"><rect width="${W}" height="${H}" rx="18"/></clipPath></defs>
<g clip-path="url(#round)"><rect width="${W}" height="${H}" fill="url(#bg)"/>
<g transform="rotate(180 ${W / 2} ${H / 2})">${wave(W, 30, 9, 600, H, 'rgba(255,255,255,.07)', 15)}${wave(W, 42, 8, 400, H, 'rgba(255,255,255,.1)', 11, true)}</g>
<text x="${W / 2}" y="68" font-size="18" text-anchor="middle" fill="#c9d1d9"><animate attributeName="opacity" values=".6;1;.6" dur="4s" repeatCount="indefinite"/>${esc(cfg.footer)}</text></g>
</svg>`;
}

const dividerSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="4" viewBox="0 0 800 4" role="presentation"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0" spreadMethod="repeat"><stop offset="0" stop-color="#58a6ff" stop-opacity="0"/><stop offset=".5" stop-color="#bc8cff"/><stop offset="1" stop-color="#58a6ff" stop-opacity="0"/><animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="1 0" dur="3s" repeatCount="indefinite"/></linearGradient></defs><rect width="800" height="4" rx="2" fill="url(#g)"/></svg>`;

/* ------------------------------------------------------------------- README */

function replaceBlock(src, tag, body) {
  const re = new RegExp(`(<!--${tag}:START-->)[\\s\\S]*?(<!--${tag}:END-->)`);
  if (!re.test(src)) {
    console.warn(`  ! marker ${tag} not found in README.md`);
    return src;
  }
  return src.replace(re, (_, a, b) => `${a}\n${body}\n${b}`);
}

function recentTable(d) {
  const skip = new Set(cfg.excludeRepos.map((n) => n.toLowerCase()));
  const list = d.repos.filter((r) => !r.archived && !skip.has(r.name.toLowerCase())).slice(0, cfg.recentRepoCount);
  if (!list.length) return '_Nothing to show yet — new projects will appear here automatically._';
  const clean = (s) => (s || '—').replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\r?\n/g, ' ');
  return [
    '| Repository | About | Language | ★ | Last push |',
    '| --- | --- | --- | ---: | --- |',
    ...list.map((r) => `| [**${r.name}**](${r.url}) | ${clean(r.description)} | ${r.lang || '—'} | ${r.stars} | ${r.pushedAt.slice(0, 10)} |`),
  ].join('\n');
}

function updateReadme(d) {
  if (!fs.existsSync(README)) return console.warn('  ! README.md not found, skipped');
  let src = fs.readFileSync(README, 'utf8');
  src = replaceBlock(src, 'RECENT', recentTable(d));
  src = replaceBlock(src, 'UPDATED', `<sub>Auto-updated ${new Date().toISOString().slice(0, 10)} (UTC) by GitHub Actions</sub>`);
  fs.writeFileSync(README, src);
  console.log('  updated README.md');
}

/* --------------------------------------------------------------------- main */

(async () => {
  console.log(`Generating profile for @${USER}${MOCK ? ' (mock data)' : ''}`);
  fs.mkdirSync(ASSETS, { recursive: true });

  const d = await loadData();

  write('header.svg', headerSvg());
  write('footer.svg', footerSvg());
  write('divider.svg', dividerSvg());
  for (const [name, t] of Object.entries(THEMES)) {
    write(`stats-${name}.svg`, statsSvg(d, t));
    write(`languages-${name}.svg`, langsSvg(d, t));
    write(`contributions-${name}.svg`, contribSvg(d, t));
  }
  updateReadme(d);
  console.log('Done.');
})().catch((e) => {
  console.error('Generation failed:', e);
  process.exit(1);
});
