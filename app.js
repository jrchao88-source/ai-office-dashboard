(() => {
'use strict';
const BUILD = 'idle-still-20261205';

// ---------- 參數 ----------
const params = new URLSearchParams(location.search);
let statusFile = params.get('status') || 'status.json';
// 只允許同資料夾的簡單檔名，避免連到外部
if (!/^[\w.\-㐀-鿿]+\.json$/.test(statusFile) || statusFile.includes('..')) statusFile = 'status.json';
let freeze = params.has('freeze') ? parseFloat(params.get('freeze')) : null;
if (freeze !== null && !isFinite(freeze)) freeze = null;
if (freeze !== null) document.body.classList.add('frozen');

const POLL_MS = 5000;
// 交接動畫週期（秒）：走過去 → 說話 → 走回 → 休息
const GO = 2.5, TALK = 4, BACK = 2.5, REST = 2, CYCLE = GO + TALK + BACK + REST;
const STAGGER = 0.3;

const $ = (id) => document.getElementById(id);
const ROLE = { '總經理': 'ceo', '部門主管': 'boss', '員工': 'adv', '顧問': 'adv', '特別助理': 'asst' };
const COLORS = {
  ceo:   ['#d9615a', '#a8322c', '#ffd25a'],
  boss:  ['#f0c14b', '#c79a1f', '#fff'],
  adv:   ['#6aa7de', '#3f7db5', '#fff'],
  asst:  ['#a98be0', '#7a58b8', '#fff'],
  other: ['#a9b4bf', '#7b8794', '#fff'],
};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// ---------- 機器人 SVG（純 CSS/SVG，無外部圖片） ----------
function robotSVG(role) {
  const [c1, c2, ac] = COLORS[role] || COLORS.other;
  return `<svg class="rb" viewBox="0 0 44 56" aria-hidden="true">
  <g class="leg l"><rect x="14" y="46" width="6" height="9" rx="2" fill="${c2}"/></g>
  <g class="leg r"><rect x="24" y="46" width="6" height="9" rx="2" fill="${c2}"/></g>
  <g class="arm l"><rect x="4" y="31" width="6" height="14" rx="3" fill="${c1}"/></g>
  <g class="arm r"><rect x="34" y="31" width="6" height="14" rx="3" fill="${c1}"/></g>
  <g class="body"><rect x="10" y="30" width="24" height="17" rx="5" fill="${c2}"/>
    <circle cx="22" cy="38" r="3" fill="${ac}"/></g>
  <g class="head"><line x1="22" y1="2" x2="22" y2="8" stroke="${c2}" stroke-width="2"/>
    <circle cx="22" cy="3" r="2.5" fill="${ac}"/>
    <rect x="7" y="8" width="30" height="21" rx="7" fill="${c1}"/>
    <rect x="11" y="12" width="22" height="13" rx="4" fill="#1b2a3a"/>
    <circle cx="17" cy="18.5" r="2.6" fill="#7df3ff"/><circle cx="27" cy="18.5" r="2.6" fill="#7df3ff"/></g>
</svg>`;
}

// ---------- 狀態 ----------
const cards = new Map();      // name -> {el, seat, noteEl, member, role}
let handoffs = [];            // {from, to, say, idx, slot}
let workingMap = new Map();   // name -> note
let t0 = performance.now();

function buildCard(m) {
  const role = ROLE[m.title] || 'other';
  const c = el('div', `card ${role} idle`);
  c.append(el('div', 'chair'));
  const ghost = el('div', 'ghost'); ghost.innerHTML = robotSVG(role); c.append(ghost);
  const seat = el('div', 'seat'); seat.innerHTML = robotSVG(role);
  const bubble = el('div', 'bubble'); seat.append(bubble); c.append(seat);
  const desk = el('div', 'desk');
  const mon = el('div', 'monitor'); mon.append(el('div', 'screen'));
  desk.append(mon, el('div', 'kb'), el('div', 'mug')); c.append(desk);
  c.append(el('div', 'state-dot'));
  c.append(el('div', 'nm', m.name));
  c.append(el('div', 'ttl', m.title));
  const note = el('div', 'note'); c.append(note);
  c.title = `${m.name}（${m.title}）`;
  cards.set(m.name, { el: c, seat, bubble, note, member: m, role });
  return c;
}

function buildOffice(roster) {
  const office = $('office');
  office.textContent = '';
  cards.clear();
  for (const z of roster.zones || []) {
    const zone = el('section', `zone z-${z.zone}`);
    zone.append(el('h2', '', z.zoneName));
    const members = Array.isArray(z.members) ? z.members : [];
    if (members.some((m) => m.team)) {
      const wrap = el('div', 'd02-wrap');
      const plain = el('div', 'desks');
      const groups = new Map();
      for (const m of members) {
        if (!m.team) { plain.append(buildCard(m)); continue; }
        if (!groups.has(m.team)) groups.set(m.team, []);
        groups.get(m.team).push(m);
      }
      if (plain.children.length) wrap.append(plain);
      for (const [team, ms] of groups) {
        const g = el('div', 'team');
        g.append(el('div', 'tl', team));
        const d = el('div', 'desks');
        ms.forEach((m) => d.append(buildCard(m)));
        g.append(d); wrap.append(g);
      }
      zone.append(wrap);
    } else {
      const d = el('div', 'desks');
      members.forEach((m) => d.append(buildCard(m)));
      zone.append(d);
    }
    office.append(zone);
  }
}

function applyStatus(data) {
  workingMap = new Map();
  handoffs = [];
  const list = data && Array.isArray(data.statuses) ? data.statuses : [];
  const slotCount = new Map();
  for (const s of list) {
    if (!s || typeof s.name !== 'string' || !cards.has(s.name)) continue;   // 找不到名稱 → 忽略
    if (s.state === 'working') {
      workingMap.set(s.name, typeof s.note === 'string' ? s.note : '');
    } else if (s.state === 'handoff') {
      if (typeof s.to !== 'string' || !cards.has(s.to) || s.to === s.name) continue;
      if (handoffs.some((h) => h.from === s.name)) continue;
      const slot = slotCount.get(s.to) || 0;
      slotCount.set(s.to, slot + 1);
      handoffs.push({ from: s.name, to: s.to, say: typeof s.say === 'string' ? s.say.slice(0, 60) : '', idx: handoffs.length, slot });
    }
  }
  const demo = data && data.demo === true;
  $('demoBadge').hidden = !demo;
  $('updatedAt').textContent = '資料時間：' + fmtTime(data && data.updatedAt);
  $('fetchedAt').textContent = '最後讀取：' + new Date().toLocaleTimeString('zh-TW', { hour12: false });
  $('statusFile').textContent = '狀態檔：' + statusFile;
  const idle = cards.size - new Set([...workingMap.keys(), ...handoffs.map((h) => h.from)]).size;
  $('counts').textContent = `工作中 ${workingMap.size}・交接中 ${handoffs.length}・待命 ${idle}`;
  for (const [name, c] of cards) {
    const h = handoffs.find((x) => x.from === name);
    const w = workingMap.has(name);
    c.el.classList.toggle('working', w && !h);
    c.el.classList.toggle('idle', !w && !h);
    c.el.classList.toggle('handoff', !!h);
    c.note.textContent = h ? '→ 交接給 ' + h.to : (w ? workingMap.get(name) : '');
  }
}

function fmtTime(s) {
  if (!s) return '—';
  const d = new Date(s);
  return isNaN(d) ? String(s).slice(0, 40) : d.toLocaleString('zh-TW', { hour12: false });
}

// ---------- 動畫 ----------
const ease = (x) => x * x * (3 - 2 * x);

function frame() {
  const t = freeze !== null ? freeze : (performance.now() - t0) / 1000;
  const byFrom = new Map(handoffs.map((h) => [h.from, h]));
  const visited = new Set();
  for (const [name, c] of cards) {
    const h = byFrom.get(name);
    let away = false, walking = false, talking = false, tx = 0, ty = 0;
    if (h) {
      const p = (((t + h.idx * STAGGER) % CYCLE) + CYCLE) % CYCLE;
      const T = cards.get(h.to);
      const a = c.el.getBoundingClientRect(), b = T.el.getBoundingClientRect();
      // 站位：預設靠近來源那一側；目標靠近螢幕左／右緣時，改站內側，避免人與泡泡被切到
      const vw = document.documentElement.clientWidth;
      let side = a.left < b.left ? -1 : 1;
      if (b.left < 200) side = 1;
      else if (b.right > vw - 200) side = -1;
      const dx = b.left - a.left + side * (80 + 52 * h.slot);
      const dy = b.top - a.top + (h.slot % 2) * 10;
      let k = 0;
      if (p < GO) { k = ease(p / GO); walking = true; }
      else if (p < GO + TALK) { k = 1; talking = true; visited.add(h.to); }
      else if (p < GO + TALK + BACK) { k = 1 - ease((p - GO - TALK) / BACK); walking = true; }
      away = k > 0.001;
      // 走路時沿著輕微弧線，路徑較自然
      const arc = Math.sin(Math.PI * k) * -10;
      tx = dx * k; ty = dy * k + arc;
      if (talking) c.bubble.textContent = h.say || `交接給「${h.to}」`;
    }
    c.seat.style.transform = away ? `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)` : '';
    c.el.classList.toggle('away', away);
    c.el.classList.toggle('walking', walking);
    c.el.classList.toggle('talking', talking);
  }
  for (const [name, c] of cards) c.el.classList.toggle('handoff-target', visited.has(name));
  clampBubbles();
  requestAnimationFrame(frame);
}

function clampBubbles() {
  const pad = 10;
  const vw = document.documentElement.clientWidth;
  const header = $('top');
  const minTop = Math.max(pad, (header ? header.getBoundingClientRect().bottom : 0) + 6);
  const titles = [...document.querySelectorAll('#office .zone h2, #office .team > .tl')];
  for (const c of cards.values()) {
    c.bubble.style.setProperty('--bx', '0px');
    c.bubble.style.setProperty('--by', '0px');
  }
  for (const c of cards.values()) {
    const b = c.bubble;
    if (!c.el.classList.contains('talking') || !b.textContent) continue;
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    let dx = 0, dy = 0;
    // 只處理螢幕左右緣，避免泡泡被一路推到別的部門
    if (r.left < pad) dx += pad - r.left;
    if (r.right + dx > vw - pad) dx += (vw - pad) - (r.right + dx);
    const box = () => ({ left: r.left + dx, right: r.right + dx, top: r.top + dy, bottom: r.bottom + dy });
    if (box().top < minTop) dy += minTop - box().top;
    for (const tEl of titles) {
      const t = tEl.getBoundingClientRect();
      const k = box();
      if (k.left < t.right && k.right > t.left && k.top < t.bottom && k.bottom > t.top) {
        dy += t.bottom + 4 - k.top;
      }
    }
    b.style.setProperty('--bx', dx.toFixed(1) + 'px');
    b.style.setProperty('--by', dy.toFixed(1) + 'px');
  }
  // 互相重疊的泡泡往下錯開，避免三個人同時找同一人時疊在一起
  const talking = [...cards.values()].filter((c) => c.el.classList.contains('talking'));
  talking.sort((a, b) => a.bubble.getBoundingClientRect().left - b.bubble.getBoundingClientRect().left);
  for (let i = 1; i < talking.length; i++) {
    for (let j = 0; j < i; j++) {
      const cur = talking[i].bubble.getBoundingClientRect();
      const prev = talking[j].bubble.getBoundingClientRect();
      if (cur.left < prev.right && cur.right > prev.left && cur.top < prev.bottom && cur.bottom > prev.top) {
        const by = parseFloat(talking[i].bubble.style.getPropertyValue('--by') || '0') + (prev.bottom + 4 - cur.top);
        talking[i].bubble.style.setProperty('--by', by.toFixed(1) + 'px');
      }
    }
  }
}

// ---------- 讀取 ----------
function showMsg(text) {
  const m = $('msg');
  m.hidden = !text;
  m.textContent = text || '';
}

async function loadStatus() {
  try {
    const r = await fetch(`${encodeURI(statusFile)}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    applyStatus(await r.json());
    showMsg('');
  } catch (e) {
    showMsg(`無法讀取狀態檔「${statusFile}」（${e.message}）。請用 python3 -m http.server 8000 預覽；目前保留上一次的狀態。`);
  }
}

// 名單（roster.json）每 30 秒重讀一次；內容有變（新增、刪除、換部門）才重畫辦公室
const ROSTER_POLL_MS = 30000;
let rosterText = null;

async function reloadRoster() {
  try {
    const r = await fetch(`roster.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const text = await r.text();
    if (text === rosterText) return;
    const roster = JSON.parse(text);   // 壞掉的檔案會丟錯，保留目前畫面
    rosterText = text;
    handoffs = [];
    workingMap = new Map();
    buildOffice(roster);
    await loadStatus();
  } catch (e) { /* 讀不到就先保留目前的辦公室 */ }
}

async function init() {
  try {
    const r = await fetch(`roster.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    rosterText = await r.text();
    buildOffice(JSON.parse(rosterText));
  } catch (e) {
    showMsg(`無法讀取 roster.json（${e.message}）。請用 python3 -m http.server 8000 預覽。`);
    return;
  }
  await loadStatus();
  t0 = performance.now();
  requestAnimationFrame(frame);
  if (freeze === null) {
    setInterval(loadStatus, POLL_MS);
    setInterval(reloadRoster, ROSTER_POLL_MS);
  }
}
init();
})();
