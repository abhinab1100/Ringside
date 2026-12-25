{
'use strict';
// ---------- helpers
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const key = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const wd = d => (d.getDay() + 6) % 7;
const diff = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const mmss = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const kg = n => String(Math.round(n * 100) / 100);
const nice = k => day(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
const TICK = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9.5l4 4 8-9" fill="none" stroke="#03141F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- state, saved to localStorage on every change
const KEY = 'ringside.v1';
const fresh = () => ({ v: 1, hist: [], body: [], habits: {}, check: {}, active: null, timer: null, stations: [...STN_DEFAULT],
  set: { sound: true, loud: false, haptic: true, startW: 79, goal: 74.5, startD: key(), round: 120, rrest: 60, rounds: 6, pulse: 240, pulseFig: 'rope', prep: 10 } });
let S = fresh(), saveOk = true;
const adopt = o => { const f = fresh(); return { ...f, ...o, set: { ...f.set, ...(o.set || {}) } }; };
try { const r = localStorage.getItem(KEY); if (r) S = adopt(JSON.parse(r)); } catch (e) { saveOk = false; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); saveOk = true; } catch (e) { saveOk = false; } };
save();
let tab = 'today', sel = key(), lift = null, copied = '';

// ---------- sound, haptics, wake lock
let ac = null;
function audio() {
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (navigator.audioSession) navigator.audioSession.type = S.set.loud ? 'playback' : 'ambient';
    if (ac.state !== 'running') ac.resume();
  } catch (e) { ac = null; }
}
addEventListener('pointerdown', audio, { capture: true });
function tone(f, at, len, vol, type = 'sine') {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .05);
}
const strike = at => [[523, .5, 1.6], [1046, .3, 1.2], [1398, .28, .9], [2210, .2, .5], [3120, .1, .25]].forEach(([f, v, l]) => tone(f, at, l, v));
const snd = {
  bell: n => { for (let i = 0; i < n; i++) strike(i * .32); },
  tick: () => tone(880, 0, .09, .35, 'square'),
  clack: () => [0, .13, .26].forEach(t => tone(1500, t, .05, .4, 'square')),
  chime: () => [[784, 0], [988, .16], [1318, .32]].forEach(([f, t]) => tone(f, t, .5, .5, 'triangle'))
};
const play = (n, a) => { if (S.set.sound && ac) try { snd[n](a); } catch (e) {} };
const buzz = (p = 12) => {
  if (!S.set.haptic) return;
  if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} return; }
  $('#hap').click(); // iOS 18+: toggling a native switch gives a light tap
};
let wl = null;
async function wake() {
  const want = (S.active || S.timer) && document.visibilityState === 'visible';
  try { if (want && !wl && navigator.wakeLock) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } else if (!want && wl) { wl.release(); wl = null; } } catch (e) { wl = null; }
}
const flash = c => { const f = $('#flash'); f.className = ''; void f.offsetWidth; f.className = c; };
let toastT; const toast = (m, r) => { const t = $('#toast'); t.textContent = m; t.className = 'a' + (r ? ' r' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 2600); };

// ---------- timer. Plain data with an absolute end time, so it survives backgrounding and reloads.
// timer: { k: kind, seq: [{l, d, c:'work'|'rest', ...}], i, end | left (paused) }
const T = () => S.timer, isT = k => T() && T().k === k;
const cur = () => T() && T().seq[T().i];
const leftS = () => !T() ? 0 : T().left != null ? T().left : (T().end - Date.now()) / 1000;
let beeped = null;
function startT(k, seq, x = {}) { S.timer = { k, seq, i: 0, end: Date.now() + seq[0].d * 1000, ...x }; beeped = null; if (seq[0].c === 'work') play('bell', 1); save(); wake(); render(true); }
function stopT(quiet) { S.timer = null; save(); wake(); if (!quiet) render(); }
function pauseT() { const t = T(); if (t.left != null) { t.end = Date.now() + t.left * 1000; t.left = null; } else t.left = leftS(); save(); render(); }
function jump(i) { const t = T(); if (i >= t.seq.length) return doneT(); t.i = Math.max(0, i); const d = t.seq[t.i].d; if (t.left != null) t.left = d; else t.end = Date.now() + d * 1000; beeped = null; save(); render(); }
function nudge(s) { const t = T(), c = cur(), n = Math.max(1, leftS() + s); if (n > c.d) c.d = Math.ceil(n); if (t.left != null) t.left = n; else t.end = Date.now() + n * 1000; beeped = null; save(); tick(); }
function doneT(late) {
  const t = T(), k = t.k, A = S.active; S.timer = null;
  if (!late) { play(k === 'rounds' || k === 'circuit' || k === 'bag' ? 'bell' : 'chime', 3); flash(k === 'rounds' || k === 'circuit' || k === 'bag' ? 'a' : 'b'); buzz([200, 90, 200, 90, 300]); }
  if (A) {
    if (k === 'trans' && A.ex < exs().length - 1) goEx(A.ex + 1);
    if (['pulse', 'cool', 'contrast', 'circuit', 'bag', 'rounds'].includes(k)) A.done[k] = 1;
  }
  if (k === 'vac' || k === 'walk') (S.check[key()] ||= {})[k === 'vac' ? 'vac' : 'walk'] = 1;
  save(); wake(); render();
}
function tick() {
  const el = $('#elapsed'); if (el && S.active) el.textContent = mmss((Date.now() - S.active.start) / 1000);
  const t = T(); if (!t) return;
  if (t.left == null) {
    let moved = false, late = 0;
    while (S.timer && Date.now() >= t.end) {
      late = (Date.now() - t.end) / 1000;
      if (t.seq[t.i].wait) { t.left = 0; t.ring = 1; moved = true; break; }
      if (t.i + 1 >= t.seq.length) { doneT(late > 5); return; }
      t.i++; t.end += t.seq[t.i].d * 1000; moved = true;
    }
    if (moved) {
      beeped = null; const c = cur();
      if (late < 5) { if (t.ring && t.left === 0) { play('chime'); flash('a'); } else if (t.k === 'vac' || t.k === 'cool') play('chime'); else { play('bell', c.c === 'work' ? 1 : 2); flash(c.c === 'work' ? 'a' : 'b'); } buzz([180, 80, 180]); }
      save(); render(); return;
    }
    const n = Math.ceil(leftS()), c = cur();
    if (n !== beeped) { beeped = n; if (n <= 3 && n >= 1) play('tick'); else if (n === 10 && c.c === 'work' && c.d >= 60) play('clack'); }
  }
  const c = cur(), l = leftS();
  $$('[data-tt]').forEach(e => e.textContent = mmss(l));
  $$('[data-tp]').forEach(e => e.style.strokeDashoffset = 690.8 * (1 - Math.min(1, l / c.d)));
}
setInterval(tick, 200);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { audio(); tick(); wake(); if (sel < key() && !S.active && lastDay !== key()) { sel = lastDay = key(); render(); } } });
let lastDay = key();

// ---------- training maths
const bw = () => S.body.length ? S.body[S.body.length - 1].w || S.set.startW : S.set.startW;
const score = (id, s) => { const e = EX[id], b = s.bw || bw(); return e.kind === 'bw' ? s.r * (1 + s.w / b) : e.kind === 'add' ? (b + s.w) * (1 + s.r / 30) : e.e1 ? s.w * (1 + s.r / 30) : s.w * 1000 + s.r; };
const e1rm = (id, s) => { const e = EX[id], b = s.bw || bw(); return e.kind === 'add' ? (b + s.w) * (1 + s.r / 30) - b : s.w * (1 + s.r / 30); };
const past = id => S.hist.filter(h => h.sets && h.sets[id] && h.sets[id].length);
const best = (id, sets) => sets.reduce((a, s) => !a || score(id, s) > score(id, a) ? s : a, null);
const setTxt = (id, s) => { const e = EX[id], r = `${s.r}${e.unit ? ' ' + e.unit : ''}`; return e.kind === 'bw' && !s.w ? `${r} reps` : e.kind === 'add' && !s.w ? `Bodyweight × ${r}` : `${e.kind === 'add' || e.kind === 'bw' ? '+' : ''}${kg(s.w)} kg × ${r}`; };
const reps = e => (e.lo === e.hi ? e.lo : `${e.lo}–${e.hi}`) + (e.unit ? ' ' + e.unit : ' reps') + (e.per ? ` per ${e.per}` : '');
const restTxt = s => s % 60 === 0 && s > 60 ? s / 60 + ' min' : s === 150 ? '2.5 min' : s + ' s';
const exs = () => SES[S.active.id].ex;
const exId = () => exs()[S.active.ex];
const setsOf = id => (S.active.sets[id] ||= []);
const planned = id => Math.max(EX[id].sets + (S.active.extra[id] || 0), setsOf(id).length);
function defaults(id) {
  const A = S.active, done = setsOf(id), e = EX[id], p = past(id), last = p.length && p[p.length - 1].sets[id];
  if (done.length) { const s = done[done.length - 1]; return { w: s.w, r: s.r }; }
  if (A.ex === 0 && A.ramp.w != null && id === exs()[0]) return { w: A.ramp.w, r: e.lo };
  return last ? { w: best(id, last).w, r: e.lo } : { w: e.w, r: e.lo };
}
function goEx(i) { const A = S.active; A.ex = i; A.edit = null; A.draft = defaults(exId()); }
function begin(id) {
  S.active = { id, date: key(), start: Date.now(), stage: 0, ex: 0, warm: {}, ramp: { w: null, done: {} }, sets: {}, extra: {}, done: {}, checks: {}, edit: null };
  if (SES[id].type === 'gym') { const e = exs()[0], d = defaults(e); S.active.ramp.w = d.w; S.active.draft = { ...d }; }
  tab = 'workout'; save(); wake(); render(true);
}
const doneOn = (id, k) => S.hist.some(h => h.id === id && h.date === k);

// ---------- pieces
const figure = (id, o = {}) => `<div class="fig ${o.cls || ''}">${o.mus === false ? '' : `<div class="mus"><b>${MUS[Rig.A[id].hl[0]]}</b>${Rig.A[id].hl.slice(1).map(m => MUS[m]).join('<br>')}</div>`}
  <button class="pp" data-a="pp" aria-label="Pause or play the demo"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2v12M12 2v12" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
  <div class="${o.flip ? 'flip' : ''}" data-fig="${id}" ${o.sync ? 'data-sync' : ''} data-l="${esc(o.label || '')}"></div>
  <div class="cap"><span></span><span></span></div><div class="tempo">${Rig.A[id].k.map(k => `<i style="flex:${Math.max(k.d, Rig.A[id].dur * .07)}"><b></b></i>`).join('')}</div></div>`;
const thumb = (id, at) => `<div class="th" data-th="${id}" data-at="${at == null ? Rig.A[id].k[0].d * .95 : at}"></div>`;
const seg = (a, opts, v) => `<div class="seg">${opts.map(([x, l]) => `<button data-a="${a}" data-v="${x}" aria-pressed="${String(x) === String(v)}">${l}</button>`).join('')}</div>`;
const chk = (on, a, v, t, s = '', th = '') => `<button class="li ${on ? 'on' : ''}" data-a="${a}" data-v="${v}" role="checkbox" aria-checked="${!!on}"><span class="chk">${TICK}</span>${th}<span class="g"><span class="lbl">${t}</span>${s ? `<br><span class="mut sm">${s}</span>` : ''}</span></button>`;
const stepper = (id, l, v, a) => `<div class="step"><label for="${id}">${l}</label><div><button data-a="${a}" data-v="-1" aria-label="Less">−</button><input id="${id}" type="number" inputmode="decimal" step="any" min="0" value="${v}" data-i="${a}"><button data-a="${a}" data-v="1" aria-label="More">+</button></div></div>`;
function timerUI(o = {}) {
  const t = T(), c = cur(), l = leftS(), w = t.ring && t.left === 0;
  return `<div class="card ${c.c === 'work' ? '' : 'rest'} ${w ? 'late' : ''}" id="tcard">${o.head || ''}<div class="ph">${esc(c.l)}</div>
  <div class="ring"><svg viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="110"/><circle class="p" data-tp cx="120" cy="120" r="110" stroke-dasharray="691.2" style="stroke-dashoffset:${690.8 * (1 - Math.min(1, l / c.d))}"/></svg><div><span class="big ${c.d >= 600 ? 'l' : ''}" data-tt role="timer">${mmss(l)}</span><span class="mut sm">${esc(o.sub || c.s || '')}</span></div></div>
  ${c.nx ? `<p class="mut" style="text-align:center">Next: ${esc(c.nx)}</p>` : ''}
  ${w ? `<button class="go red" data-a="tnext">Start ${esc((t.seq[t.i + 1] || { l: 'finish' }).l.toLowerCase())}</button>` : `<div class="ctl"><button data-a="tadd" data-v="-15">−15 s</button><button class="mn" data-a="tpause">${t.left != null ? 'Resume' : 'Pause'}</button><button data-a="tadd" data-v="15">+15 s</button><button data-a="tnext">Skip</button></div>`}
  <button class="txt" data-a="tstop">${o.stop || 'Stop timer'}</button></div>`;
}

// ---------- tab 1: today and schedule
function vToday() {
  const d = day(sel), id = WEEK[wd(d)], s = SES[id], mon = plus(d, -wd(d)), today = sel === key(), isDone = doneOn(id, sel);
  const ck = S.check[sel] || {};
  let body = '';
  if (s.type === 'rest') body = `<div class="card">${restCard(id, ck)}</div>`;
  else if (s.ex) body = `<section class="card"><div class="row sp"><h2>${s.ex.length} exercises</h2><span class="mut sm">Tap for the demo</span></div><div>${s.ex.map(x => { const e = EX[x]; return `<button class="li" data-a="info" data-v="${x}">${thumb(e.fig)}<span class="g"><h3>${e.n}</h3><span class="mut sm">${e.sets} × ${reps(e)}, rest ${restTxt(e.rest)}</span></span></button>`; }).join('')}</div></section>`;
  else if (id === 'box1') body = `<section class="card"><h2>10 stations × 2 rounds</h2><p class="mut">30 s work, 30 s rest, then 15 minutes on the heavy bag.</p><div>${S.stations.map(x => `<button class="li" data-a="info" data-v="s:${x}">${thumb(STN[x].fig)}<span class="g"><h3>${STN[x].n}</h3><span class="mut sm">${STN[x].cue}</span></span></button>`).join('')}</div></section>`;
  else body = `<section class="card">${s.list.map(([h, l]) => `<div><h3>${h}</h3><ul class="mut">${l.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</section>`;
  const act = S.active, on = act && act.id === id;
  return `<header class="row sp"><div><p class="mut">${today ? 'Today, ' : ''}${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${s.n}</h1><p class="mut">${s.t}</p></div></header>
  ${figure(s.fig, { cls: 'hero' })}
  ${act && !on ? `<button class="go" data-a="resume">Resume ${SES[act.id].n}</button>` : s.type === 'rest' ? '' : `<button class="go" data-a="${on ? 'resume' : 'begin'}" data-v="${id}">${on ? 'Resume session' : isDone ? 'Train it again' : today ? 'Start session' : 'Start this session now'}</button>`}
  <div class="week" role="group" aria-label="Week">${WEEK.map((w, i) => { const x = plus(mon, i), k = key(x); return `<button class="${SES[w].type} ${doneOn(w, k) || (SES[w].type === 'rest' && S.check[k] && S.check[k].vac) ? 'done' : ''}" data-a="day" data-v="${k}" aria-pressed="${k === sel}" aria-label="${DAYS[i]}, ${SES[w].n}">${DAYS[i].slice(0, 2)}<b>${x.getDate()}</b><i></i></button>`; }).join('')}</div>
  ${body}
  <section class="card"><h2>Weekly split</h2><div>${WEEK.map((w, i) => `<button class="li" data-a="day" data-v="${key(plus(mon, i))}"><span class="num mut" style="width:44px;font-weight:600;font-size:19px">${DAYS[i].slice(0, 3)}</span><span class="g"><h3>${SES[w].n}</h3><span class="mut sm">${SES[w].t}</span></span></button>`).join('')}</div><p class="mut sm">Five training days, two full rest days, never two sessions in one day.</p></section>`;
}
function restCard(id, ck) {
  const lv = (k, l) => `<div><p class="mut sm" style="margin-bottom:6px">${l}</p>${seg('lv:' + k, [1, 2, 3, 4, 5].map(n => [n, n]), ck[k])}</div>`;
  return `<h2>Recovery check-in</h2><div>${id === 'rest1' ? chk(ck.vac, 'ck', 'vac', 'Morning stomach vacuums', '4 rounds, empty stomach') + chk(ck.walk, 'ck', 'walk', '15-minute post-meal walk') : chk(ck.off, 'ck', 'off', 'No training today', 'Full rest means full rest') + chk(ck.vac, 'ck', 'vac', 'Morning stomach vacuums', 'Optional')}</div>
  ${id === 'rest1' && sel === key() ? `<div class="two"><button data-a="tovac">Open vacuum coach</button><button data-a="walk15">Start 15-min walk</button></div>` : ''}
  ${lv('sleep', 'Sleep quality, 1 poor to 5 great')}${lv('energy', 'Energy, 1 flat to 5 fresh')}${lv('joints', 'Joints and tendons, 1 sore to 5 pain-free')}
  ${ck.joints && ck.joints <= 2 ? '<p class="note w">Joints are complaining. Drop the added load on dips and pull-ups next session, and get it looked at if it lasts beyond two weeks.</p>' : ''}`;
}

// ---------- tab 2: workout player
function vWork() {
  const A = S.active;
  if (!A) {
    const r = isT('rounds');
    return `<header><h1>Workout player</h1><p class="mut">Pick a session, or just run a timer.</p></header>
    <section class="card"><div>${WEEK.filter(w => SES[w].type !== 'rest').map(w => `<button class="li" data-a="begin" data-v="${w}">${thumb(SES[w].fig)}<span class="g"><h3>${SES[w].n}</h3><span class="mut sm">${SES[w].t}</span></span><span class="mut num">${DAYS[WEEK.indexOf(w)].slice(0, 3)}</span></button>`).join('')}</div></section>
    ${r ? timerUI() : roundSetup()}`;
  }
  const s = SES[A.id], gym = s.type === 'gym';
  const head = `<header class="row sp"><div><p class="mut num" style="font-size:18px" id="elapsed">${mmss((Date.now() - A.start) / 1000)}</p><h2>${gym ? STAGES[A.stage] : s.n}</h2></div><button data-a="end">Finish</button></header>`;
  if (!gym) return head + (A.id === 'box1' ? vCircuit() : vBox(s));
  return head + `<div class="stg" role="group" aria-label="Stages">${STAGES.map((n, i) => `<button class="${i === A.stage ? 'c' : i < A.stage ? 'd' : ''}" data-a="stage" data-v="${i}" aria-label="Stage ${i + 1}, ${n}"><i></i></button>`).join('')}</div>` + [vPulse, vMob, vRamp, vLift, vCool, vContrast][A.stage]();
}
const next = l => `<button class="go" data-a="stage" data-v="${S.active.stage + 1}">${l}</button>`;
function vPulse() {
  const o = S.set, f = PULSE.find(p => p.id === o.pulseFig);
  return figure(o.pulseFig, { cls: isT('pulse') ? 'sm' : '' }) + seg('pfig', PULSE.map(p => [p.id, p.n]), o.pulseFig) +
    (isT('pulse') ? timerUI({ sub: 'Until a light sweat' }) : `<div class="card">${seg('pdur', [[180, '3 min'], [240, '4 min']], o.pulse)}<button class="go ${S.active.done.pulse ? '' : 'red'}" data-a="pulse">Start ${f.n.toLowerCase()}</button></div>`) + (isT('pulse') ? '' : `<button data-a="stage" data-v="1">On to mobility</button>`);
}
function vMob() {
  const W = S.active.warm, i = Math.max(0, S.active.mob != null ? S.active.mob : WARM.findIndex(w => !W[w.id])), w = WARM[i], all = WARM.every(x => W[x.id]);
  return figure(w.fig) + `<div class="card"><div><h2>${w.n}</h2><p class="num" style="font-size:22px;font-weight:600;color:var(--cyl)">${w.dose}</p><p class="mut">${w.cue}</p></div>${all ? next('On to ramp-up sets') : `<button class="go" data-a="mobdone" data-v="${i}">${W[w.id] ? 'Next drill' : 'Done, next drill'}</button>`}</div>
  <div class="card"><p class="mut sm">Moving stretches only. Save the long holds for the cool-down.</p><div>${WARM.map((x, j) => chk(W[x.id], 'mob', j, x.n, x.dose, thumb(x.fig))).join('')}</div></div>`;
}
function rampSets(w, e) {
  return [[.5, 8], [.75, 4], [.9, 2]].map(([p, r]) => { const st = e.kind === 'bar' ? 2.5 : 1, v = Math.round(w * p / st) * st; return { p, r, w: e.kind === 'bar' ? Math.max(20, v) : v }; });
}
const plates = w => { let s = (w - 20) / 2, o = []; for (const p of [20, 15, 10, 5, 2.5, 1.25]) while (s >= p - .001) { o.push(p); s -= p; } return o.length ? o.join(' + ') + ' per side' : 'Empty bar'; };
function vRamp() {
  const A = S.active, e = EX[exs()[0]], w = A.ramp.w || 0, all = [0, 1, 2].every(i => A.ramp.done[i]);
  return `<div class="card"><div><h2>${e.n}</h2><p class="mut">Enter today’s working weight. Three sets prime the groove without tiring you.</p></div>${stepper('rw', 'Working weight, ' + KIND[e.kind], kg(w), 'rampw')}</div>
  <div class="card"><div>${rampSets(w, e).map((s, i) => chk(A.ramp.done[i], 'ramp', i, `<b class="num" style="font-size:28px">${kg(s.w)} kg × ${s.r}</b>`, `${s.p * 100}%${e.kind === 'bar' ? ', ' + plates(s.w) : ' per dumbbell, or the nearest pair'}`)).join('')}</div>
  <p class="mut sm">Rest about a minute between these.${e.kind === 'bar' ? ' Plates assume a 20 kg bar.' : ''}</p></div>${next(all ? 'Start lifting' : 'Skip to lifting')}`;
}
function vLift() {
  const A = S.active, id = exId(), e = EX[id], done = setsOf(id), n = planned(id), edit = A.edit, full = done.length >= n && edit == null, last = A.ex >= exs().length - 1;
  if (!A.draft) A.draft = defaults(id);
  const p = past(id), ls = p.length ? p[p.length - 1].sets[id] : null, up = ls && ls.length >= e.sets && ls.every(s => s.r >= e.hi), k = edit != null ? edit : done.length;
  const nx = last ? null : EX[exs()[A.ex + 1]];
  const panel = isT('rest') ? timerUI({ sub: `Set ${done.length + 1} of ${n} next`, stop: 'End rest' }) : isT('trans') ? timerUI({ sub: 'Change stations', stop: 'Cancel' }) + `<div class="card"><div class="row">${thumb(nx.fig)}<div class="g"><h3>${nx.n}</h3><p class="mut sm">${nx.sub}. ${nx.cue}</p></div></div></div>`
    : full ? `<div class="card"><h3>All ${n} sets logged</h3>${last ? next('On to the cool-down') : `<button class="go" data-a="trans">Next: ${nx.n}</button>`}<button data-a="xset">Add a set</button></div>`
    : `<div class="card"><div class="row sp"><h3>${edit != null ? 'Edit set' : 'Set'} ${k + 1} of ${n}</h3><span class="mut">${e.sets} × ${reps(e)}</span></div><div class="two">${stepper('dw', KIND[e.kind], kg(A.draft.w), 'dw')}${stepper('dr', (e.unit ? 'metres' : 'reps') + (e.per ? ' per ' + e.per : ''), A.draft.r, 'dr')}</div><button class="go" data-a="log">${edit != null ? 'Save set' : `Complete set ${k + 1}`}</button>${edit != null ? '<button class="txt" data-a="delset">Delete this set</button>' : `<p class="mut sm" style="text-align:center">Starts ${done.length + 1 >= n ? (last ? 'nothing: this is the last set' : 'the 2-minute exercise change') : restTxt(e.rest) + ' rest'}</p>`}</div>`;
  return `<div class="row sp"><button data-a="ex" data-v="${A.ex - 1}" ${A.ex ? '' : 'disabled'} aria-label="Previous exercise">‹</button><div class="g" style="text-align:center"><h2>${e.n}</h2><p class="mut sm">${A.ex + 1} of ${exs().length}. ${e.sub}</p></div><button data-a="ex" data-v="${A.ex + 1}" ${last ? 'disabled' : ''} aria-label="Next exercise">›</button></div>
  ${isT('rest') || isT('trans') ? panel : ''}${figure(isT('trans') ? nx.fig : e.fig, { cls: 'sm' })}<p class="note">${isT('trans') ? nx.cue : e.cue}</p>${isT('rest') || isT('trans') ? '' : panel}
  <div class="card"><div class="row sp"><h3>Sets</h3><span class="mut sm">${ls ? 'Last time: ' + ls.map(s => (s.w ? kg(s.w) + '×' : '') + s.r).join(', ') : 'First time logging this'}</span></div>
  ${up ? `<p class="note">You hit ${e.hi}${e.unit || ' reps'} on every set last time. ${e.kind === 'bw' ? 'Add a rep or a slower lower.' : `Go up ${kg(e.step)} kg today.`}</p>` : ''}
  <div>${Array.from({ length: n }, (_, i) => { const s = done[i]; return s ? `<button class="set" data-a="edit" data-v="${i}" aria-label="Edit set ${i + 1}"><span class="mut">Set ${i + 1}</span><b>${setTxt(id, s)}</b>${s.pr ? '<span class="pr">PR</span>' : '<span class="mut sm">Edit</span>'}</button>` : `<div class="set ${i === done.length ? 'cur' : 'mut'}"><span>Set ${i + 1}</span><b>${i === done.length ? 'Up next' : '–'}</b></div>`; }).join('')}</div></div>
  ${last && full ? '' : last ? `<button data-a="stage" data-v="4">Skip to cool-down</button>` : ''}`;
}
function vCool() {
  const on = isT('cool'), i = on ? cur().x : 0, c = COOL[i];
  return figure(c.fig, { flip: c.flip, cls: on ? 'sm' : '' }) + (on ? timerUI({ sub: cur().sw ? 'Get into position' : 'Breathe slowly' }) + `<p class="note">${c.cue}</p>` : `<div class="card"><h2>${S.active.done.cool ? 'Cool-down done' : 'Seven 40-second holds'}</h2><p class="mut">Guided from start to finish, with 8 seconds to change position.</p><button class="go" data-a="cool">${S.active.done.cool ? 'Run it again' : 'Start stretches'}</button></div>`) +
    `<div class="card"><div>${COOL.map((x, j) => `<div class="li" ${on && j === i ? 'style="color:var(--cyl)"' : ''}>${thumb(x.fig)}<span class="g"><h3>${x.n}</h3><span class="mut sm">${x.side ? x.side + ' side, ' : ''}40 s</span></span></div>`).join('')}</div></div>` + (on ? '' : next('On to sauna and cold'));
}
function vContrast() {
  const A = S.active, on = isT('contrast');
  return `${on ? timerUI({ stop: 'Stop contrast' }) : `<div class="card"><h2>${A.done.contrast ? 'Contrast done' : '3 rounds of heat and cold'}</h2><div class="two"><div class="step"><label>Sauna</label><p class="big2" style="color:var(--redl)">8:00</p></div><div class="step"><label>Cold shower</label><p class="big2" style="color:var(--cyl)">0:45</p></div></div><button class="go red" data-a="contrast">${A.done.contrast ? 'Run it again' : 'Start round 1'}</button><p class="mut sm">Each phase rings, then waits for your tap, so walking between them never eats into the next one.</p></div>`}
  <div class="card"><h3>Hydration</h3><div>${chk(A.checks.water, 'ac', 'water', '500–750 ml water with a pinch of salt', 'Spread over the rounds')}</div></div>
  <p class="note w"><b>No ice baths after lifting.</b> Cold immersion straight after strength work can blunt muscle growth. Keep it to the short shower.</p>
  <p class="note">Leave the phone outside the sauna: iPhones shut down in that heat. Step out early if you feel dizzy, sick or your heart is pounding.</p>
  <button class="go" data-a="end">Finish session</button>`;
}
function vCircuit() {
  const A = S.active, on = isT('circuit'), bag = isT('bag'), c = on && cur(), st = c && STN[c.x];
  return (on ? figure(st.fig, { cls: 'sm' }) + timerUI({ sub: c.s }) + `<p class="note">${st.cue}</p>` : bag ? timerUI({ sub: 'Heavy bag' }) + figure('shadow') :
    figure(STN[S.stations[0]].fig) + `<div class="card"><h2>30 / 30 circuit</h2><p class="mut">10 stations, 2 rounds, about 20 minutes. One bell starts work, two bells start rest.</p><button class="go red" data-a="circuit">${A.done.circuit ? 'Run circuit again' : 'Start circuit'}</button></div>
    <div class="card"><h2>Heavy bag</h2><p class="mut">15 minutes. A clack sounds with 10 seconds left.</p><button class="go ${A.done.circuit ? 'red' : ''}" data-a="bag">${A.done.bag ? 'Run bag work again' : 'Start 15:00'}</button></div>`) +
    `<div class="card"><div><h3>Stations</h3><p class="mut sm">Your plan names eight. Jump rope and the shadowboxing burst fill 9 and 10: swap any of them here.</p></div>${S.stations.map((x, i) => `<div class="row" ${on && c.n === i ? 'style="color:var(--cyl)"' : ''}><span class="num" style="width:22px;font-size:20px;font-weight:600">${i + 1}</span><select id="st${i}" data-i="stn" data-v="${i}" aria-label="Station ${i + 1}" ${on ? 'disabled' : ''}>${Object.entries(STN).map(([k, v]) => `<option value="${k}" ${k === x ? 'selected' : ''}>${v.n}</option>`).join('')}</select></div>`).join('')}</div>`;
}
const roundSetup = () => { const o = S.set; return `<div class="card"><h2>Boxing round timer</h2>${seg('rd', [[120, '2 min rounds'], [180, '3 min rounds']], o.round)}<div class="two">${stepper('rn', 'Rounds', o.rounds, 'rn')}${stepper('rr', 'Rest, seconds', o.rrest, 'rr')}</div><button class="go red" data-a="rounds">Start round 1</button><p class="mut sm">10-second warning clack before every bell.</p></div>`; };
function vBox(s) {
  const A = S.active;
  return (isT('rounds') ? timerUI() : '') + figure('shadow') + (isT('rounds') ? '' : roundSetup()) + (A.id === 'box3' ? '<p class="note">Weighted shadowboxing: keep the hand weights light and stop short of elbow lockout. Speed and shape first.</p>' : '') +
    s.list.map(([h, l], i) => `<div class="card"><h3>${h}</h3><div>${l.map((x, j) => chk(A.checks[i + '.' + j], 'ac', i + '.' + j, x)).join('')}</div></div>`).join('') + '<button class="go" data-a="end">Finish session</button>';
}

// ---------- tab 3: core and recomp
function vCore() {
  const b = S.body, k = key(), h = S.habits[k] || {}, o = S.set, on = isT('vac'), today = b.find(x => x.d === k) || {};
  const W = b.filter(x => x.w), w = bw(), last = W[W.length - 1];
  let rate = null; if (W.length > 1) { const a = W.filter(x => diff(x.d, last.d) <= 28)[0]; const dd = diff(a.d, last.d); if (dd >= 6) rate = (last.w - a.w) / dd * 7; }
  const togo = w - o.goal, wk = Math.ceil(togo / .45), eta = plus(new Date(), wk * 7);
  let streak = 0; for (let i = (S.habits[k] && Object.values(h).some(Boolean)) ? 0 : 1; ; i++) { const x = S.habits[key(plus(new Date(), -i))]; if (x && Object.values(x).filter(Boolean).length >= 4) streak++; else break; }
  return `<header><h1>Core and recomp</h1><p class="mut">${kg(o.startW)} kg down to ${kg(o.goal)} kg, slowly enough to keep the muscle.</p></header>
  ${figure('vacuum', { sync: on, cls: on ? 'sm' : '' })}
  ${on ? timerUI({ sub: cur().s }) : `<div class="card"><h2>Morning stomach vacuum</h2><p class="mut">Exhale fully, hold the vacuum for 20 seconds, rest 15. Four rounds, on an empty stomach.</p><button class="go" data-a="vac">${(S.check[k] || {}).vac ? 'Done today. Go again' : 'Start 4 rounds'}</button><p class="mut sm">Release early if you get light-headed. Skip these with a hernia or uncontrolled high blood pressure.</p></div>`}
  <div class="card"><div class="row sp"><div><p class="mut sm">Weight</p><p class="big2">${kg(w)} <small>kg</small></p></div><div><p class="mut sm">To goal</p><p class="big2">${togo > 0 ? kg(Math.round(togo * 10) / 10) : 0} <small>kg</small></p></div><div><p class="mut sm">Per week</p><p class="big2" ${rate != null && rate < -.7 ? 'style="color:var(--redl)"' : ''}>${rate == null ? '–' : (rate > 0 ? '+' : rate < 0 ? '−' : '') + Math.abs(rate).toFixed(2)} <small>kg</small></p></div></div>
  <div class="chart" data-ch="w"></div>
  <p class="mut sm">${rate == null ? `Shaded band: your target of −0.4 to −0.5 kg a week.${togo > 0 ? ` On pace you reach ${kg(o.goal)} kg around ${eta.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}.` : ''}` : rate < -.7 ? 'Dropping faster than planned. Add some carbs back around training to protect muscle.' : rate < -.3 ? 'On pace. Keep it steady.' : togo <= 0 ? 'You are at goal. Hold here.' : 'Slower than the −0.4 to −0.5 target. Check portions before cutting more.'}</p></div>
  <div class="card"><div class="row sp"><h3>Morning waist</h3><span class="big2">${(b.filter(x => x.c).pop() || {}).c ? kg(b.filter(x => x.c).pop().c) : '–'} <small>cm</small></span></div>${b.some(x => x.c) ? '<div class="chart" data-ch="c"></div>' : '<p class="mut sm">Log your first measurement below: relaxed, at the navel, before breakfast.</p>'}</div>
  <form class="card" id="bodyf"><h2>Weekly weigh-in</h2><div class="two"><label class="fld">Weight, kg<input id="bw" inputmode="decimal" placeholder="${kg(w)}" value="${today.w || ''}"></label><label class="fld">Waist, cm<input id="bc" inputmode="decimal" placeholder="Optional" value="${today.c || ''}"></label></div><label class="fld">Date<input id="bd" type="date" max="${k}" value="${k}"></label><button class="go">Save measurement</button>
  ${b.length ? `<div>${b.slice(-5).reverse().map(x => `<div class="set"><span class="mut sm">${nice(x.d)}</span><b>${x.w ? kg(x.w) + ' kg' : ''}${x.w && x.c ? ', ' : ''}${x.c ? kg(x.c) + ' cm' : ''}</b><button type="button" class="txt sm" data-a="delb" data-v="${x.d}">Delete</button></div>`).join('')}</div>` : ''}</form>
  <div class="card"><div class="row sp"><h2>Daily habits</h2><span class="num" style="font-size:22px;font-weight:600;color:var(--cyl)">${HABITS.filter(x => h[x[0]]).length} of 6</span></div><div>${HABITS.map(([i, t, s]) => chk(h[i], 'hab', i, t, s)).join('')}</div><p class="mut sm">${streak ? `${streak}-day streak with four or more ticked.` : 'Tick four or more to start a streak.'}</p></div>`;
}

// ---------- tab 4: progress and PRs
function vProg() {
  const all = Object.keys(EX), has = all.filter(i => past(i).length), id = lift && past(lift).length ? lift : has[0];
  const mon = plus(new Date(), -wd(new Date())), wks = Array.from({ length: 8 }, (_, i) => plus(mon, (i - 7) * 7));
  const bs = id && best(id, past(id).flatMap(h => h.sets[id])), n4 = S.hist.filter(h => diff(h.date, key()) < 28).length, o = S.set;
  return `<header><h1>Progress and PRs</h1><p class="mut">${S.hist.length ? `${n4} session${n4 === 1 ? '' : 's'} in the last four weeks.` : 'Finish a session and your numbers land here.'}</p></header>
  <div class="card"><div class="cal">${wks.map(w => `<div>${WEEK.map((s, i) => { const k = key(plus(w, i)), h = S.hist.find(x => x.date === k), r = S.check[k] && SES[s].type === 'rest'; return `<i class="${h ? SES[h.id].type : r ? 'rest' : ''}" title="${nice(k)}"></i>`; }).join('')}<span>${w.getDate()}/${w.getMonth() + 1}</span></div>`).join('')}</div><p class="mut sm">Weeks run Monday at the top to Sunday. <span style="color:var(--redl)">Red is boxing</span>, <span style="color:var(--cyl)">blue is gym</span>, grey is a rest check-in.</p></div>
  ${id ? `<div class="card"><label class="fld">Lift<select id="lift" data-i="lift">${has.map(i => `<option value="${i}" ${i === id ? 'selected' : ''}>${EX[i].n}</option>`).join('')}</select></label><div class="row sp"><div><p class="mut sm">Best set</p><p class="big2" style="font-size:32px;color:var(--redl)">${setTxt(id, bs)}</p></div>${EX[id].e1 ? `<div style="text-align:right"><p class="mut sm">Estimated 1RM</p><p class="big2" style="font-size:32px">${EX[id].kind === 'add' ? '+' : ''}${kg(Math.round(e1rm(id, bs) * 2) / 2)} <small>kg</small></p></div>` : ''}</div><div class="chart" data-ch="lift"></div></div>` : ''}
  <div class="card"><h2>Personal records</h2><div>${all.map(i => { const p = past(i), b = p.length && best(i, p.flatMap(h => h.sets[i].map(s => ({ ...s, d: h.date })))); return `<button class="li" data-a="info" data-v="${i}">${thumb(EX[i].fig)}<span class="g"><h3>${EX[i].n}</h3><span class="${b ? '' : 'mut'} sm">${b ? `<b style="color:var(--redl)">${setTxt(i, b)}</b> on ${nice(b.d)}` : 'No sets yet'}</span></span></button>`; }).join('')}</div></div>
  ${S.hist.length ? `<div class="card"><h2>History</h2><div>${S.hist.slice(-12).reverse().map(h => `<button class="li" data-a="hist" data-v="${h.start}"><span class="g"><h3>${SES[h.id].n}</h3><span class="mut sm">${nice(h.date)}, ${Math.max(1, Math.round((h.end - h.start) / 6e4))} min${h.sets ? `, ${Object.values(h.sets).flat().length} sets` : ''}</span></span><span class="mut">›</span></button>`).join('')}</div></div>` : ''}
  <div class="card"><h2>Settings</h2><div>${chk(o.sound, 'opt', 'sound', 'Bells and beeps')}${chk(o.loud, 'opt', 'loud', 'Ring even when the phone is on silent', 'May pause your music. Off: bells mix with music but follow the silent switch')}${chk(o.haptic, 'opt', 'haptic', 'Haptic taps')}</div><button data-a="bell">Test the bell</button>
  <div class="two"><label class="fld">Start weight, kg<input id="sw" data-i="sw" inputmode="decimal" value="${kg(o.startW)}"></label><label class="fld">Goal weight, kg<input id="sg" data-i="sg" inputmode="decimal" value="${kg(o.goal)}"></label></div></div>
  <div class="card"><h2>Backup</h2><p class="mut sm">${saveOk ? 'Your log lives only in this browser on this device. Save a copy now and then.' : '<b style="color:var(--redl)">This browser is blocking storage, so nothing will be kept after you close the page.</b>'}</p><div class="two"><button data-a="copy">Copy backup</button><button data-a="file" id="fileb">Save file</button></div><label class="fld">Restore: paste a backup<textarea id="rest" placeholder="Paste here"></textarea></label><button data-a="restore">Restore from paste</button><button class="txt" data-a="wipe" style="color:var(--redl)">Erase all data</button></div>`;
}

// ---------- charts: one series, one axis, tap to read a point
function chart(el, pts, o = {}) {
  const W = el.clientWidth || 320, H = 190, l = 34, r = 14, t = 14, b = 24;
  const x0 = +day(pts[0].d), x1 = Math.max(+day(pts[pts.length - 1].d), x0 + (o.span || 28) * 864e5);
  const ys = [...pts.map(p => p.v), ...(o.ys || [])]; let lo = Math.min(...ys), hi = Math.max(...ys); const pd = Math.max((hi - lo) * .15, o.min || .5); lo -= pd; hi += pd;
  const X = d => l + (+day(d) - x0) / (x1 - x0) * (W - l - r), Y = v => t + (hi - v) / (hi - lo) * (H - t - b);
  const st = [.2, .5, 1, 2, 5, 10, 20, 50].find(s => (hi - lo) / s <= 5) || 100, g = []; for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) g.push(v);
  const lp = pts[pts.length - 1], path = pts.map((p, i) => (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('');
  const lab = (p) => { const x = X(p.d), end = x > W - 70, near = x < 80; return `<text x="${end ? x - 0 : near ? x : x}" y="${Math.max(12, Y(p.v) - 11)}" text-anchor="${end ? 'end' : near ? 'start' : 'middle'}" style="fill:#F1F5F9;font-weight:600;font-size:15px">${kg(Math.round(p.v * 10) / 10)}${o.u || ''}</text>`; };
  const dr = p => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Trend')}">${o.band ? o.band(X, Y, x0, x1) : ''}${g.map(v => `<path d="M${l} ${Y(v)}H${W - r}" stroke="#1D283B"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${kg(v)}</text>`).join('')}<text x="${l}" y="${H - 4}">${nice(pts[0].d)}</text><text x="${W - r}" y="${H - 4}" text-anchor="end">${nice(key(new Date(x1)))}</text><path d="${path}" fill="none" stroke="${o.c || '#0EA5E9'}" stroke-width="2.5" stroke-linejoin="round"/>${pts.length < 40 ? pts.map(q => `<circle cx="${X(q.d)}" cy="${Y(q.v)}" r="3" fill="${o.c || '#0EA5E9'}"/>`).join('') : ''}<circle cx="${X(p.d)}" cy="${Y(p.v)}" r="6" fill="${o.c || '#0EA5E9'}" stroke="#111827" stroke-width="2.5"/>${lab(p)}${p !== lp ? `<text x="${W / 2}" y="${H - 4}" text-anchor="middle" style="fill:#F1F5F9">${nice(p.d)}</text>` : ''}</svg>`;
  el.innerHTML = dr(lp);
  el.onpointerdown = el.onpointermove = e => { if (e.type === 'pointermove' && !e.buttons && e.pointerType !== 'mouse') return; const x = e.clientX - el.getBoundingClientRect().left; el.innerHTML = dr(pts.reduce((a, p) => Math.abs(X(p.d) - x) < Math.abs(X(a.d) - x) ? p : a)); };
}
function charts() {
  $$('[data-ch]').forEach(el => {
    const k = el.dataset.ch, o = S.set;
    if (k === 'w') {
      const pts = S.body.filter(x => x.w).map(x => ({ d: x.d, v: x.w })), s = !pts.length || o.startD < pts[0].d ? [{ d: o.startD, v: o.startW }] : [];
      const all = [...s, ...pts], d0 = all[0].d, v0 = all[0].v, wk = Math.max(1, (v0 - o.goal) / .45);
      chart(el, all, { span: Math.min(140, Math.round(wk * 7)), ys: [v0, o.goal], u: ' kg', label: 'Body weight against the target band', band: (X, Y, x0, x1) => {
        const n = (x1 - x0) / 6048e5, end = key(new Date(x1)), at = r => { const w = (v0 - o.goal) / r; return w < n ? `L${X(key(plus(day(d0), w * 7)))} ${Y(o.goal)}L${X(end)} ${Y(o.goal)}` : `L${X(end)} ${Y(v0 - r * n)}`; };
        const rev = r => { const w = (v0 - o.goal) / r; return w < n ? `L${X(end)} ${Y(o.goal)}L${X(key(plus(day(d0), w * 7)))} ${Y(o.goal)}` : `L${X(end)} ${Y(v0 - r * n)}`; };
        return v0 > o.goal ? `<path d="M${X(d0)} ${Y(v0)}${at(.4)}${rev(.5)}Z" fill="#0EA5E9" opacity=".22"/><path d="M${X(d0)} ${Y(o.goal)}H${X(end)}" stroke="#5CC3EE" stroke-dasharray="4 4"/><text x="${X(d0) + 4}" y="${Y(o.goal) - 6}" style="fill:#5CC3EE">Goal ${kg(o.goal)} kg</text>` : ''; } });
    } else if (k === 'c') chart(el, S.body.filter(x => x.c).map(x => ({ d: x.d, v: x.c })), { u: ' cm', min: 1, label: 'Waist trend' });
    else { const s = $('#lift').value, e = EX[s]; chart(el, past(s).map(h => { const b = best(s, h.sets[s]); return { d: h.date, v: e.e1 ? e1rm(s, b) : e.kind === 'bw' ? b.r : b.w }; }), { c: '#EF4444', min: 2, u: e.kind === 'bw' ? ' reps' : ' kg', label: e.n + ' trend' }); }
  });
}

// ---------- render
const TABS = [['today', 'Today', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'], ['workout', 'Workout', 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12'], ['core', 'Core', 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l7-7'], ['progress', 'Progress', 'M4 20V12M10 20V5M16 20v-9M22 20H2']];
function mountFigs(root) {
  $$('[data-fig]', root).forEach(el => {
    const box = el.parentNode, [a, b] = $$('.cap span', box), bars = $$('.tempo b', box); let li = -1, ln = '';
    const id = el.dataset.fig;
    const o = { label: el.dataset.l || id, onPhase: p => { if (p.i !== li) { li = p.i; a.textContent = p.label; } const n = Rig.A[id].k[p.i].d >= 1 ? Math.max(1, Math.ceil(p.left)) + ' s' : ''; if (n !== ln) b.textContent = ln = n; bars.forEach((x, i) => x.style.width = i < p.i ? '100%' : i > p.i ? 0 : p.u * 100 + '%'); } };
    if ('sync' in el.dataset) { box.querySelector('.tempo').hidden = box.querySelector('.cap').hidden = true; o.sync = t => { const c = cur(); if (!c || !isT('vac')) return t; const u = c.d - leftS(); return c.x === 'ex' ? Math.min(2.99, u / c.d * 3) : c.x === 'hold' ? Math.min(7.9, 3 + u) : Math.min(9.99, 8 + u); }; }
    Rig.mount(el, id, o);
  });
  $$('[data-th]', root).forEach(el => Rig.mount(el, el.dataset.th, { still: 1, at: +el.dataset.at }));
}
function render(top) {
  const y = scrollY, f = document.activeElement, fid = f && f.id && f.id !== 'app' && f.tagName !== 'BUTTON' ? f.id : null, val = fid && f.value;
  // keep a demo running through re-renders of the same movement
  const keep = $('#app [data-fig]'), kid = keep && keep.dataset.fig, kt = keep && keep._fig && keep._fig.t, kp = keep && keep._fig && keep._fig.play;
  $('#app').innerHTML = { today: vToday, workout: vWork, core: vCore, progress: vProg }[tab]();
  $('#tabs').innerHTML = TABS.map(([i, l, d]) => `<button data-a="tab" data-v="${i}" ${i === tab ? 'aria-current="page"' : ''}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${l}</button>`).join('');
  mountFigs($('#app')); charts();
  const nk = $('#app [data-fig]'); if (nk && nk.dataset.fig === kid && nk._fig && !nk._fig.sync) { nk._fig.t = kt; nk._fig.play = kp; Rig.draw(nk._fig); }
  const t = T(), dk = $('#dock'), show = t && !$('#tcard'); dk.hidden = !show;
  if (show) { dk.className = cur().c === 'work' ? '' : 'rest'; dk.innerHTML = `<span class="num" data-tt>${mmss(leftS())}</span><span class="g">${esc(cur().l)}</span><button data-a="tgo">Open</button><button data-a="tnext">Skip</button>`; }
  if (top) scrollTo(0, 0); else scrollTo(0, y);
  if (fid) { const n = document.getElementById(fid); if (n) { n.value = val; n.focus({ preventScroll: true }); } }
}
function sheet(h) { const s = $('#sheet'); if (!h) { s.hidden = true; s.innerHTML = ''; return; } s.innerHTML = `<div role="dialog" aria-modal="true" tabindex="-1">${h}<button data-a="close">Close</button></div>`; s.hidden = false; mountFigs(s); s.firstChild.focus(); }
function info(v) {
  if (v.startsWith('s:')) { const s = STN[v.slice(2)]; return sheet(figure(s.fig) + `<div><h2>${s.n}</h2><p class="mut">30 s work, 30 s rest</p></div><p class="note">${s.cue}</p>`); }
  const e = EX[v]; sheet(figure(e.fig) + `<div><h2>${e.n}</h2><p class="mut">${e.sub}</p></div><p class="num" style="font-size:24px;font-weight:600">${e.sets} × ${reps(e)}, rest ${restTxt(e.rest)}</p><p class="note">${e.cue}</p>`);
}
const ask = (t, s, a, l) => sheet(`<div><h2>${t}</h2><p class="mut">${s}</p></div><button class="go red" data-a="${a}">${l}</button>`);

// ---------- actions
const stage = i => { const A = S.active; if (T() && !['walk'].includes(T().k)) S.timer = null; A.stage = Math.max(0, Math.min(5, i)); if (A.stage === 3 && !setsOf(exId()).length) A.draft = defaults(exId()); save(); render(true); };
function logSet() {
  const A = S.active, id = exId(), e = EX[id], arr = setsOf(id), s = { w: Math.max(0, A.draft.w || 0), r: Math.round(A.draft.r || 0), bw: bw(), t: Date.now() };
  if (s.r < 1) return toast('Enter at least 1 ' + (e.unit ? 'metre' : 'rep'));
  const prev = past(id).flatMap(h => h.sets[id]);
  const others = arr.filter((_, i) => i !== A.edit); s.pr = prev.length > 0 && [...prev, ...others].every(x => score(id, s) > score(id, x) + .001);
  if (A.edit != null) { arr[A.edit] = s; A.edit = null; A.draft = defaults(id); save(); render(); return; }
  arr.push(s); A.draft = { w: s.w, r: s.r }; buzz(s.pr ? [60, 50, 60, 50, 160] : 25);
  if (s.pr) { flash('a'); toast(`New PR: ${setTxt(id, s)}`, 1); }
  if (arr.length < planned(id)) startT('rest', [{ l: 'Rest', d: e.rest, c: 'rest' }]);
  else if (A.ex < exs().length - 1) trans(); else { save(); render(); }
  scrollTo(0, 0);
}
const trans = () => startT('trans', [{ l: 'Exercise change', d: 120, c: 'rest' }]);
const circuitSeq = () => { const o = [{ l: 'Get ready', d: S.set.prep, c: 'rest', x: S.stations[0], n: 0, s: 'First station', nx: STN[S.stations[0]].n }]; for (let r = 0; r < 2; r++) S.stations.forEach((x, i) => { const s = `Round ${r + 1}, ${i + 1} of 10`; o.push({ l: STN[x].n, d: 30, c: 'work', x, n: i, s }); if (r && i === 9) return; const j = (i + 1) % 10, y = S.stations[j]; o.push({ l: 'Rest', d: 30, c: 'rest', x: y, n: j, s, nx: STN[y].n }); }); return o; };
const roundSeq = () => { const o = S.set, q = [{ l: 'Get ready', d: o.prep, c: 'rest' }]; for (let i = 1; i <= o.rounds; i++) { q.push({ l: `Round ${i}`, d: o.round, c: 'work', s: `${o.rounds} rounds in total` }); if (i < o.rounds && o.rrest) q.push({ l: 'Rest', d: o.rrest, c: 'rest', s: `Round ${i + 1} next` }); } return q; };
function finish() {
  const A = S.active, sets = {}; for (const k in A.sets) if (A.sets[k].length) sets[k] = A.sets[k];
  const n = Object.values(sets).flat(), gym = SES[A.id].type === 'gym', prs = Object.entries(sets).flatMap(([i, a]) => a.filter(s => s.pr).map(s => [i, s])), end = Date.now();
  S.hist.push({ id: A.id, date: A.date, start: A.start, end, ...(gym ? { sets } : { checks: A.checks }) });
  S.active = null; S.timer = null; sel = key(); tab = 'today'; save(); wake(); render(true); play('chime');
  sheet(`<div><h1>Session logged</h1><p class="mut">${SES[A.id].n}, ${Math.max(1, Math.round((end - A.start) / 6e4))} min${gym ? `, ${n.length} sets` : ''}</p></div>${prs.length ? `<div>${prs.map(([i, s]) => `<div class="set" style="grid-template-columns:1fr auto auto;gap:10px"><span>${EX[i].n}</span><b>${setTxt(i, s)}</b><span class="pr">PR</span></div>`).join('')}</div>` : ''}<p class="note">Eat a full protein portion and drink before you sit down.</p>`);
}
const dump = () => JSON.stringify({ ...S, timer: null });
const step = (v, d, st) => Math.max(0, Math.round((Math.round(v / st * 100) / 100 + d) * st * 100) / 100);
let dl = null, framed = false; try { framed = window.self !== window.top; } catch (e) { framed = true; }
if (window.claude && claude.use) claude.use('downloads').then(d => dl = d).catch(() => {});

const ACT = {
  tab: v => { tab = v; try { if (location.hash.slice(1) !== v) location.hash = v; } catch (e) {} render(true); }, day: v => { sel = v; render(true); }, info, close: () => sheet(), begin: v => { if (S.active) return resume(); begin(v); }, resume: () => resume(),
  pp: (v, b) => { const f = $('[data-fig]', b.parentNode)._fig, p = Rig.toggle(f); $('path', b).setAttribute('d', p ? 'M4 2v12M12 2v12' : 'M4 2l9 6-9 6z'); },
  stage: v => stage(+v), pfig: v => { S.set.pulseFig = v; save(); render(); }, pdur: v => { S.set.pulse = +v; save(); render(); },
  pulse: () => startT('pulse', [{ l: PULSE.find(p => p.id === S.set.pulseFig).n, d: S.set.pulse, c: 'work' }]),
  mobdone: v => { const A = S.active; A.warm[WARM[v].id] = 1; A.mob = null; save(); render(true); }, mob: v => { const A = S.active, i = WARM[v].id; if (A.warm[i]) delete A.warm[i]; else A.warm[i] = 1; A.mob = null; save(); render(); },
  rampw: v => { const e = EX[exs()[0]]; S.active.ramp.w = step(S.active.ramp.w || 0, +v, e.step); save(); render(); }, ramp: v => { const d = S.active.ramp.done; d[v] = !d[v]; save(); render(); },
  dw: v => { const d = S.active.draft; d.w = step(d.w || 0, +v, EX[exId()].step); save(); render(); }, dr: v => { const d = S.active.draft, st = EX[exId()].rstep || 1; d.r = Math.max(1, (d.r || 0) + v * st); save(); render(); },
  log: logSet, edit: v => { const s = setsOf(exId())[v]; if (isT('rest')) S.timer = null; S.active.edit = +v; S.active.draft = { w: s.w, r: s.r }; save(); render(); }, delset: () => { setsOf(exId()).splice(S.active.edit, 1); S.active.edit = null; S.active.draft = defaults(exId()); save(); render(); },
  xset: () => { const A = S.active, i = exId(); A.extra[i] = (A.extra[i] || 0) + 1; save(); render(); }, ex: v => { if (T()) S.timer = null; goEx(+v); save(); render(true); }, trans,
  cool: () => startT('cool', COOL.flatMap((c, x) => [{ l: c.n + (c.side ? ', ' + c.side.toLowerCase() : ''), d: 8, c: 'rest', x, sw: 1 }, { l: c.n + (c.side ? ', ' + c.side.toLowerCase() : ''), d: 40, c: 'work', x }])),
  contrast: () => startT('contrast', [1, 2, 3].flatMap(r => [{ l: 'Sauna', d: 480, c: 'work', s: `Round ${r} of 3`, wait: 1 }, { l: 'Cold shower', d: 45, c: 'rest', s: `Round ${r} of 3`, wait: r < 3 }])),
  circuit: () => startT('circuit', circuitSeq()), bag: () => startT('bag', [{ l: 'Get ready', d: S.set.prep, c: 'rest' }, { l: 'Heavy bag', d: 900, c: 'work' }]), rounds: () => startT('rounds', roundSeq()),
  rd: v => { S.set.round = +v; save(); render(); }, rn: v => { S.set.rounds = Math.max(1, Math.min(20, S.set.rounds + +v)); save(); render(); }, rr: v => { S.set.rrest = Math.max(0, S.set.rrest + v * 15); save(); render(); },
  ac: v => { const c = S.active.checks; c[v] = !c[v]; save(); render(); }, end: () => ask('Finish this session?', 'It goes into your history and the clock stops.', 'finish', 'Finish and save'), finish: () => { sheet(); finish(); },
  tpause: pauseT, tadd: v => nudge(+v), tnext: () => { const t = T(); t.ring = 0; if (t.left === 0) t.left = null; jump(t.i + 1); if (T()) play('bell', cur().c === 'work' ? 1 : 2); }, tstop: () => stopT(), tgo: () => { const k = T().k; tab = k === 'vac' ? 'core' : k === 'walk' ? 'today' : 'workout'; if (k === 'walk') return sheet(`<div class="rest">${timerUI({ sub: '15-minute walk' })}</div>`); if (S.active && SES[S.active.id].type === 'gym') { const m = { pulse: 0, rest: 3, trans: 3, cool: 4, contrast: 5 }[k]; if (m != null) S.active.stage = m; } render(true); },
  vac: () => startT('vac', [1, 2, 3, 4].flatMap(r => [{ l: 'Exhale all air', d: 5, c: 'rest', x: 'ex', s: `Round ${r} of 4` }, { l: 'Hold the vacuum', d: 20, c: 'work', x: 'hold', s: `Round ${r} of 4` }, ...(r < 4 ? [{ l: 'Rest and breathe', d: 15, c: 'rest', x: 'rest', s: `Round ${r} of 4` }] : [])])),
  tovac: () => ACT.tab('core'), walk15: () => { startT('walk', [{ l: 'Post-meal walk', d: 900, c: 'rest' }]); },
  ck: v => { const c = (S.check[sel] ||= {}); c[v] = c[v] ? 0 : 1; save(); render(); }, hab: v => { const h = (S.habits[key()] ||= {}); h[v] = h[v] ? 0 : 1; save(); render(); },
  delb: v => { S.body = S.body.filter(b => b.d !== v); save(); render(); }, opt: v => { S.set[v] = !S.set[v]; save(); audio(); render(); }, bell: () => { audio(); snd && play('bell', 3); buzz(40); if (!S.set.sound) toast('Bells are switched off'); },
  hist: v => { const h = S.hist.find(x => x.start === +v); sheet(`<div><h2>${SES[h.id].n}</h2><p class="mut">${day(h.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${Math.max(1, Math.round((h.end - h.start) / 6e4))} min</p></div>${h.sets ? Object.entries(h.sets).map(([i, a]) => `<div><h3>${EX[i].n}</h3><p class="mut">${a.map(s => setTxt(i, s)).join('<br>')}</p></div>`).join('') : ''}<button class="txt" style="color:var(--redl)" data-a="delh" data-v="${v}">Delete session</button>`); },
  delh: v => { S.hist = S.hist.filter(h => h.start !== +v); save(); sheet(); render(); },
  copy: async () => { try { await navigator.clipboard.writeText(dump()); toast('Backup copied. Paste it into Notes'); } catch (e) { $('#rest').value = dump(); $('#rest').select(); toast('Select and copy the text below'); } },
  file: async () => { const n = `ringside-${key()}.json`, d = dump(); try { if (dl) return await dl.save({ filename: n, data: d }); const f = new File([d], n, { type: 'application/json' }); if (!framed && navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f] }); if (framed) return ACT.copy(); const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch (e) { if (e.name !== 'AbortError') toast('Not saved. Use Copy backup instead'); } },
  restore: () => { try { const o = JSON.parse($('#rest').value); if (!check(o)) throw 0; S = adopt(o); S.timer = null; S.active = null; save(); $('#rest').value = ''; render(true); toast('Backup restored'); } catch (e) { toast('That is not a Ringside backup'); } },
  wipe: () => ask('Erase everything?', 'Sessions, PRs, weight and habits on this device. This cannot be undone.', 'wipe2', 'Erase all data'), wipe2: () => { S = fresh(); save(); sheet(); render(true); }
};
// a restored backup is untrusted text: accept only the shapes and ids this app writes
const DK = /^\d{4}-\d\d-\d\d$/, fin = n => typeof n === 'number' && isFinite(n);
function check(o) {
  return o && o.v === 1 && Array.isArray(o.hist) && Array.isArray(o.body) && o.set && ['startW', 'goal', 'round', 'rrest', 'rounds', 'pulse', 'prep'].every(k => o.set[k] == null || fin(o.set[k])) && (!o.set.startD || DK.test(o.set.startD)) && (!o.set.pulseFig || PULSE.some(p => p.id === o.set.pulseFig))
    && o.hist.every(h => SES[h.id] && DK.test(h.date) && fin(h.start) && fin(h.end) && (!h.sets || Object.entries(h.sets).every(([k, a]) => EX[k] && Array.isArray(a) && a.every(s => fin(s.w) && fin(s.r)))))
    && o.body.every(b => DK.test(b.d) && (b.w == null || fin(b.w)) && (b.c == null || fin(b.c))) && (!o.stations || (o.stations.length === 10 && o.stations.every(s => STN[s])));
}
const resume = () => { tab = 'workout'; render(true); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) { if (e.target.id === 'sheet') sheet(); return; }
  if (b.disabled) return; const a = b.dataset.a; buzz(8);
  if (a.startsWith('lv:')) { (S.check[sel] ||= {})[a.slice(3)] = +b.dataset.v; save(); render(); return; }
  if (T() && T().k === 'walk' && b.closest('#sheet') && a !== 'close') { ACT[a](b.dataset.v, b); if (T()) ACT.tgo(); else sheet(); return; }
  ACT[a](b.dataset.v, b);
});
addEventListener('keydown', e => { if (e.key === 'Escape') sheet(); });
document.addEventListener('input', e => {
  const i = e.target.dataset.i; if (!i) return; const v = num(e.target.value), A = S.active;
  if (i === 'stn') { S.stations[e.target.dataset.v] = e.target.value; save(); render(); }
  else if (i === 'lift') { lift = e.target.value; render(); }
  else if (v == null) return;
  else if (i === 'dw') A.draft.w = v; else if (i === 'dr') A.draft.r = v; else if (i === 'rampw') { A.ramp.w = v; save(); render(); } else if (i === 'rn') S.set.rounds = Math.max(1, Math.min(20, Math.round(v))); else if (i === 'rr') S.set.rrest = Math.max(0, Math.round(v)); else if (i === 'sw' && v > 30) S.set.startW = v; else if (i === 'sg' && v > 30) S.set.goal = v;
  save();
});
document.addEventListener('focusin', e => { if (e.target.matches('.step input')) e.target.select(); });
document.addEventListener('submit', e => {
  e.preventDefault(); const w = num($('#bw').value), c = num($('#bc').value), d = $('#bd').value || key();
  if (w == null && c == null) return toast('Enter a weight or a waist measurement');
  if ((w != null && (w < 40 || w > 200)) || (c != null && (c < 40 || c > 200))) return toast('That number looks off. Check it');
  const o = S.body.find(b => b.d === d) || (S.body.push({ d }), S.body[S.body.length - 1]); if (w != null) o.w = w; if (c != null) o.c = c;
  S.body.sort((a, b) => a.d < b.d ? -1 : 1); document.activeElement.blur(); save(); render(); toast('Measurement saved');
});
const route = () => { const h = location.hash.slice(1); if (TABS.some(t => t[0] === h) && h !== tab) { tab = h; return true; } };
addEventListener('hashchange', () => { if (route()) render(true); });
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; charts(); } });
route(); if (S.active && !location.hash) tab = 'workout';
render(true); tick(); wake();
if (!framed && 'serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker && navigator.serviceWorker.register('sw.js').catch(() => {});
if (!framed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
