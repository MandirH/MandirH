// Genera assets/actividad.svg: un año de actividad en 3D, con GitHub y Forgejo.
// Uso local:  node scripts/actividad.mjs USUARIO
// En Actions: usa GITHUB_REPOSITORY_OWNER y GITHUB_TOKEN.
// scripts/forgejo-2026.json y scripts/github-2026.json guardan los niveles leídos de los calendarios.
// Si GitHub ya publica las contribuciones privadas, se usan los datos en vivo en lugar del archivo.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const user = process.argv[2] || process.env.GITHUB_REPOSITORY_OWNER;
const token = process.env.GITHUB_TOKEN;
if (!user) throw new Error('Falta el usuario');
const DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);

/* ---- Forgejo ---- */
const fj = JSON.parse(readFileSync(here('./forgejo-2026.json'), 'utf8')), Y = fj.anio;
const niveles = o => Object.fromEntries(o.semanas.flatMap((w, i) => [...w].map((n, j) => [iso(Date.parse(o.primerDomingo) + (i * 7 + j) * DAY), +n])));
const forgejo = niveles(fj);

/* ---- GitHub ---- */
const get = async (url, opt = {}) => {
  const r = await fetch(url, { ...opt, headers: { 'User-Agent': 'perfil-readme', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  if (!r.ok) throw new Error(`${r.status} en ${url}`);
  return r;
};
async function githubDays() {
  if (token) {
    const query = 'query($u:String!,$a:DateTime!,$b:DateTime!){user(login:$u){contributionsCollection(from:$a,to:$b){contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel}}}}}}';
    const j = await (await get('https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query, variables: { u: user, a: `${Y}-01-01T00:00:00Z`, b: `${Y}-12-31T23:59:59Z` } }) })).json();
    if (j.errors) throw new Error(JSON.stringify(j.errors));
    return j.data.user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays.map(d => [d.date, d.contributionCount, ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'].indexOf(d.contributionLevel)]));
  }
  const h = await (await get(`https://github.com/users/${user}/contributions?from=${Y}-01-01&to=${Y}-12-31`)).text();
  const date = Object.fromEntries([...h.matchAll(/data-date="([\d-]+)" id="([\w-]+)"/g)].map(m => [m[2], m[1]]));
  const level = Object.fromEntries([...h.matchAll(/id="(contribution-day[\w-]+)" data-level="(\d)"/g)].map(m => [m[1], +m[2]]));
  const out = [...h.matchAll(/<tool-tip[^>]* for="([\w-]+)"[^>]*>(\d+|No) contributions?/g)].map(m => [date[m[1]], m[2] === 'No' ? 0 : +m[2], level[m[1]]]);
  if (out.length < 300) throw new Error('Calendario de GitHub ilegible');
  return out;
}
const live = (await githubDays()).filter(([d]) => d.startsWith(`${Y}-`)), sum = a => a.reduce((s, x) => s + x[1], 0);
const gh = JSON.parse(readFileSync(here('./github-2026.json'), 'utf8')), saved = niveles(gh);
const full = live.filter(x => x[2]).length >= Object.values(saved).filter(Boolean).length * .9; // lo privado ya es visible
const later = live.filter(([d]) => d > gh.hasta);
const github = full ? Object.fromEntries(live.map(([d, , l]) => [d, l])) : { ...saved, ...Object.fromEntries(later.map(([d, , l]) => [d, l])) };
const ghText = full ? `${sum(live)} contribuciones en ${Y}` : `${gh.totalUltimoAnio + sum(later)} contribuciones en el último año`;

/* ---- resumen ---- */
const start = Date.UTC(Y, 0, 1), first = start - new Date(start).getUTCDay() * DAY, end = Date.UTC(Y, 11, 31);
const active = [], byWeekday = Array(7).fill(0), byMonth = Array(12).fill(0), bySource = [0, 0, 0];
for (let t = start; t <= end; t += DAY) {
  const d = iso(t);
  if (forgejo[d] || github[d]) { active.push(d); byWeekday[new Date(t).getUTCDay()]++; byMonth[new Date(t).getUTCMonth()]++; bySource[forgejo[d] && github[d] ? 1 : github[d] ? 0 : 2]++; }
}

/* ---- tablero ---- */
const U = 20, OX = 180, OY = 150, f = v => +v.toFixed(1);
const at = (i, j, z = 0) => [f(OX + (i - j) * U), f(OY + (i + j) * U / 2 - z)];
const poly = p => `M${p.map(q => q.join(' ')).join('L')}Z`;
const mix = (h, k) => '#' + [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('');
const box = (i, j, z, h, c) => {
  const a = i + .9, b = j + .9, t = z + h;
  return `<path d="${poly([at(i, b, t), at(a, b, t), at(a, b, z), at(i, b, z)])}" fill="${mix(c, -.28)}"/><path d="${poly([at(a, j, t), at(a, b, t), at(a, b, z), at(a, j, z)])}" fill="${mix(c, -.5)}"/><path d="${poly([at(i, j, t), at(a, j, t), at(a, b, t), at(i, b, t)])}" fill="${c}"/>`;
};
const LV = ['', '#b5411a', '#ea580c', '#fb923c', '#fdba74', '#fed7aa'], LH = [0, 18, 36, 56, 78, 100], GC = ['', '#3f7fe0', '#5b9bff', '#8dbbff', '#c9dfff'], GL = [0, 16, 36, 60, 88], MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];
let board = '';
for (let i = 0; i < 53; i++) {
  let base = '', glow = '', tower = '';
  for (let j = 0; j < 7; j++) {
    const t = first + (i * 7 + j) * DAY, d = iso(t);
    if (t < start || t > end) continue;
    base += box(i, j, 0, 6, '#17565e');
    glow += poly([at(i, j, 6), at(i + .9, j, 6), at(i + .9, j + .9, 6), at(i, j + .9, 6)]);
    const l = forgejo[d] || 0, n = github[d] || 0;
    if (l || n) {
      const h = LH[l], g = GL[n];
      tower += `<g class="t" style="animation-delay:${f(i * .03 + j * .04)}s"><title>${d}${l ? `, Forgejo nivel ${l}` : ''}${n ? `, GitHub nivel ${n}` : ''}</title>${l ? box(i, j, 6, h, LV[l]) : ''}${n ? box(i, j, 6 + h, g, GC[n]) : ''}</g>`;
    }
  }
  board += `${base}<path class="g" style="animation-delay:${f(i * .09)}s" d="${glow}" fill="#6fe0df" opacity="0"/>${tower}`;
}
const months = MESES.map((m, k) => { const [x, y] = at((Date.UTC(Y, k, 15) - first) / DAY / 7, 7); return `<text x="${x - 8}" y="${y + 22}" text-anchor="end" font-size="15" fill="#b5cccc">${m}</text>`; }).join('');

/* ---- radar: dias activos por dia de la semana (de lunes a domingo) ---- */
const RX = 1010, RY = 246, RR = 112, order = [1, 2, 3, 4, 5, 6, 0], names = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const top = Math.max(5, Math.ceil(Math.max(...byWeekday) / 10) * 10);
const pol = (k, v) => { const a = k / 7 * 2 * Math.PI - Math.PI / 2; return [f(RX + Math.cos(a) * v), f(RY + Math.sin(a) * v)]; };
let radar = '';
for (let v = 10; v <= top; v += 10) radar += `<path d="${poly(order.map((_, k) => pol(k, RR * v / top)))}" fill="none" stroke="#7fa3a5" stroke-dasharray="4 4" opacity=".6"/>`;
radar += order.map((_, k) => `<path d="M${RX} ${RY}L${pol(k, RR).join(' ')}" stroke="#7fa3a5" stroke-dasharray="4 4" opacity=".6"/>`).join('');
radar += `<path class="r" d="${poly(order.map((w, k) => pol(k, RR * byWeekday[w] / top)))}" fill="#fb923c" fill-opacity=".4" stroke="#fdba74" stroke-width="3" stroke-linejoin="round"/>`;
radar += order.map((w, k) => { const [x, y] = pol(k, RR + 26); return `<text x="${x}" y="${y + 6}" text-anchor="middle" font-size="17" fill="#f4f8f7">${names[w]} <tspan fill="#fdba74" font-weight="700">${byWeekday[w]}</tspan></text>`; }).join('');

/* ---- dona: dias activos por plataforma ---- */
const DX = 142, DY = 640, C = 2 * Math.PI * 66;
const parts = [['Solo GitHub', bySource[0], GC[2]], ['Ambas', bySource[1], '#f4f8f7'], ['Solo Forgejo', bySource[2], LV[2]]].filter(p => p[1]);
let acc = 0, donut = '';
parts.forEach(([m, n, c], k) => {
  const len = n / active.length * C, y = DY + 7 + (k - (parts.length - 1) / 2) * 36;
  donut += `<circle cx="${DX}" cy="${DY}" r="66" fill="none" stroke="${c}" stroke-width="42" stroke-dasharray="${f(Math.max(0, len - 3))} ${f(C)}" stroke-dashoffset="${f(-acc)}" transform="rotate(-90 ${DX} ${DY})"/><rect x="262" y="${f(y - 15)}" width="18" height="18" rx="2" fill="${c}"/><text x="292" y="${f(y)}" font-size="19" fill="#f4f8f7">${m}</text><text x="450" y="${f(y)}" font-size="19" font-weight="700" text-anchor="end" fill="#f4f8f7">${n}</text>`;
  acc += len;
});

let s = 7, stars = '';
const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
for (let i = 0; i < 80; i++) stars += `<circle cx="${f(rnd() * 1280)}" cy="${f(rnd() * 850)}" r="${f(.5 + rnd())}" fill="#dff" opacity="${f(.2 + rnd() * .5)}"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 850" width="1280" height="850" role="img" aria-labelledby="t"><title id="t">Actividad de ${Y} en 3D: ${active.length} días activos entre Forgejo y GitHub</title><style>text{font-family:"IBM Plex Sans","Segoe UI",Helvetica,Arial,sans-serif}.g{animation:g 7s ease-in-out infinite}.t{animation:t .7s ease-out backwards}.r{transform-origin:${RX}px ${RY}px;animation:r 1.2s ease-out backwards}@keyframes g{0%,22%,100%{opacity:0}10%{opacity:.5}}@keyframes t{from{opacity:0;transform:translateY(-26px)}}@keyframes r{from{transform:scale(0)}}@media(prefers-reduced-motion:reduce){.g,.t,.r{animation:none}}</style><defs><linearGradient id="n" x2="0" y2="1"><stop stop-color="#041214"/><stop offset="1" stop-color="#0a2f34"/></linearGradient></defs><rect width="1280" height="850" rx="10" fill="url(#n)"/>${stars}${board}${months}<text x="1010" y="58" text-anchor="middle" font-size="24" font-weight="700" fill="#f4f8f7">Días activos por día de la semana</text>${radar}<text x="48" y="528" font-size="24" font-weight="700" fill="#f4f8f7">Días activos por plataforma</text>${donut}<text x="48" y="808" font-size="40" font-weight="700" fill="#fdba74">${active.length}</text><text x="${48 + String(active.length).length * 23 + 12}" y="808" font-size="22" fill="#f4f8f7">días activos en ${Y}</text><rect x="370" y="793" width="16" height="16" rx="2" fill="#ea580c"/><text x="396" y="808" font-size="18" fill="#f4f8f7">Forgejo</text><rect x="490" y="793" width="16" height="16" rx="2" fill="${GC[2]}"/><text x="516" y="808" font-size="18" fill="#f4f8f7">GitHub, ${ghText}</text></svg>`;
writeFileSync(here('../assets/actividad.svg'), svg);
console.log({ user, anio: Y, activos: active.length, byWeekday: byWeekday.join(), byMonth: byMonth.join(), bySource, ghText });
