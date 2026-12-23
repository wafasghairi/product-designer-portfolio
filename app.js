(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// Smooth curve through points (Catmull-Rom to Bézier)
const curve = pts => pts.reduce((d, p, i) => {
  if (!i) return `M${p[0]},${p[1]}`;
  const a = pts[i - 2] || pts[i - 1], b = pts[i - 1], n = pts[i + 1] || p, k = 6;
  return d + `C${b[0] + (p[0] - a[0]) / k},${b[1] + (p[1] - a[1]) / k} ${p[0] - (n[0] - b[0]) / k},${p[1] - (n[1] - b[1]) / k} ${p[0]},${p[1]}`;
}, '');

// Hero: objects stand on a thread, and can be picked up and thrown
const shelf = $('#shelf'), line = $('.shelf-line path');
const objs = $$('.obj').map(el => ({ el, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, sag: 0, vs: 0 }));
let W = 0, base = 0, live = [], drawn = calm ? 1 : 0, running = false, last = 0, t0 = 0;

const floorAt = x => base + live.reduce((s, o) => s + o.sag * Math.exp(-(((x - o.x) / (o.w * .75)) ** 2)), 0);

function layout(first) {
  W = shelf.clientWidth; const H = shelf.clientHeight, phone = W <= 760;
  base = H - (phone ? 46 : 58);
  live = objs.filter(o => getComputedStyle(o.el).display !== 'none');
  const text = $('.hero-text').getBoundingClientRect().bottom - shelf.getBoundingClientRect().top;
  const s = Math.min(phone ? W / 900 : W / 1420, (base - text - 8) / 235, 1.35);
  live.forEach(o => {
    o.h = o.el.dataset.h * s; o.w = o.h * o.el.firstElementChild.width / o.el.firstElementChild.height;
    o.el.style.width = o.w + 'px'; o.el.style.height = o.h + 'px';
  });
  const pad = phone ? 14 : W * .045, free = (W - 2 * pad - live.reduce((a, o) => a + o.w, 0)) / Math.max(1, live.length - 1);
  let x = pad;
  live.forEach((o, i) => {
    o.x = x + o.w / 2; x += o.w + free;
    o.vx = o.vy = o.r = o.vr = 0;
    if (first && !calm) { o.y = -40 - i * 30; o.wait = .35 + i * .11; o.sag = 0; }
    else { o.y = base; o.wait = 0; o.sag = 7; }
    o.el.style.visibility = 'visible';
  });
  paint(); wake();
}
function paint() {
  const pts = [];
  for (let i = 0; i <= 60; i++) { const x = W * i / 60; pts.push([x, floorAt(x) + 1]); }
  line.setAttribute('d', curve(pts));
  if (drawn < 1) { const L = line.getTotalLength(); line.style.strokeDasharray = L; line.style.strokeDashoffset = L * (1 - ease(drawn)); }
  else line.style.strokeDasharray = 'none';
  live.forEach(o => o.el.style.transform = `translate(${o.x - o.w / 2}px,${o.y - o.h}px) rotate(${o.r}deg)`);
}
function step(now) {
  const dt = Math.min(.03, (now - last) / 1000 || .016); last = now;
  let busy = false;
  if (drawn < 1) { drawn = Math.min(1, drawn + dt / .8); busy = true; }
  live.forEach(o => {
    if (o.wait > 0) { o.wait -= dt; busy = true; return; }
    if (o.held) {
      const px = o.x;
      o.x += (o.tx - o.x) * .35; o.y += (o.ty - o.y) * .35;
      o.vx = (o.x - px) / dt; o.vy = (o.ty - o.py) / dt; o.py = o.ty;
      o.r += (clamp(o.vx * .02, -24, 24) - o.r) * .15; busy = true;
    } else {
      o.vy += 3000 * dt; o.y += o.vy * dt; o.x += o.vx * dt;
      const f = floorAt(o.x);
      if (o.y >= f) {
        o.y = f;
        if (o.vy > 260) { o.vs += o.vy * .22; o.vr += (o.vx * .12) + (o.vy * .02) * (o.x > W / 2 ? 1 : -1); o.vy *= -.3; busy = true; } else o.vy = 0;
        o.on = true; o.vx *= Math.pow(.0008, dt);
      } else o.on = o.y > f - 4;
      if (o.x < o.w / 2) { o.x = o.w / 2; o.vx *= -.5; } if (o.x > W - o.w / 2) { o.x = W - o.w / 2; o.vx *= -.5; }
      o.vr += (-o.r * 190 - o.vr * 11) * dt; o.r += o.vr * dt;
    }
    o.vs += (((o.on && !o.held ? 7 : 0) - o.sag) * 260 - o.vs * 13) * dt; o.sag += o.vs * dt;
    if (Math.abs(o.vx) + Math.abs(o.vr) + Math.abs(o.vs) > 1.5 || !o.on) busy = true;
  });
  paint();
  if (busy) requestAnimationFrame(step); else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); } }

objs.forEach(o => {
  const el = o.el; let moved = 0, dx = 0, dy = 0;
  el.addEventListener('dragstart', e => e.preventDefault());
  el.addEventListener('pointerdown', e => {
    if (e.button) return;
    const b = shelf.getBoundingClientRect();
    dx = o.x - (e.clientX - b.left); dy = o.y - (e.clientY - b.top); moved = 0;
    o.sx = e.clientX; o.sy = e.clientY; o.tx = o.x; o.ty = o.py = o.y; o.down = true; o.wait = 0;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!o.down) return;
    moved = Math.max(moved, Math.hypot(e.clientX - o.sx, e.clientY - o.sy));
    if (moved < 6) return;
    const b = shelf.getBoundingClientRect();
    o.held = true; o.on = false; el.classList.add('held');
    o.tx = clamp(e.clientX - b.left + dx, o.w / 2, W - o.w / 2); o.ty = clamp(e.clientY - b.top + dy, o.h * .7, base + 10);
    wake();
  });
  const drop = () => { if (!o.down) return; o.down = false; el.classList.remove('held');
    if (o.held) { o.held = false; o.vx = clamp(o.vx, -1600, 1600); o.vy = clamp(o.vy, -1500, 900); $('.hint').style.opacity = 0; wake(); } };
  el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  el.addEventListener('click', e => { if (moved >= 6) { e.preventDefault(); moved = 0; } });
});
$('.hint').style.transition = 'opacity .4s';

// Threads that draw themselves with the scroll
const threads = $$('.thread').map(svg => ({ svg, path: $('path', svg), p: svg.dataset.p.split(' ').map(q => q.split(',').map(Number)) }));
function layThreads() {
  threads.forEach(t => {
    const w = t.svg.clientWidth; // y is measured in widths too, capped, so loops keep their shape
    const top = Math.max(...t.p.map(p => p[1]));
    const u = w <= 760 ? 92 / top : Math.min(w, 1500);
    t.path.setAttribute('d', curve(t.p.map(([x, y]) => [x * w, y * u])));
    t.L = t.path.getTotalLength(); t.path.style.strokeDasharray = t.L;
    t.top = t.svg.getBoundingClientRect().top + scrollY; t.h = Math.max(...t.p.map(p => p[1])) * u;
  });
}

// Athar: bag becomes jacket
const athar = $('.athar'), bag = $('.m-bag'), jacket = $('.m-jacket'), low = $('.m-low'), up = $('.m-up'), lining = $('.m-low i'), lowImg = $('.m-low img'), says = $$('.says p');
function morph(p) {
  const swap = ease(span(p, .2, .4)), open = ease(span(p, .44, .78));
  bag.style.opacity = 1 - span(swap, .45, 1);
  bag.style.transform = `rotate(${-6 + 12 * swap}deg) scale(${1 - .12 * swap})`;
  jacket.style.opacity = span(swap, .15, .6);
  jacket.style.transform = `translateY(${16 * (1 - open)}%) scale(${.92 + .13 * open}) rotateY(${(1 - swap) * -28}deg)`;
  const a = 178 * (1 - open);
  low.style.transform = `rotateX(${-a}deg)`;
  const c = 5 * (1 - open);
  up.style.clipPath = `polygon(0 0,100% 0,100% ${64.2 - c * 1.6}%,91% ${64.2 - c}%,84% ${64.2 - c * .3}%,50% 64.2%,22% ${64.2 - c * .3}%,14% ${64.2 - c}%,0 ${64.2 - c * 1.6}%)`;
  low.style.visibility = open < .02 ? 'hidden' : 'visible';
  lining.style.opacity = a > 90 ? 1 : 0;
  lowImg.style.filter = `brightness(${.55 + .45 * open})`;
  [[-.1, .3], [.36, .68], [.74, 1.2]].forEach(([s, e], i) => {
    const v = Math.min(span(p, s, s + .06), 1 - span(p, e - .06, e));
    says[i].style.opacity = v; says[i].style.transform = `translateY(${(1 - v) * 14}px)`;
  });
}

// Scroll loop
const nav = $('.nav'), star = $('.star'), links = $$('.nav nav a');
const spots = [['about', '#about'], ['work', '#work'], ['sketchbook', '#sketchbook'], ['contact', '#contact']].map(([id, h]) => [$('#' + id), links.find(a => a.getAttribute('href') === h)]);
let ly = 0, queued = false;
function onScroll() {
  queued = false; const y = scrollY, vh = innerHeight;
  document.body.classList.toggle('scrolled', y > vh * .7);
  if (Math.abs(y - ly) > 6) { nav.classList.toggle('away', y > ly && y > vh * .5); ly = y; }
  const cur = spots.filter(([el]) => el.getBoundingClientRect().top < vh * .5).pop();
  links.forEach(a => a.classList.toggle('on', !!cur && cur[1] === a));
  threads.forEach(t => { const k = calm ? 1 : span(y + vh * .8, t.top, t.top + t.h + vh * .35); t.path.style.strokeDashoffset = t.L * (1 - k); });
  if (!calm) {
    const r = athar.getBoundingClientRect(); morph(clamp(-r.top / (r.height - vh)));
    star.style.transform = `rotate(${star.parentElement.getBoundingClientRect().top * .12}deg)`;
  }
}
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });

// Coffee Corner: sketch, model, finished
const cmp = $('#compare'), range = $('input', cmp), [, s2, s3] = $$('img', cmp), edge = $('.edge', cmp), steps = $$('.steps button');
function wipe() {
  const v = +range.value, a = clamp(v / 50) * 100, b = clamp((v - 50) / 50) * 100;
  s2.style.clipPath = `inset(0 ${100 - a}% 0 0)`; s3.style.clipPath = `inset(0 ${100 - b}% 0 0)`;
  const e = v <= 50 ? a : b; edge.style.left = e + '%'; edge.style.opacity = e < 1 || e > 99 ? 0 : 1;
  steps.forEach(s => s.setAttribute('aria-pressed', Math.abs(s.dataset.v - v) < 4));
  range.setAttribute('aria-valuetext', T(v < 25 ? 'Sketch' : v < 75 ? 'White model' : 'Finished'));
}
let anim;
range.addEventListener('input', () => { cancelAnimationFrame(anim); wipe(); });
range.addEventListener('pointerdown', () => cancelAnimationFrame(anim));
steps.forEach(s => s.addEventListener('click', () => {
  const from = +range.value, to = +s.dataset.v, st = performance.now(), D = calm ? 1 : 900; cancelAnimationFrame(anim);
  (function go(n) { const t = clamp((n - st) / D); range.value = from + (to - from) * ease(t); wipe(); if (t < 1) anim = requestAnimationFrame(go); })(st);
}));
wipe();

// Drag to scroll, and sketches that swing on their thread
$$('[data-drag]').forEach(el => {
  let down = false, sx = 0, sl = 0, far = 0, v = 0, lx = 0;
  el.addEventListener('dragstart', e => e.preventDefault());
  el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; down = true; far = v = 0; sx = lx = e.clientX; sl = el.scrollLeft; });
  addEventListener('pointermove', e => { if (!down) return; far = Math.max(far, Math.abs(e.clientX - sx)); if (far > 5) el.classList.add('dragging'); el.scrollLeft = sl - (e.clientX - sx); v = e.clientX - lx; lx = e.clientX; });
  addEventListener('pointerup', () => { if (!down) return; down = false; el.classList.remove('dragging');
    if (!calm) (function glide() { if (down || Math.abs(v) < .5) return; el.scrollLeft -= v; v *= .94; requestAnimationFrame(glide); })(); });
  el.addEventListener('click', e => { if (far > 5) { e.stopPropagation(); e.preventDefault(); far = 0; } }, true);
});
const rope = $('.rope'), ropeIn = $('.rope-in'), hung = $$('figure', ropeIn);
function hang() {
  const pts = [[0, 40]];
  hung.forEach((f, i) => { const c = f.offsetLeft + f.offsetWidth / 2, n = hung[i + 1]; pts.push([c, 56]);
    if (n) pts.push([(f.offsetLeft + f.offsetWidth + n.offsetLeft) / 2, 47]); });
  pts.push([ropeIn.scrollWidth, 40]); $('.rope-line path').setAttribute('d', curve(pts));
}
let sway = 0, vsw = 0, rl = 0, swinging = false;
const tilt = hung.map((_, i) => [-1.6, 1.1, -.7, 1.8, -1.2, .6][i % 6]);
const place = () => hung.forEach((f, i) => f.style.transform = `rotate(${tilt[i] + sway * (.8 + (i % 3) * .2)}deg)`);
function swing() { vsw += -sway * .035 - vsw * .06; sway = clamp(sway + vsw, -13, 13); place(); if (Math.abs(sway) + Math.abs(vsw) > .03) requestAnimationFrame(swing); else swinging = false; }
rope.addEventListener('scroll', () => { const d = rope.scrollLeft - rl; rl = rope.scrollLeft; if (calm) return; vsw += clamp(d * .018, -.9, .9); if (!swinging) { swinging = true; requestAnimationFrame(swing); } }, { passive: true });
place();

// 3D models: pointer position picks the view
$$('.view').forEach(v => {
  const names = v.dataset.m === 'lounge' ? ['Top', 'Front', 'Bottom', 'Perspective'] : v.dataset.m === 'fan' ? ['Top', 'Front', 'Behind', 'Perspective'] : ['Top', 'Front', 'Left', 'Perspective'];
  v.innerHTML = `<div class="pane">${names.map((n, i) => `<img src="assets/cad-${v.dataset.m}-${i + 1}.webp" alt="">`).join('')}</div>
  <div class="view-bar"><span>${v.dataset.n}</span><div role="group">${names.map(n => `<button type="button">${n}</button>`).join('')}</div></div>`;
  const im = $$('img', v), bt = $$('button', v), show = k => { im.forEach((e, i) => e.classList.toggle('on', i === k)); bt.forEach((e, i) => e.setAttribute('aria-pressed', i === k)); };
  const label = () => { im.forEach((e, i) => e.alt = `${T(v.dataset.n)}, ${T(names[i]).toLowerCase()}`); $('.view-bar div', v).setAttribute('aria-label', T(v.dataset.n)); };
  label(); addEventListener('langchange', label);
  let pick = 3; show(3);
  const pane = $('.pane', v);
  pane.addEventListener('pointermove', e => { const b = pane.getBoundingClientRect(); show(clamp(Math.floor((e.clientX - b.left) / b.width * 4), 0, 3)); });
  pane.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(pick); });
  bt.forEach((b, i) => b.addEventListener('click', () => show(pick = i)));
});

// Image viewer: the photo itself grows into place
const box = $('#box'), big = $('img', box), cap = $('figcaption', box); let set = [], at = 0;
const morphTo = (before, change, after) => {
  if (!document.startViewTransition || calm) { change(); after && after(); return; }
  before && before(); const t = document.startViewTransition(change); t.finished.finally(() => after && after());
};
const fill = () => { const i = set[at]; big.src = i.currentSrc || i.src; big.alt = i.alt; cap.textContent = i.closest('figure').querySelector('figcaption').textContent; return big.decode().catch(() => {}); };
const clear = () => set.forEach(i => i.style.viewTransitionName = '');
function open(i) { morphTo(() => i.style.viewTransitionName = 'photo', async () => { clear(); await fill(); box.showModal(); $('[data-close]', box).focus(); }); }
function close() { const i = set[at]; morphTo(null, () => { box.close(); i.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }); i.style.viewTransitionName = 'photo'; }, () => { clear(); i.focus({ preventScroll: true }); }); }
const go = d => { at = (at + d + set.length) % set.length; fill(); };
$$('[data-gallery]').forEach(g => {
  const list = $$('figure img', g);
  list.forEach((i, k) => {
    i.tabIndex = 0; i.setAttribute('role', 'button');
    const run = () => { set = list; at = k; $$('[data-go]', box).forEach(b => b.hidden = list.length < 2); open(i); };
    i.addEventListener('click', run); i.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); } });
  });
});
$$('[data-go]', box).forEach(b => b.addEventListener('click', () => go(+b.dataset.go)));
$('[data-close]', box).addEventListener('click', close);
box.addEventListener('cancel', e => { e.preventDefault(); close(); });
box.addEventListener('click', e => { if (e.target.tagName === 'FIGURE') close(); });
box.addEventListener('keydown', e => { if (set.length > 1) { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); } });

// Copy email
$('#copy').addEventListener('click', async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText('feryeel88@gmail.com'); b.textContent = T('Email copied'); }
  catch { const r = document.createRange(); r.selectNodeContents($('.mail')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = T('Selected, press Ctrl+C'); }
  setTimeout(() => b.textContent = T('Copy email'), 2200);
});

// Start
const measure = () => { layThreads(); hang(); onScroll(); };
applyLang(); wipe();
if (calm) morph(1);
addEventListener('langchange', () => { wipe(); layout(false); measure(); });
(document.fonts ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]) : Promise.resolve()).then(() => { layout(true); measure(); });
addEventListener('load', measure);
let rw = innerWidth, rt;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (innerWidth !== rw || innerWidth > 760) { rw = innerWidth; layout(false); } measure(); }, 120); });
new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(measure, 120); }).observe(document.body);
})();
