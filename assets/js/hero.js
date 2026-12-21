/*
 * Homepage hero: two robot arms work on a living network around the name.
 *
 *   plant    the left arm takes a node from its tube and plants it; the node sends
 *            lines to its neighbours, and its first signal crosses the network
 *   prune    the right arm removes a node and returns it to its own tube
 *   pass     the left arm throws a node over the name and the right arm catches it.
 *            Variants: it bounces on the letters, it goes back and forth, or it is
 *            dropped and picked up from the floor
 *   twang    an arm pulls a node like a string and lets go
 *   greet    an arm waves at the visitor
 *   dance    both arms move in step
 *
 * Visitors can click an empty spot to ask for a node there, click a node to make
 * it fire, or move the pointer over nodes to excite them.
 *
 * All motion is timed in seconds, so it runs at the same speed on every screen.
 */
(function () {
  'use strict';

  var hero = document.getElementById('particles-js');
  var canvas = document.getElementById('neuro');
  if (!hero || !canvas) return;

  var ctx = canvas.getContext('2d');
  var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function wrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  /* Minimum-jerk profile: the speed curve that human reaching movements follow. */
  function minJerk(u) { u = clamp(u, 0, 1); return u * u * u * (10 + u * (6 * u - 15)); }
  function outCubic(u) { u = 1 - clamp(u, 0, 1); return 1 - u * u * u; }
  function outBack(u) { u = clamp(u, 0, 1) - 1; return 1 + u * u * (2.1 * u + 1.1); }

  /* ------------------------------------------------------------------ */
  /* Colours                                                             */
  /* ------------------------------------------------------------------ */
  var THEMES = {
    light: { ink: [17, 17, 17], bg: '#ffffff', rest: [[206, 206, 206], [182, 182, 182], [154, 154, 154]], node: [52, 52, 52], line: '40,40,40', detail: [122, 122, 122] },
    dark: { ink: [236, 239, 242], bg: '#121417', rest: [[52, 58, 65], [70, 78, 87], [94, 103, 113]], node: [178, 184, 191], line: '205,210,215', detail: [128, 137, 146] }
  };
  var C, INK, BG;
  function rgb(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
  function mix(a, b, t) { return rgb([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); }
  function readTheme() {
    C = document.documentElement.getAttribute('data-theme') === 'dark' ? THEMES.dark : THEMES.light;
    INK = rgb(C.ink); BG = C.bg;
  }

  /* ------------------------------------------------------------------ */
  /* World state                                                         */
  /* ------------------------------------------------------------------ */
  var W = 0, H = 0, DPR = 1;
  var S = 1;            // robot scale
  var N = 1;            // cell scale
  var GAP = 96;         // smallest distance between nodes
  var REACH = 165;      // nodes closer than this are joined by a line
  var T = 0;            // seconds since the start
  var holes = [];       // text areas that cells must not enter
  var text = null;      // union of the text areas
  var slots = [], cells = [], links = [], pulses = [], ripples = [], flights = [], loose = [], requests = [];
  var left, right, tubeIn, tubeOut;
  var hello = -99, waveId = 0, director = null;
  var pointer = { x: 0, y: 0, t: -99, fired: 0 };

  /* ------------------------------------------------------------------ */
  /* Layout                                                              */
  /* ------------------------------------------------------------------ */
  function measureText() {
    var o = hero.getBoundingClientRect(), out = [];
    function add(rects, px, py) {
      var b = null;
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i]; if (!r.width) continue;
        if (!b) b = { l: r.left, t: r.top, r: r.right, b: r.bottom };
        else { b.l = Math.min(b.l, r.left); b.t = Math.min(b.t, r.top); b.r = Math.max(b.r, r.right); b.b = Math.max(b.b, r.bottom); }
      }
      if (b) out.push({ l: b.l - o.left - px, t: b.t - o.top - py, r: b.r - o.left + px, b: b.b - o.top + py });
    }
    function textRects(sel) {
      var el = hero.querySelector(sel); if (!el) return [];
      var g = document.createRange(); g.selectNodeContents(el);
      return [g.getBoundingClientRect()];
    }
    function boxes(sel) { return Array.prototype.map.call(hero.querySelectorAll(sel), function (e) { return e.getBoundingClientRect(); }); }
    add(textRects('.site-title'), 16, 4);
    add(textRects('.site-description'), 14, 10);
    add(boxes('.header-icons a, .header-icons .icon'), 14, 8);
    add(boxes('.header-links .link'), 14, 8);
    holes = out;
    text = out.length ? {
      l: Math.min.apply(0, out.map(function (h) { return h.l; })), t: Math.min.apply(0, out.map(function (h) { return h.t; })),
      r: Math.max.apply(0, out.map(function (h) { return h.r; })), b: Math.max.apply(0, out.map(function (h) { return h.b; }))
    } : { l: W * .3, r: W * .7, t: H * .35, b: H * .6 };
    holes.push({ l: W / 2 - 34, r: W / 2 + 34, t: H - 78, b: H });   // the arrow at the bottom
  }
  function inHole(x, y, pad) {
    for (var i = 0; i < holes.length; i++) { var h = holes[i]; if (x > h.l - pad && x < h.r + pad && y > h.t - pad && y < h.b + pad) return true; }
    return false;
  }
  function free(x, y) {
    var side = tubeIn.x + tubeIn.hw + 30 * N;
    if (y < 30 * N || y > H - 34 * N || inHole(x, y, 17 * N)) return false;
    var lx = Math.min(x, W - x);
    if (lx < 24 * N) return false;
    if (lx < side && y < tubeIn.mouth + 70 * S) return false;
    if (Math.abs(lx - left.bx) < 74 * S && y > left.by - 62 * S) return false;
    if (lx > left.bx - 88 * S && lx < left.bx + left.floor + 12 * S && y > left.by + 36 * S) return false;
    return true;
  }
  function makeSlots() {
    slots = [];
    var miss = 0;
    while (miss < 900 && slots.length < 120) {
      var x = rnd(20, W - 20), y = rnd(20, H - 20), ok = free(x, y);
      for (var i = 0; ok && i < slots.length; i++) if (hyp(slots[i].x - x, slots[i].y - y) < GAP) ok = false;
      if (!ok) { miss++; continue; }
      miss = 0;
      slots.push({ x: x, y: y, cell: null });
    }
    slots.forEach(function (s) {
      s.zone = left.reaches(s) && s.x < W * .44 ? 'L' : right.reaches(s) && s.x > W * .56 ? 'R' : '';
    });
  }
  function layout() {
    var r = hero.getBoundingClientRect();
    W = r.width; H = r.height;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    S = clamp(Math.min(H / 945, W / 1500), .42, 1.35);
    N = clamp(S * 1.06, .62, 1.25);
    GAP = 100 * N; REACH = 172 * N;
    measureText();
    left = new Arm(false); right = new Arm(true);
    tubeIn = new Tube(false); tubeOut = new Tube(true);
    left.pose(); right.pose();
  }

  /* ------------------------------------------------------------------ */
  /* Neurons, drawn as units of an artificial network: a ring with a core */
  /* that fills with activity, and short straight branches like circuit   */
  /* lines. They float slowly around a home position.                     */
  /* ------------------------------------------------------------------ */
  var LOOSE = 5.6;      // radius of a node that is carried, thrown or in a tube
  function Cell(x, y, from) {
    this.hx = this.x = x; this.hy = this.y = y;
    this.r = rnd(5, 6.8) * N; this.spines = [];
    this.from = from || 0; this.size = this.from;     // drawn radius = r * size
    this.phase = [rnd(0, TAU), rnd(0, TAU)]; this.rate = [rnd(.35, .7), rnd(.35, .7)];
    this.sway = 0; this.hold = false;                 // a node holds still when a robot reaches for it
    this.ox = this.oy = this.vx = this.vy = 0;        // elastic offset from home, shared with its neighbours
    this.grab = null;                                 // the arm that is pulling this node
    this.links = []; this.state = 'grow'; this.wait = 0; this.age = 0;
    this.flash = 1; this.lastFire = -9; this.wave = 0; this.joined = false; this.slot = null; this.born = -99;
  }
  /* Short branches go where no line leaves the cell. */
  Cell.prototype.dress = function () {
    var used = mains(this).map(function (l) { var o = l.other(this); return Math.atan2(o.hy - this.hy, o.hx - this.hx); }, this);
    var want = clamp(6 - used.length, 1, 4);
    this.spines = [];
    for (var i = 0; i < 40 && this.spines.length < want; i++) {
      var a = rnd(0, TAU);
      if (used.some(function (u) { return Math.abs(wrap(u - a)) < .7; })) continue;
      used.push(a); this.spines.push({ a: a, l1: rnd(.75, 1.25), l2: rnd(.7, 1.25), turn: (Math.random() < .5 ? -1 : 1) * Math.PI / 4, fork: Math.random() < .45 });
    }
  };
  function grown(c) { return Math.min(1, c.age * 1.6) * (c.state === 'shrink' ? Math.max(0, 1 - c.t * 1.6) : 1); }
  /* One branch: straight out, then a 45 degree turn. `ends` draws only the round ends. */
  function branches(c, R, ends) {
    var v = grown(c), e = 1.75 * N * v;
    if (v <= .05) return;
    for (var i = 0; i < c.spines.length; i++) {
      var sp = c.spines[i], a = sp.a + Math.sin(T * .7 + sp.l1 * 9) * .05, d = R * (1 + sp.l1 * v), b = a + sp.turn, f = a - sp.turn;
      var x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d, x2 = x + Math.cos(b) * R * sp.l2 * v, y2 = y + Math.sin(b) * R * sp.l2 * v;
      var x3 = x + Math.cos(f) * R * .8 * v, y3 = y + Math.sin(f) * R * .8 * v;
      if (ends) {
        ctx.moveTo(x2 + e, y2); ctx.arc(x2, y2, e, 0, TAU);
        if (sp.fork) { ctx.moveTo(x3 + e, y3); ctx.arc(x3, y3, e, 0, TAU); }
      } else {
        ctx.moveTo(c.x + Math.cos(a) * R, c.y + Math.sin(a) * R); ctx.lineTo(x, y); ctx.lineTo(x2, y2);
        if (sp.fork) { ctx.moveTo(x, y); ctx.lineTo(x3, y3); }
      }
    }
  }
  function circle(x, y, R) { ctx.moveTo(x + R, y); ctx.arc(x, y, R, 0, TAU); }
  Cell.prototype.drift = function (dt) {
    this.sway += ((this.hold ? 0 : 1) - this.sway) * Math.min(1, dt * (this.hold ? 5 : .8));
    var a = 8 * N * this.sway;
    this.x = this.hx + this.ox + Math.sin(T * this.rate[0] + this.phase[0]) * a;
    this.y = this.hy + this.oy + Math.sin(T * this.rate[1] + this.phase[1]) * a;
  };
  /* The network is a spring mesh: a pull on one node moves the nodes around it. */
  function stepMesh(dt) {
    var i, j, c, l, o;
    for (i = 0; i < cells.length; i++) {
      c = cells[i];
      if (c.grab) { o = c.grab.fk(); c.ox = o.x - c.hx; c.oy = o.y - c.hy; c.vx = c.vy = 0; continue; }
      var ax = -62 * c.ox, ay = -62 * c.oy;
      for (j = 0; j < c.links.length; j++) {
        l = c.links[j]; if (!l.main || l.state !== 'live') continue;
        o = l.other(c); ax += 44 * (o.ox - c.ox); ay += 44 * (o.oy - c.oy);
      }
      c.vx += (ax - 3.6 * c.vx) * dt; c.vy += (ay - 3.6 * c.vy) * dt;
    }
    for (i = 0; i < cells.length; i++) { c = cells[i]; if (!c.grab) { c.ox += c.vx * dt; c.oy += c.vy * dt; } }
  }
  function kick(c, v) {                               // push the neighbours away (v > 0) or draw them in
    c.links.forEach(function (l) {
      var o = l.other(c), dx = o.x - c.x, dy = o.y - c.y, d = hyp(dx, dy) || 1, k = v * N * (1 - d / (REACH * 1.2));
      o.vx += dx / d * k; o.vy += dy / d * k;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Links: straight lines between close nodes. All of them are drawn;    */
  /* the `main` ones, which never cross, carry the signals.              */
  /* ------------------------------------------------------------------ */
  function Link(a, b) {
    this.a = a; this.b = b; this.s = 0;               // s: how much of the line is drawn, from 0 to 1
    this.state = 'grow'; this.wait = 0; this.heat = 0; this.main = false;
    this.weight = 1 + (Math.random() * 3 | 0);        // thickness class, like the weight of a connection
  }
  Link.prototype.other = function (c) { return c === this.a ? this.b : this.a; };
  Link.prototype.len = function () { return hyp(this.b.x - this.a.x, this.b.y - this.a.y) || 1; };
  /* A signal line stops just before the next cell, at a contact point. */
  Link.prototype.end = function () { return 1 - (this.b.r + 5.5 * N) / this.len(); };
  /* Adds the part of the line between fractions u0 and u1, counted from node c. */
  Link.prototype.trace = function (c, u0, u1) {
    var o = this.other(c);
    ctx.moveTo(lerp(c.x, o.x, u0), lerp(c.y, o.y, u0)); ctx.lineTo(lerp(c.x, o.x, u1), lerp(c.y, o.y, u1));
  };
  Link.prototype.drop = function () {
    var self = this;
    [this.a, this.b].forEach(function (c) { var i = c.links.indexOf(self); if (i >= 0) c.links.splice(i, 1); });
  };
  function mains(c) { return c.links.filter(function (l) { return l.main; }); }
  function clear(a, b) {                              // lines never run behind the text
    var n = Math.ceil(hyp(b.hx - a.hx, b.hy - a.hy) / 8);
    for (var i = 1; i < n; i++) if (inHole(lerp(a.hx, b.hx, i / n), lerp(a.hy, b.hy, i / n), 5)) return false;
    return true;
  }
  function crosses(a, b) {
    function side(p, q, k) { return (q.hx - p.hx) * (k.hy - p.hy) - (q.hy - p.hy) * (k.hx - p.hx); }
    for (var i = 0; i < links.length; i++) {
      var l = links[i]; if (!l.main || l.a === a || l.b === a || l.a === b || l.b === b) continue;
      if (side(a, b, l.a) * side(a, b, l.b) < 0 && side(l.a, l.b, a) * side(l.a, l.b, b) < 0) return true;
    }
    return false;
  }
  function crowded(c, o) {
    var a = Math.atan2(o.hy - c.hy, o.hx - c.hx);
    return mains(c).some(function (l) { var p = l.other(c); return Math.abs(wrap(Math.atan2(p.hy - c.hy, p.hx - c.hx) - a)) < .5; });
  }
  function join(a, b) {
    if (!clear(a, b)) return null;
    var l = new Link(a, b);
    l.main = mains(a).length < 5 && mains(b).length < 5 && !crowded(a, b) && !crowded(b, a) && !crosses(a, b);
    links.push(l); a.links.push(l); b.links.push(l); return l;
  }
  function apart(a, b) { return hyp(a.hx - b.hx, a.hy - b.hy); }
  function connect(c) {
    cells.filter(function (o) { return o !== c && o.state !== 'shrink' && apart(o, c) < REACH; })
      .sort(function (p, q) { return apart(p, c) - apart(q, c); })
      .forEach(function (o, i) { var l = join(c, o); if (l) l.wait = .3 + i * .07; });
    c.dress();
  }

  /* ------------------------------------------------------------------ */
  /* Spikes                                                              */
  /* ------------------------------------------------------------------ */
  function fire(c, id, hop, max) {
    c.flash = 1; c.lastFire = T; c.wave = id;
    ripples.push({ c: c, t: 0 });
    if (hop >= max) return;
    c.links.forEach(function (l) {
      if (!l.main || l.state !== 'live' || l.other(c).wave === id) return;
      pulses.push({ l: l, fwd: l.a === c, s: 0, id: id, hop: hop, max: max });
    });
  }
  function startWave(c, max) { if (c && c.state === 'live') fire(c, ++waveId, 0, max); }
  function stepSpikes(dt) {
    var v = 430 * N, i, p;
    for (i = pulses.length - 1; i >= 0; i--) {
      p = pulses[i]; p.s += v * dt;
      if (p.l.state !== 'live') { pulses.splice(i, 1); continue; }
      if (p.s < p.l.len()) continue;
      pulses.splice(i, 1); p.l.heat = 1;
      var c = p.fwd ? p.l.b : p.l.a;
      if (c.state === 'live' && c.wave !== p.id && T - c.lastFire > .45) fire(c, p.id, p.hop + 1, p.max);
    }
    /* Two signals that meet on one line cancel. */
    for (i = pulses.length - 1; i > 0; i--) for (var j = i - 1; j >= 0; j--) {
      if (pulses[i] && pulses[j].l === pulses[i].l && pulses[i].fwd !== pulses[j].fwd && pulses[i].s + pulses[j].s > pulses[i].l.len()) { pulses.splice(i, 1); pulses.splice(j, 1); i--; break; }
    }
    for (i = ripples.length - 1; i >= 0; i--) { ripples[i].t += dt; if (ripples[i].t > .7) ripples.splice(i, 1); }
  }
  function busy() { return pulses.length > 0; }

  /* ------------------------------------------------------------------ */
  /* Growing and pruning                                                 */
  /* ------------------------------------------------------------------ */
  function plant(x, y, slot) {
    var c = new Cell(x, y, 0);
    c.from = c.size = LOOSE * N / c.r;                 // it keeps its size at the moment the hand opens
    c.slot = slot || null; if (slot) slot.cell = c;
    c.born = T; cells.push(c); connect(c); kick(c, 130);
    return c;
  }
  /* Takes the lines of a node back. With `fade`, the node itself disappears too. */
  function prune(c, fade) {
    c.state = 'shrink'; c.from = c.size; c.t = 0; c.fade = !!fade;
    if (c.slot) { c.slot.cell = null; c.slot = null; }
    kick(c, -110);
    c.links.slice().forEach(function (l) { l.state = 'shrink'; l.keep = l.other(c); l.drop(); });
  }
  function remove(c) { var i = cells.indexOf(c); if (i >= 0) cells.splice(i, 1); }
  function stepCells(dt) {
    var i, c, l;
    stepMesh(dt);
    for (i = cells.length - 1; i >= 0; i--) {
      c = cells[i];
      c.flash *= Math.exp(-dt * 3); c.drift(dt);
      if (c.state === 'grow') {
        if (c.wait > 0) { c.wait -= dt; continue; }
        c.age += dt; c.size = lerp(c.from, 1, outBack(c.age / .5));
        if (c.age > .5) { c.size = 1; c.state = 'live'; }
      } else if (c.state === 'shrink') {
        c.t += dt; c.size = lerp(c.from, c.fade ? 0 : LOOSE * N / c.r, minJerk(c.t / .8));
        if (c.fade && c.t > .8) cells.splice(i, 1);
      } else if (!c.joined && c.links.every(function (k) { return k.state === 'live'; })) {
        c.joined = true; startWave(c, 99);       // the new node's first signal
      }
    }
    for (i = links.length - 1; i >= 0; i--) {
      l = links[i];
      l.heat *= Math.exp(-dt * 2.6);
      if (l.state === 'grow') {
        if (l.wait > 0) { l.wait -= dt; continue; }
        l.s += 250 * N * dt / l.len();
        if (l.s >= 1) { l.s = 1; l.state = 'live'; if (l.main) { l.heat = .8; l.b.flash = Math.max(l.b.flash, .45); } }
      } else if (l.state === 'shrink') {
        l.s -= 300 * N * dt / l.len(); if (l.s <= 0) links.splice(i, 1);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Loose cells: carried, thrown, or in a tube                          */
  /* ------------------------------------------------------------------ */
  function drawBud(x, y, vx, vy, trail) {
    var r = LOOSE * N, v = hyp(vx, vy), sq = clamp(v / 4200, 0, .32), i;
    if (trail) {
      ctx.strokeStyle = INK; ctx.lineCap = 'butt';
      for (i = 1; i < trail.length; i++) {
        var u = i / trail.length;
        ctx.globalAlpha = u * u * .45; ctx.lineWidth = r * 1.7 * u; ctx.beginPath();
        ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'round';
    }
    /* Its short branches trail behind it. */
    var ends = [];
    ctx.strokeStyle = ctx.fillStyle = INK; ctx.lineWidth = 1.25 * N; ctx.beginPath();
    for (i = 0; i < 5; i++) {
      var b = i * TAU / 5 + .4, bx = Math.cos(b) - vx / 650, by = Math.sin(b) - vy / 650, bl = hyp(bx, by) || 1, L = r * (.95 + .25 * (i % 2)) * clamp(bl, .8, 1.5);
      var ex = x + Math.cos(b) * r + bx / bl * L, ey = y + Math.sin(b) * r + by / bl * L;
      ctx.moveTo(x + Math.cos(b) * r, y + Math.sin(b) * r); ctx.lineTo(ex, ey); ends.push([ex, ey]);
    }
    ctx.stroke(); ctx.beginPath(); ends.forEach(function (p) { circle(p[0], p[1], 1.6 * N); }); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(vy, vx)); ctx.scale(1 + sq, 1 - sq * .7);
    ctx.lineWidth = 1.8 * N; ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, r * .45, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function ballistic(p0, p1, apex) {
    var G = 2.05 * H; apex = Math.min(apex, p0.y - 2, p1.y - 2);
    var vy = -Math.sqrt(2 * G * (p0.y - apex)), t = -vy / G + Math.sqrt(2 * (p1.y - apex) / G);
    return { vx: (p1.x - p0.x) / t, vy: vy, g: G, time: t };
  }
  /* A throw is a list of stops. Between two stops the node follows a ballistic curve. */
  function launch(p0, stops) {
    var f = { x: p0.x, y: p0.y, vx: 0, vy: 0, t: 0, i: 0, legs: [], total: 0, trail: [], done: false }, p = p0;
    stops.forEach(function (st) {
      var b = ballistic(p, st.p, st.apex);
      f.legs.push({ p0: p, p1: st.p, b: b, hit: st.hit }); f.total += b.time; f.last = b; p = st.p;
    });
    flights.push(f); left.focus = right.focus = f;
    return f;
  }
  function stepFlights(dt) {
    for (var i = flights.length - 1; i >= 0; i--) {
      var f = flights[i], g = f.legs[f.i]; f.t += dt;
      while (g && f.t >= g.b.time) {
        f.t -= g.b.time; f.i++; f.x = g.p1.x; f.y = g.p1.y;
        if (g.hit) g.hit(f);
        g = f.legs[f.i];
      }
      if (!g) { f.done = true; flights.splice(i, 1); continue; }
      f.x = g.p0.x + g.b.vx * f.t; f.vy = g.b.vy + g.b.g * f.t; f.vx = g.b.vx;
      f.y = g.p0.y + g.b.vy * f.t + .5 * g.b.g * f.t * f.t;
      f.trail.push([f.x, f.y]); if (f.trail.length > 12) f.trail.shift();
    }
  }
  function thud(p) { ripples.push({ c: { x: p.x, y: p.y, r: 2 * N }, t: .12 }); }

  /* The letters of the name are solid: a node can bounce on them, and they give a little. */
  function letters() {
    var el = hero.querySelector('.site-title'), n = el && el.firstChild;
    if (!n || n.nodeType !== 3 || el.childNodes.length > 1) return [];
    var cs = getComputedStyle(el), m = document.createElement('canvas').getContext('2d'), o = canvas.getBoundingClientRect();
    m.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var out = [], q = document.createRange(), line = null;
    for (var i = 0; i < n.length; i++) {
      var ch = n.data.charAt(i); if (!ch.trim()) continue;
      q.setStart(n, i); q.setEnd(n, i + 1);
      var b = q.getBoundingClientRect(), t = m.measureText(ch);
      if (line === null) line = b.top; if (Math.abs(b.top - line) > 5) break;      // first line only
      out.push({ i: i, x: (b.left + b.right) / 2 - o.left, y: b.top - o.top + (t.fontBoundingBoxAscent || b.height * .8) - t.actualBoundingBoxAscent - LOOSE * N });
    }
    return out;
  }
  function press(i) {
    var el = hero.querySelector('.site-title'), n = el.firstChild;
    if (!n || n.nodeType !== 3 || el.childNodes.length > 1 || !el.animate) return;
    var mid = n.splitText(i); mid.splitText(1);
    var sp = document.createElement('span'); sp.style.position = 'relative';
    el.replaceChild(sp, mid); sp.appendChild(mid);
    sp.animate([{ top: '0' }, { top: '.075em', offset: .22 }, { top: '-.03em', offset: .55 }, { top: '0' }], { duration: 400, easing: 'ease-out' })
      .onfinish = function () { el.replaceChild(mid, sp); el.normalize(); };
  }

  /* ------------------------------------------------------------------ */
  /* Glass tubes                                                         */
  /* ------------------------------------------------------------------ */
  function Tube(out) {
    var a = out ? right : left;
    this.out = out; this.hw = 10.5 * N; this.gap = 15.5 * N;
    this.lx = Math.max(this.hw + 5, Math.min(a.bx - a.reach * .14, text.l + 4 - this.hw));   // beside the text on phones
    this.x = out ? W - this.lx : this.lx;
    this.mouth = a.by - a.reach * .965;
    this.q = []; this.drop = 0; this.kick = 0;
    if (!out) for (var i = 0; this.rest(i) > -30 * N; i++) this.q.push({ y: this.rest(i), v: 0, wait: 0, o: rnd(-1.6, 1.6) * N });
  }
  Tube.prototype.rest = function (i) { return this.mouth - 9 * N - i * this.gap; };
  Tube.prototype.take = function () {
    var b = this.q.shift(), self = this;
    this.q.forEach(function (c, i) { c.wait = .16 + i * .018; });
    this.q.push({ y: -40 * N, v: 0, wait: .5, o: rnd(-1.6, 1.6) * N });
    self.kick = 1; return b;
  };
  Tube.prototype.send = function (y) { this.q.push({ y: y, v: -60, o: 0 }); this.kick = 1; };
  Tube.prototype.step = function (dt) {
    this.kick *= Math.exp(-dt * 7);
    for (var i = this.q.length - 1; i >= 0; i--) {
      var c = this.q[i];
      if (this.out) { c.v -= 1900 * S * dt; c.y += c.v * dt; if (c.y < -40) this.q.splice(i, 1); continue; }
      if (c.wait > 0) { c.wait -= dt; continue; }
      var to = this.rest(i);
      if (c.y < to || c.v < 0) { c.v += 900 * N * dt; c.y += c.v * dt; if (c.y >= to) { c.y = to; c.v = c.v > 55 ? -c.v * .28 : 0; } }
    }
  };
  Tube.prototype.draw = function () {
    var x = this.x + Math.sin(T * 70) * this.kick * 1.3 * S, hw = this.hw, oy = this.drop, m = this.mouth + oy;
    ctx.save(); ctx.beginPath(); ctx.rect(x - hw, -5, hw * 2, m + 5); ctx.clip();
    ctx.fillStyle = BG; ctx.fillRect(x - hw, -5, hw * 2, m + 5);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5 * N;
    for (var i = 0; i < this.q.length; i++) {
      var c = this.q[i], st = clamp(Math.abs(c.v) / 1500, 0, .9);
      ctx.fillStyle = BG; ctx.beginPath(); ctx.ellipse(x + c.o, c.y + oy, 5 * N * (1 - st * .3), 5 * N * (1 + st), 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + c.o, c.y + oy, 2.2 * N, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineCap = 'butt'; ctx.lineWidth = Math.max(1.5, 2.3 * S);
    ctx.beginPath(); ctx.moveTo(x - hw, -5); ctx.lineTo(x - hw, m); ctx.moveTo(x + hw, -5); ctx.lineTo(x + hw, m); ctx.stroke();
    ctx.strokeStyle = rgb(C.rest[1]); ctx.lineWidth = Math.max(1, 1.4 * S);
    ctx.beginPath(); ctx.moveTo(x - hw * .55, 0); ctx.lineTo(x - hw * .55, m - 14 * S); ctx.stroke();
    var fw = hw + 5 * S + this.kick * 2.5 * S, fh = 9 * S;
    ctx.fillStyle = BG; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, 2.3 * S);
    box(x - fw, m - fh * .5, fw * 2, fh, fh * .4); ctx.fill(); ctx.stroke();
  };
  function box(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /* ------------------------------------------------------------------ */
  /* Robot arms. The right arm is the left arm in mirrored coordinates.  */
  /* Joint angles are absolute: upper arm, forearm, hand.                */
  /* ------------------------------------------------------------------ */
  function Arm(mirror) {
    this.m = mirror;
    this.L1 = 262 * S; this.L2 = 226 * S; this.hand = 52 * S; this.reach = this.L1 + this.L2;
    this.bx = Math.max(this.reach * .39 + 8, Math.min(W * .125, this.reach * .5 + W * .02));
    this.by = H - Math.max(76 * S + 18, H * (W < 760 ? .085 : .135));
    this.q = [-1.9, -.4, .3]; this.o = [0, 0, 0]; this.ov = [0, 0, 0];
    this.grip = 1; this.held = null; this.job = null; this.speed = 1; this.calm = 0; this.focus = null;
    this.px = 0; this.py = 0; this.vx = 0; this.vy = 0;
    this.floor = Math.max(78 * S, Math.min(205 * S, W / 2 - this.bx - 52 * N));    // length of the floor on the inner side
    this.floorY = this.by + 60 * S;
    this.cable = null;
  }
  Arm.prototype.lx = function (x) { return this.m ? W - x : x; };
  /* Where the hand rests, and the pose it starts from. */
  Arm.prototype.pose = function () {
    var y = this.by - this.reach * .56, x = this.bx + this.reach * .4;
    if (text.l < this.bx + 60 * S) y = clamp(y, text.b + 30 * S, this.by - this.reach * .22);   // narrow screen: work below the text
    else if (y > text.t - 30 && y < text.b + 30) x = Math.max(Math.min(x, text.l - 26 * S), this.bx + this.reach * .12);
    this.home = { x: this.lx(x), y: y };
    this.homeQ = this.ik(this.home, -.25);
    this.release = this.within({ x: this.lx(Math.min(this.bx + this.reach * .5, text.l - 44 * S)), y: Math.max(this.by - this.reach * .66, 90 * S) }, .8);
    if (text.l < this.bx + 60 * S) this.release = this.within({ x: this.lx(this.bx + this.reach * .3), y: Math.max(text.b + 46 * S, this.by - this.reach * .66) }, .8);
    this.q = this.homeQ.slice();
  };
  Arm.prototype.within = function (p, k) {
    var x = this.lx(p.x), dx = x - this.bx, dy = p.y - this.by, d = hyp(dx, dy), m = this.reach * k + (k < 1 ? 0 : this.hand);
    if (d <= m) return p;
    return { x: this.lx(this.bx + dx / d * m), y: this.by + dy / d * m };
  };
  Arm.prototype.reaches = function (p) {
    var d = hyp(this.lx(p.x) - this.bx, p.y - this.by);
    if (d < this.reach * .36 || d > this.reach * .97) return false;
    if (p.y > this.by - 6 * S || this.lx(p.x) < this.bx - 30 * S) return false;   // not into the floor, not behind the base
    var q = this.ik(p, this.approach(p));                       // keep the elbow on the screen
    return this.bx + Math.cos(q[0]) * this.L1 > 14 * S;
  };
  Arm.prototype.ik = function (p, phi) {
    var x = this.lx(p.x) - Math.cos(phi) * this.hand - this.bx, y = p.y - Math.sin(phi) * this.hand - this.by;
    var d = clamp(hyp(x, y), Math.abs(this.L1 - this.L2) + 12 * S, this.reach - 1.5 * S), a = Math.atan2(y, x);
    var c = clamp((this.L1 * this.L1 + d * d - this.L2 * this.L2) / (2 * this.L1 * d), -1, 1);
    var q1 = a - Math.acos(c), ex = Math.cos(q1) * this.L1, ey = Math.sin(q1) * this.L1;
    return [q1, Math.atan2(Math.sin(a) * d - ey, Math.cos(a) * d - ex), phi];
  };
  Arm.prototype.fk = function () {
    var q = this.q, o = this.o, b = this.calm * .011;
    var a = q[0] + o[0] + Math.sin(T * .9 + (this.m ? 2 : 0)) * b, e = q[1] + o[1] + Math.sin(T * 1.15 + 1) * b * 1.4, h = q[2] + o[2] + Math.sin(T * 1.4) * b * 2;
    var ex = this.bx + Math.cos(a) * this.L1, ey = this.by + Math.sin(a) * this.L1;
    var wx = ex + Math.cos(e) * this.L2, wy = ey + Math.sin(e) * this.L2;
    return { a: a, e: e, h: h, ex: ex, ey: ey, wx: wx, wy: wy, x: this.lx(wx + Math.cos(h) * this.hand), y: wy + Math.sin(h) * this.hand };
  };
  Arm.prototype.angleTo = function (p) {
    var k = this.fk(); return Math.atan2(p.y - k.wy, this.lx(p.x) - k.wx);
  };
  /* Comfortable hand direction for reaching a point on the ground side. */
  Arm.prototype.approach = function (p) {
    var a = Math.atan2(p.y - this.by, this.lx(p.x) - this.bx);
    return clamp(a + .62, -1.25, .95);
  };
  Arm.prototype.nudge = function (a, b, c) { this.ov[0] += a; this.ov[1] += b; this.ov[2] += c; };
  Arm.prototype.step = function (dt) {
    if (this.job) {
      var want = requests.length ? 1.5 : 1; this.speed += (want - this.speed) * Math.min(1, dt * 4);
      if (this.job.next(dt * this.speed).done) this.job = null;
    }
    this.calm += ((this.job ? 0 : 1) - this.calm) * Math.min(1, dt * 3);
    for (var i = 0; i < 3; i++) {     // follow-through after a throw, a catch or a stop
      this.ov[i] += (-(i === 2 ? 210 : 150) * this.o[i] - (i === 2 ? 13 : 14) * this.ov[i]) * dt;
      this.o[i] += this.ov[i] * dt;
    }
    if (!this.job) {                  // idle: the hand looks at whatever is happening
      var look = T - pointer.t < 3.5 ? pointer : this.focus, to = this.homeQ[2];
      if (look && !(look.done)) to = this.homeQ[2] + clamp(wrap(this.angleTo(look) - this.homeQ[2]), -1.15, 1.15);
      this.q[2] += wrap(to - this.q[2]) * (1 - Math.exp(-dt * 5));
    }
    var k = this.fk();
    this.vx = lerp(this.vx, (k.x - this.px) / dt, .35); this.vy = lerp(this.vy, (k.y - this.py) / dt, .35);
    this.px = k.x; this.py = k.y;
    /* The cable is a loose weight on a spring: it lags behind the elbow, then swings. */
    var w = this.cable || (this.cable = { x: k.ex, y: k.ey, vx: 0, vy: 0, ex: k.ex, ey: k.ey }), m = 34 * S;
    var evx = (k.ex - w.ex) / dt, evy = (k.ey - w.ey) / dt;
    w.vx += (190 * (k.ex - w.x) - 5.5 * (w.vx - evx)) * dt; w.vy += (190 * (k.ey - w.y) - 5.5 * (w.vy - evy)) * dt;
    w.x += w.vx * dt; w.y += w.vy * dt; w.ex = k.ex; w.ey = k.ey;
    w.x = clamp(w.x, k.ex - m, k.ex + m); w.y = clamp(w.y, k.ey - m, k.ey + m);
    if (this.held) {
      var u = this.held.u = Math.min(1, (this.held.u || 0) + dt * 7);
      this.held.x = lerp(this.held.x, k.x, u); this.held.y = lerp(this.held.y, k.y, u);
    }
  };

  /* ---- Drawing ---- */
  function weight(w) { ctx.lineWidth = Math.max(w < 1.7 ? .8 : 1.4, w * S); }
  function seg(x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  function ring(x, y, r, filled) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); if (filled) ctx.fill(); ctx.stroke(); }
  function dot(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  /* A point on a link: `along` from its joint, `side` toward the outside of the elbow. */
  function on(x, y, a, along, side) { return [x + Math.cos(a) * along + Math.sin(a) * side, y + Math.sin(a) * along - Math.cos(a) * side]; }
  function limb(x0, y0, r0, x1, y1, r1) {
    var a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a), ny = Math.cos(a), h = Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x0 + nx * r0, y0 + ny * r0); ctx.lineTo(x1 + nx * r1, y1 + ny * r1); ctx.arc(x1, y1, r1, a + h, a - h, true);
    ctx.lineTo(x0 - nx * r0, y0 - ny * r0); ctx.arc(x0, y0, r0, a - h, a + h, true); ctx.closePath();
    ctx.fillStyle = BG; ctx.strokeStyle = INK; weight(2.4); ctx.fill(); ctx.stroke();
  }
  function joint(x, y, r, a, bolts) {
    ctx.fillStyle = BG; ctx.strokeStyle = INK; weight(2.4); ring(x, y, r, true);
    ctx.strokeStyle = rgb(C.detail); weight(1.2); ring(x, y, r * .52);
    ctx.fillStyle = INK;
    for (var i = 0; i < bolts; i++) dot(x + Math.cos(a + i * TAU / bolts) * r * .76, y + Math.sin(a + i * TAU / bolts) * r * .76, Math.max(.9, 1.7 * S));
    dot(x, y, r * .32);
    ctx.strokeStyle = BG; weight(1.5); seg(x - Math.cos(a) * r * .2, y - Math.sin(a) * r * .2, x + Math.cos(a) * r * .2, y + Math.sin(a) * r * .2);
  }
  /* Linear actuator: a cylinder and a rod that slides out of it. */
  function piston(p, q, len, w) {
    var d = hyp(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]), n = Math.min(len, d - 6 * S);
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a);
    ctx.fillStyle = BG; ctx.strokeStyle = INK; weight(1.8);
    box(n - 4 * S, -w * .36, Math.max(4 * S, d - n + 4 * S), w * .72, 1); ctx.fill(); ctx.stroke();
    box(0, -w, n, w * 2, 2 * S); ctx.fill(); ctx.stroke();
    box(n - 7 * S, -w * 1.22, 7 * S, w * 2.44, 1.5 * S); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = rgb(C.detail); weight(1.1); seg(9 * S, -w * .35, n - 12 * S, -w * .35);
    ctx.restore();
    ctx.fillStyle = BG; ctx.strokeStyle = INK; weight(1.8); ring(p[0], p[1], w * .92, true); ring(q[0], q[1], w * .8, true);
    ctx.fillStyle = INK; dot(p[0], p[1], w * .32); dot(q[0], q[1], w * .3);
  }
  function spring(p, q, coils, w) {
    var d = hyp(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]), e = 9 * S, i;
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a); ctx.strokeStyle = INK; weight(1.5);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(e, 0);
    for (i = 0; i < coils * 2; i++) ctx.lineTo(e + (d - 2 * e) * (i + .5) / (coils * 2), i % 2 ? w : -w);
    ctx.lineTo(d - e, 0); ctx.lineTo(d, 0); ctx.stroke(); ctx.restore();
    ctx.fillStyle = BG; weight(1.8); ring(p[0], p[1], 3.6 * S, true); ring(q[0], q[1], 3.6 * S, true);
  }
  Arm.prototype.draw = function () {
    var k = this.fk(), x = this.bx, y = this.by, s = S, i, j, fine = S > .55, D = rgb(C.detail);
    ctx.save();
    if (this.m) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    /* Floor, drawn the way a mechanics textbook marks fixed ground, and the power line. */
    var fy = this.floorY, fw = 78 * s;
    ctx.strokeStyle = INK; weight(2.4); seg(x - fw, fy, x + this.floor, fy);
    weight(1.2); ctx.beginPath();
    for (i = -5; i * 12.6 * s <= this.floor; i++) { ctx.moveTo(x + i * 12.6 * s, fy + 2 * s); ctx.lineTo(x + i * 12.6 * s - 9 * s, fy + 12 * s); }
    ctx.stroke();
    weight(2); ctx.beginPath(); ctx.moveTo(x - 46 * s, fy - 15 * s); ctx.bezierCurveTo(x - 78 * s, fy - 17 * s, x - 66 * s, fy + 3 * s, x - 100 * s, fy + 3 * s);
    ctx.bezierCurveTo(x - 130 * s, fy + 3 * s, x - 140 * s, fy - 5 * s, Math.min(-12, x - 200 * s), fy + 2 * s); ctx.stroke();

    /* Control box with its own cable */
    if (fine && this.floor > 180 * s) {
      var cx = x + 74 * s;
      ctx.beginPath(); ctx.moveTo(x + 42 * s, fy - 18 * s); ctx.bezierCurveTo(x + 56 * s, fy - 34 * s, x + 58 * s, fy - 6 * s, cx, fy - 13 * s); weight(1.8); ctx.stroke();
      ctx.fillStyle = BG; weight(2); box(cx, fy - 31 * s, 40 * s, 31 * s, 3 * s); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = D; weight(1.2); for (i = 0; i < 3; i++) seg(cx + 7 * s, fy - (9 + i * 5) * s, cx + 22 * s, fy - (9 + i * 5) * s);
      ctx.strokeStyle = INK; ctx.fillStyle = this.job && T * 2.4 % 1 < .5 ? INK : BG; weight(1.4); ring(cx + 31 * s, fy - 21 * s, 3 * s, true);
      ctx.fillStyle = this.held ? INK : BG; ring(cx + 31 * s, fy - 11 * s, 3 * s, true);
    }

    /* Angle scale behind the shoulder */
    if (fine) {
      ctx.strokeStyle = D; ctx.beginPath(); weight(1.1);
      for (i = 0; i <= 16; i++) { var t = -Math.PI * (.05 + .9 * i / 16), r0 = 30 * s, r1 = (i % 4 ? 34 : 38) * s; ctx.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0); ctx.lineTo(x + Math.cos(t) * r1, y + Math.sin(t) * r1); }
      ctx.stroke();
    }

    /* Base */
    ctx.fillStyle = BG; ctx.strokeStyle = INK; weight(2.4);
    ctx.beginPath(); ctx.moveTo(x - 25 * s, y); ctx.lineTo(x + 25 * s, y); ctx.lineTo(x + 41 * s, fy - 9 * s); ctx.lineTo(x - 41 * s, fy - 9 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    box(x - 50 * s, fy - 9 * s, 100 * s, 9 * s, 2 * s); ctx.fill(); ctx.stroke();
    if (fine) {
      ctx.strokeStyle = D; weight(1.2); seg(x - 13 * s, y + 24 * s, x - 21 * s, fy - 12 * s); seg(x, y + 26 * s, x, fy - 12 * s); seg(x + 13 * s, y + 24 * s, x + 21 * s, fy - 12 * s);
      ctx.fillStyle = INK; [-43, -30, 30, 43].forEach(function (b) { dot(x + b * s, fy - 4.5 * s, 1.6 * s); });
    }

    /* Upper arm with lightening holes */
    limb(x, y, 19.5 * s, k.ex, k.ey, 14 * s);
    ctx.strokeStyle = D; weight(1.3);
    for (i = 0; i < 4; i++) { var h0 = on(x, y, k.a, (.27 + i * .15) * this.L1, 0), hr = (8.6 - i * .9) * s; ring(h0[0], h0[1], hr); if (fine) { weight(1); ring(h0[0], h0[1], hr * .62); weight(1.3); } }

    /* Forearm with a drive belt that turns the wrist */
    limb(k.ex, k.ey, 13.5 * s, k.wx, k.wy, 8.5 * s);
    if (fine) {
      ctx.save(); ctx.translate(k.ex, k.ey); ctx.rotate(k.e); ctx.strokeStyle = D; weight(1.5); ctx.lineCap = 'butt'; ctx.setLineDash([4.4 * s, 3.4 * s]);
      ctx.lineDashOffset = -k.h * 24 * s; seg(17 * s, -5.6 * s, this.L2 - 11 * s, -4 * s); ctx.lineDashOffset = k.h * 24 * s; seg(17 * s, 5.6 * s, this.L2 - 11 * s, 4 * s);
      ctx.setLineDash([]); ctx.restore(); ctx.lineCap = 'round';
    }

    /* Counterweight spring and elbow actuator, on the inside of the elbow */
    spring([x + 33 * s, y + 28 * s], on(x, y, k.a, this.L1 * .33, -11 * s), fine ? 9 : 6, 6 * s);
    piston(on(x, y, k.a, this.L1 * .47, -9 * s), on(k.ex, k.ey, k.e, this.L2 * .39, -6 * s), 62 * s, 5.4 * s);

    /* Cable bundle: base, shoulder, elbow, wrist. The loops swing (see `cable` in step). */
    var bend = Math.min(2.4, Math.abs(wrap(k.e - k.a))), sw = this.cable || { x: k.ex, y: k.ey }, dx = sw.x - k.ex, dy = sw.y - k.ey;
    function pull(p, a, len, q, b, len2, ox, oy) {
      ctx.moveTo(p[0], p[1]);
      ctx.bezierCurveTo(p[0] + Math.cos(a) * len + ox, p[1] + Math.sin(a) * len + oy, q[0] + Math.cos(b) * len2 + ox, q[1] + Math.sin(b) * len2 + oy, q[0], q[1]);
    }
    ctx.strokeStyle = INK;
    for (j = 0; j < (fine ? 3 : 2); j++) {
      var o = (j - 1) * 3.2 * s, g = [1.05, 1.5, 2][j], sl = (24 + 11 * bend) * s * [.8, 1.08, 1.4][j];
      var u0 = on(x, y, k.a, this.L1 * .25, 23.5 * s + o), u1 = on(x, y, k.a, this.L1 * .73, 20 * s + o), f0 = on(k.ex, k.ey, k.e, this.L2 * .28, 17.5 * s + o), f1 = on(k.ex, k.ey, k.e, this.L2 * .8, 14 * s + o * .8), w0 = on(k.wx, k.wy, k.h, this.hand * .2, 11 * s + o * .5);
      weight([2.4, 1.3, 1.3][j]); ctx.beginPath();
      pull([x - (31 + j * 3) * s, y + (40 - j * 6) * s], Math.PI + .35, 34 * s, u0, k.a + Math.PI, 38 * s, dx * .25, dy * .25);
      ctx.lineTo(u1[0], u1[1]);
      pull(u1, k.a - .75, sl, f0, k.e + Math.PI + .75, sl, dx * g, dy * g);
      ctx.lineTo(f1[0], f1[1]);
      pull(f1, k.e - .5, (17 + j * 5) * s, w0, k.h - Math.PI * .62, (15 + j * 5) * s, dx * g * .3, dy * g * .3);
      ctx.stroke();
    }
    /* Clamps that hold the bundle */
    ctx.fillStyle = BG; weight(1.6);
    var L1 = this.L1, L2 = this.L2;
    [[x, y, k.a, L1 * .25, 23.5], [x, y, k.a, L1 * .49, 21.7], [x, y, k.a, L1 * .73, 20], [k.ex, k.ey, k.e, L2 * .28, 17.5], [k.ex, k.ey, k.e, L2 * .54, 15.7], [k.ex, k.ey, k.e, L2 * .8, 14]].forEach(function (c) {
      var q = on(c[0], c[1], c[2], c[3], c[4] * s);
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(c[2]); box(-3.2 * s, -6.4 * s, 6.4 * s, 12 * s, 1.6 * s); ctx.fill(); ctx.stroke(); ctx.restore();
    });

    joint(x, y, 25 * s, k.a, 8); joint(k.ex, k.ey, 18 * s, k.e, 6);

    /* Hand: two fingers on parallel bars, pushed by one rod */
    ctx.translate(k.wx, k.wy); ctx.rotate(k.h);
    var H = this.hand, op = lerp(5.9 * N, 14.5 * N, this.grip);
    ctx.fillStyle = BG; ctx.strokeStyle = INK;
    for (i = -1; i <= 1; i += 2) {
      weight(2.6); seg(H * .33, i * 4 * s, H * .64, i * (op + 4.5 * s)); seg(H * .33, i * 10 * s, H * .64, i * (op + 10 * s));
      ctx.beginPath(); ctx.moveTo(H * .56, i * (op + 2.4 * s)); ctx.lineTo(H * .56, i * (op + 12 * s)); ctx.lineTo(H * .86, i * (op + 11 * s)); ctx.lineTo(H * 1.2, i * (op + 5 * s)); ctx.lineTo(H * 1.2, i * op); ctx.lineTo(H * .84, i * op); ctx.closePath();
      weight(1.9); ctx.fill(); ctx.stroke();
      weight(3.2); seg(H * .88, i * (op + 1.2 * s), H * 1.17, i * (op + 1.2 * s));            // rubber pad
      ctx.fillStyle = INK; dot(H * .64, i * (op + 5.6 * s), 1.6 * s); dot(H * .64, i * (op + 9.8 * s), 1.6 * s); ctx.fillStyle = BG;
    }
    var rod = H * lerp(.56, .44, this.grip); weight(2.2); seg(H * .36, 0, rod, 0); weight(1.6); seg(rod, -4.5 * s, rod, 4.5 * s);
    weight(2.2); box(H * .1, -13 * s, H * .27, 26 * s, 3.5 * s); ctx.fill(); ctx.stroke();
    if (fine) { ctx.strokeStyle = D; weight(1.1); for (i = -1; i <= 1; i++) seg(H * .24, i * 6 * s, H * .32, i * 6 * s); }
    joint(0, 0, 11 * s, -k.h + k.h * 2, 4);
    ctx.restore();
  };

  /* ------------------------------------------------------------------ */
  /* Movements, written as generators: each `yield` waits for one frame  */
  /* and gives back the time that passed.                                */
  /* ------------------------------------------------------------------ */
  function* wait(s) { while (s > 0) s -= yield; }
  /* Each job gets one of these styles, so the same task never looks quite the same. */
  var STYLES = {
    smooth: { lag: [0, .05, .13], pace: 1 },
    whip: { lag: [0, .15, .3], pace: 1.15 },              // the shoulder starts, the hand arrives last
    reach: { lag: [.2, .09, 0], pace: 1.08 },             // the hand leads and pulls the body along
    eager: { lag: [0, .04, .08], pace: .86, back: .12 },  // a small step back, then fast
    robot: { lag: [0, 0, 0], pace: 1.3, steps: 3 }        // stop and go, like an old machine
  };
  var MIX = ['smooth', 'smooth', 'smooth', 'whip', 'whip', 'reach', 'reach', 'eager', 'eager', 'robot'];
  function profile(u, st) {
    if (st.steps) { var n = Math.min(st.steps - 1, Math.floor(clamp(u, 0, 1) * st.steps)); return (n + minJerk((u * st.steps - n) / .78)) / st.steps; }
    var v = minJerk(u);
    if (st.back && u > 0 && u < .42) v -= st.back * Math.pow(Math.sin(Math.PI * u / .42), 2);
    return v;
  }
  function* move(arm, to, dur, o) {
    o = o || {};
    var free = !dur, st = free && !o.plain ? STYLES[arm.style || 'smooth'] : STYLES.smooth;
    var q0 = arm.q.slice(), d = to.map(function (v, i) { return wrap(v - q0[i]); }), t = 0;
    var span = Math.max(Math.abs(d[0]) * arm.reach, Math.abs(d[1]) * arm.L2);
    if (free) dur = clamp(.46 + span / (950 * S), .5, 1.35) * rnd(.94, 1.08) * st.pace;
    var swing = d[1] * .16, flick = clamp(d[2] * .3 + d[0] * .25, -.7, .7);
    if (o.turn) d = d.map(function (v, i) { return v + o.turn[i]; });
    else if (free && !o.plain && !st.steps && dur > .75 && Math.random() < .2) { d[2] += Math.random() < .5 ? TAU : -TAU; dur *= 1.15; }   // a full turn of the wrist
    var most = Math.max(st.lag[0], st.lag[1], st.lag[2]);
    while (t < dur) {
      t += yield;
      for (var i = 0; i < 3; i++) arm.q[i] = q0[i] + d[i] * profile((t / dur - st.lag[i]) / (1 - most), st);
      if (o.grip !== undefined) arm.grip = lerp(arm.grip, o.grip, Math.min(1, t / dur));
    }
    if (dur > .55) arm.nudge(0, swing, flick);
  }
  /* Can the arm hold its hand at p in direction phi, with the elbow on the screen? */
  function canPose(arm, p, phi) {
    var x = arm.lx(p.x) - Math.cos(phi) * arm.hand - arm.bx, y = p.y - Math.sin(phi) * arm.hand - arm.by, d = hyp(x, y);
    return d > Math.abs(arm.L1 - arm.L2) + 40 * S && d < arm.reach - 3 * S && arm.bx + Math.cos(arm.ik(p, phi)[0]) * arm.L1 > 14 * S && p.y < arm.floorY;
  }
  /* A place given as fractions of the reach, moved out of the way of the text. */
  function spot(arm, fx, fy) {
    var x = arm.bx + arm.reach * fx, y = arm.by - arm.reach * fy;
    if (text.l < arm.bx + 60 * S) y = Math.max(y, text.b + 26 * S);
    else if (y > text.t - 30 * S && y < text.b + 30 * S) x = Math.min(x, text.l - 34 * S);
    return { x: arm.lx(x), y: y };
  }
  function* grip(arm, to, dur) { var g = arm.grip, t = 0; while (t < dur) { t += yield; arm.grip = lerp(g, to, minJerk(t / dur)); } }

  function* goHome(arm) { yield* move(arm, arm.homeQ, 0, { grip: .75 }); }
  function* takeFromTube(arm) {
    var t = tubeIn, up = -Math.PI / 2;
    if (Math.random() < .4) { yield* knock(arm); return; }
    yield* move(arm, arm.ik({ x: t.x, y: t.mouth + 66 * S }, up), 0, { grip: 1 });
    yield* wait(.05);
    yield* move(arm, arm.ik({ x: t.x, y: t.mouth + 12 * S }, up), .42);
    var b = t.take(); arm.held = { x: t.x, y: b.y, u: 0 };
    yield* grip(arm, .06, .2);
    yield* wait(.06);
    yield* move(arm, arm.ik({ x: t.x + (arm.m ? -1 : 1) * 14 * S, y: t.mouth + 84 * S }, up + .15), .42);
  }
  /* Knock on the tube until a cell falls out, and catch it. */
  function* knock(arm) {
    var t = tubeIn, up = -Math.PI / 2, i;
    yield* move(arm, arm.ik({ x: t.x, y: t.mouth + 56 * S }, up), 0, { grip: .06 });
    for (i = 0; i < 2; i++) {
      yield* move(arm, arm.ik({ x: t.x, y: t.mouth + 17 * S }, up), .15); t.kick = 1.5; arm.nudge(.2, .4, 0);
      yield* move(arm, arm.ik({ x: t.x, y: t.mouth + 50 * S }, up), .17);
    }
    var p = { x: t.x, y: t.mouth + 118 * S };
    yield* move(arm, arm.ik(p, up), .36, { grip: 1 });
    yield* wait(.22);
    var b = t.take(), f = launch({ x: t.x, y: b.y }, [{ p: p, apex: b.y - 2 }]);
    while (!f.done) yield;
    arm.held = { x: p.x, y: p.y, u: 1 }; arm.grip = .3; arm.nudge(.2, .4, 0);
    yield* move(arm, arm.ik({ x: p.x, y: p.y + 22 * S }, up), .16, { grip: .06 });
    yield* wait(.1);
  }
  function* setDown(arm, p, slot) {
    var phi = arm.approach(p), sx = arm.m ? -1 : 1, way = Math.random(), c = null;
    var high = { x: p.x - sx * 16 * S, y: p.y - 128 * S }, over = { x: p.x, y: p.y - 72 * S };
    if (way < .27 && canPose(arm, high, -.35) && canPose(arm, p, 1) && !inHole(high.x, high.y, 24)) {
      /* slam it in: the whole network shakes */
      yield* move(arm, arm.ik(high, -.35)); yield* wait(.17);
      yield* move(arm, arm.ik(p, 1), .23);
      arm.held = null; c = plant(p.x, p.y, slot); kick(c, 330); thud(p); arm.grip = .7; arm.nudge(-.2, -1.1, -1.6);
      yield* wait(.12);
    } else if (way < .52 && canPose(arm, over, 1.1) && !inHole(over.x, over.y, 14)) {
      /* let it fall from above */
      yield* move(arm, arm.ik(over, 1.1)); yield* wait(.2);
      var k = arm.fk(); arm.held = null; arm.grip = .7;
      launch({ x: k.x, y: k.y }, [{ p: p, apex: k.y - 2, hit: function () { c = plant(p.x, p.y, slot); kick(c, 120); thud(p); } }]);
      yield* grip(arm, 1, .12); while (!c) yield;
    }
    if (c) {
      yield* move(arm, arm.ik(arm.within({ x: p.x - sx * Math.cos(phi) * 66 * S, y: p.y - Math.sin(phi) * 66 * S - 14 * S }, .98), phi), .6, { grip: 1 });
      yield* wait(.5); return c;
    }
    yield* move(arm, arm.ik({ x: p.x - sx * Math.cos(phi) * 30 * S, y: p.y - Math.sin(phi) * 30 * S - 10 * S }, phi));
    yield* move(arm, arm.ik(p, phi), .46);
    yield* wait(.1);
    arm.held = null; c = plant(p.x, p.y, slot);
    yield* grip(arm, 1, .24);
    yield* move(arm, arm.ik(arm.within({ x: p.x - sx * Math.cos(phi) * 62 * S, y: p.y - Math.sin(phi) * 62 * S - 6 * S }, .98), arm.approach(p)), .62);
    yield* wait(.55);                    // watch it connect
    return c;
  }
  function* pluck(arm, c) {
    var at = { x: c.hx, y: c.hy }, phi = arm.approach(at), sx = arm.m ? -1 : 1;
    c.hold = true;
    yield* move(arm, arm.ik({ x: at.x - sx * Math.cos(phi) * 44 * S, y: at.y - Math.sin(phi) * 44 * S }, phi), 0, { grip: 1 });
    yield* wait(.12);
    yield* move(arm, arm.ik(at, phi), .46);
    prune(c);
    yield* grip(arm, .06, .3);
    yield* wait(.55);
    arm.held = { x: c.x, y: c.y, u: 1 }; remove(c);
    yield* wait(.1);
  }
  function* returnToTube(arm) {
    var t = tubeOut, up = -Math.PI / 2;
    yield* move(arm, arm.ik({ x: t.x, y: t.mouth + 74 * S }, up));
    yield* move(arm, arm.ik({ x: t.x, y: t.mouth + 10 * S }, up), .44);
    arm.held = null; t.send(t.mouth - 2);
    arm.nudge(0, .25, 0);
    yield* grip(arm, 1, .18);
    yield* wait(.12);
    yield* move(arm, arm.ik({ x: t.x + (arm.m ? -1 : 1) * 12 * S, y: t.mouth + 70 * S }, up + .1), .4);
  }
  /* Throws the held node. `stops` lists the places where it lands, one after the other. */
  function* toss(arm, stops) {
    var p0 = arm.release, sx = arm.m ? -1 : 1, b = ballistic(p0, stops[0].p, stops[0].apex), v = hyp(b.vx, b.vy);
    var ux = b.vx / v, uy = b.vy / v, dir = Math.atan2(uy, ux * sx);
    var back = arm.within({ x: p0.x - ux * 104 * S - sx * 20 * S, y: p0.y - uy * 104 * S }, .9);
    var past = arm.within({ x: p0.x + ux * 92 * S, y: p0.y + uy * 92 * S }, 1);
    if (Math.random() < .35 && text.l > arm.bx + 60 * S) yield* move(arm, arm.ik(back, dir - .95), 1.3, { grip: .06, turn: [0, -TAU, -TAU] });     // windmill
    else yield* move(arm, arm.ik(back, dir - .95), .82, { grip: .06 });
    yield* wait(.13);
    var q0 = arm.q.slice(), q1 = arm.ik(past, dir + .35), d = q1.map(function (q, i) { return wrap(q - q0[i]); });
    var t = 0, dur = .4, f = null;
    while (t < dur) {
      t += yield;
      for (var i = 0; i < 3; i++) arm.q[i] = q0[i] + d[i] * minJerk(t / dur);
      if (!f && t > dur * .56) {
        var k = arm.fk();
        f = launch({ x: k.x, y: k.y }, stops); arm.held = null;
      }
      if (f) arm.grip = lerp(arm.grip, 1, .5);
    }
    arm.nudge(.5, .9, 1.6);
    return f;
  }
  function* receive(arm, ball, p1) {
    /* `ball.f` is filled in when the other arm lets go. */
    var pose = arm.ik(p1, -.95);
    yield* move(arm, pose, .8, { grip: 1 });
    while (!ball.f) yield;
    var f = ball.f, end = Math.atan2(-(f.last.vy + f.last.g * f.last.time), f.last.vx * (arm.m ? 1 : -1));
    var aim = arm.ik(p1, end), t = 0, from = arm.q.slice();
    while (!f.done) {
      t += yield;
      var u = minJerk(t / (f.total * .75));
      arm.q[0] = from[0] + wrap(aim[0] - from[0]) * u; arm.q[1] = from[1] + wrap(aim[1] - from[1]) * u; arm.q[2] = from[2] + wrap(aim[2] - from[2]) * u;
    }
    arm.held = { x: p1.x, y: p1.y, u: 1 };
    ripples.push({ c: { x: p1.x, y: p1.y, r: 5 * N }, t: 0 });
    var vx = f.last.vx, vy = f.last.vy + f.last.g * f.last.time, v = hyp(vx, vy);
    arm.grip = .3; arm.nudge(-.5, -.9, 1.1);
    yield* move(arm, arm.ik(arm.within({ x: p1.x + vx / v * 40 * S, y: p1.y + vy / v * 40 * S }, .95), end + .12), .34, { grip: .06 });
    yield* wait(.2);
  }

  /* Raise the hand and wave. */
  function* greet(arm) {
    yield* move(arm, arm.ik(spot(arm, .3, .8), -Math.PI / 2), 0, { grip: 1 });
    var q = arm.q.slice(), t = 0, D = 1.5;
    while (t < D) {
      t += yield;
      var a = Math.sin(t / D * TAU * 3) * Math.sin(Math.min(1, t / D) * Math.PI);
      arm.q[2] = q[2] + a * .62; arm.q[1] = q[1] + a * .1; arm.grip = .8 + .2 * Math.cos(t / D * TAU * 3);
    }
    arm.q = q;
  }
  /* Clap with the fingers. */
  function* applaud(arm) {
    yield* move(arm, arm.ik(spot(arm, .34, .72), -1.3), 0, { grip: 1 });
    for (var i = 0; i < 4; i++) { yield* grip(arm, .06, .09); arm.nudge(0, .25, i % 2 ? 1.3 : -1.3); yield* grip(arm, 1, .12); }
  }
  /* Small things an arm does while it waits. */
  function* fidget(arm) {
    var what = pick(['test', 'stretch', 'read']), i, a, p;
    if (what === 'read' && text.l > arm.bx + 60 * S) {            // lean in and read the name
      p = { x: arm.lx(text.l - 34 * S), y: lerp(text.t, text.b, .22) };
      if (canPose(arm, p, -.4) && canPose(arm, p, .5)) {
        yield* move(arm, arm.ik(p, -.4)); yield* wait(.3); yield* move(arm, arm.ik(p, .45), 1); yield* wait(.25);
        arm.nudge(0, 0, 3.4); yield* wait(.3); arm.nudge(0, 0, 3); yield* wait(.4); return;
      }
    }
    if (what === 'stretch') {
      for (i = 0; i < 8; i++) {
        a = -1.02 - i * .11; p = { x: arm.lx(arm.bx + Math.cos(a) * (arm.reach * .975 + arm.hand)), y: arm.by + Math.sin(a) * (arm.reach * .975 + arm.hand) };
        if (!inHole(p.x, p.y, 26) && p.y > 20 && text.l > arm.bx + 60 * S) {
          yield* move(arm, arm.ik(p, a), 1.15, { grip: 1 });
          for (var t = 0; t < .5;) { t += yield; arm.o[0] = Math.sin(t * 60) * .0035; }
          yield* grip(arm, .06, .2); return;
        }
      }
    }
    yield* move(arm, arm.q.slice(), 1.1, { turn: [0, 0, TAU] });  // self-test: turn the wrist, open and close the hand
    for (i = 0; i < 2; i++) { yield* grip(arm, .06, .13); yield* grip(arm, 1, .15); }
    arm.nudge(0, .5, 1);
  }
  /* Throw the node straight up and catch it again. */
  function* flip(arm) {
    var up = -Math.PI / 2, p = { x: arm.home.x, y: arm.home.y - 8 * S }, top = p.y - 150 * S;
    if (text.l < arm.bx + 60 * S) top = Math.max(top, text.b + 4);
    yield* move(arm, arm.ik(p, up), 0, { grip: .06 });
    yield* wait(.14);
    yield* move(arm, arm.ik({ x: p.x, y: p.y + 30 * S }, up), .3);
    var q0 = arm.q.slice(), d = arm.ik({ x: p.x, y: p.y - 26 * S }, up).map(function (q, i) { return wrap(q - q0[i]); }), t = 0, f = null;
    while (t < .2) {
      t += yield;
      for (var i = 0; i < 3; i++) arm.q[i] = q0[i] + d[i] * minJerk(t / .2);
      if (!f && t > .12) { var k = arm.fk(); f = launch({ x: k.x, y: k.y }, [{ p: p, apex: top }]); arm.held = null; arm.grip = 1; }
    }
    yield* move(arm, arm.ik(p, up), .3);
    while (!f.done) yield;
    arm.held = { x: p.x, y: p.y, u: 1 }; arm.grip = .3; arm.nudge(.2, .5, 0);
    yield* move(arm, arm.ik({ x: p.x, y: p.y + 26 * S }, up), .16, { grip: .06 });
    yield* move(arm, arm.ik(p, up), .34);
  }
  /* Pull a node away from its neighbours like a string, then let go. */
  function* twang(arm, c, q) {
    var at = { x: c.hx, y: c.hy }, phi = arm.approach(at), sx = arm.m ? -1 : 1, t = 0;
    c.hold = true;
    yield* move(arm, arm.ik({ x: at.x - sx * Math.cos(phi) * 44 * S, y: at.y - Math.sin(phi) * 44 * S }, phi), 0, { grip: 1 });
    yield* wait(.1);
    yield* move(arm, arm.ik(at, phi), .46);
    yield* grip(arm, .06, .24);
    c.grab = arm;
    yield* move(arm, arm.ik(q, arm.approach(q)), 1.05, { plain: true });
    while (t < .45) { t += yield; arm.o[1] = Math.sin(t * 74) * .006; }      // the strain shows
    c.grab = null; c.hold = false; arm.grip = 1; arm.nudge(-.5, -.9, 1.5);
    startWave(c, 99);
    yield* wait(1);
  }
  /* Close the hand too early, watch the node fall, and pick it up from the floor. */
  function* fumble(arm, ball, p1) {
    yield* move(arm, arm.ik(p1, -.95), .8, { grip: 1 });
    while (!ball.f) yield;
    var f = ball.f, snapped = false, q;
    while (!f.done) {
      var dt = yield;
      if (!snapped && f.i === 0 && f.legs[0].b.time - f.t < .09) { snapped = true; arm.grip = .06; arm.nudge(.3, .7, -2.2); }
      if (f.i > 0) arm.q[2] += wrap(clamp(arm.angleTo(f), -1.5, 1.5) - arm.q[2]) * (1 - Math.exp(-dt * 7));
    }
    var d = ball.rest;
    yield* wait(.4);
    arm.nudge(0, 0, 5); yield* wait(.16); arm.nudge(0, 0, -6); yield* wait(.45);      // shakes its head
    yield* move(arm, arm.ik({ x: d.x, y: d.y - 54 * S }, 1.5), 0, { grip: 1 });
    yield* wait(.08);
    yield* move(arm, arm.ik(d, 1.5), .42);
    yield* grip(arm, .06, .22);
    loose.splice(loose.indexOf(d), 1); arm.held = { x: d.x, y: d.y, u: 1 };
    yield* wait(.1);
    yield* move(arm, arm.ik({ x: d.x, y: d.y - 110 * S }, 1.1), .55);
  }

  function run(arm, gen) { arm.style = pick(MIX); arm.job = gen; gen.next(); }
  function* idle(arm) { while (arm.job) yield; }
  function* seq() { for (var i = 0; i < arguments.length; i++) yield* arguments[i]; }

  /* ------------------------------------------------------------------ */
  /* The director: decides what the arms do next                         */
  /* ------------------------------------------------------------------ */
  function emptySlot(z) { var s = slots.filter(function (k) { return k.zone === z && !k.cell; }); return s.length ? pick(s) : null; }
  function liveIn(z) {
    var s = slots.filter(function (k) { return k.zone === z && k.cell && k.cell.state === 'live' && k.cell.joined && T - k.cell.born > 6; });
    return s.length ? pick(s).cell : null;
  }
  function* settle(s) {
    /* Let the last wave finish, then rest. A visitor's click ends the rest early. */
    var t = 0;
    while ((busy() || links.some(function (l) { return l.state === 'grow'; })) && t < 3.2 && !requests.length) t += yield;
    if (Math.random() < .45 && !requests.length) { var who = pick([left, right]); if (!who.job) run(who, seq(fidget(who), goHome(who))); }
    while (s > 0 && !requests.length) {
      s -= yield;
      if (T - pointer.t < .5 && T - hello > 50) {     // a visitor is here: say hello
        var arm = pointer.x < W / 2 ? left : right;
        if (!arm.job) { hello = T; run(arm, seq(greet(arm), goHome(arm))); }
      }
    }
  }
  function look(p) { left.focus = right.focus = p; }

  function* beatPlant() {
    var s = emptySlot('L'); if (!s) return; look(s);
    run(left, (function* () { yield* takeFromTube(left); yield* setDown(left, s, s); yield* goHome(left); })());
    yield* idle(left);
  }
  function* beatPrune(flourish) {
    var c = liveIn('R'); if (!c) return; look(c);
    run(right, (function* () { yield* pluck(right, c); if (flourish) yield* flip(right); yield* returnToTube(right); yield* goHome(right); })());
    yield* idle(right);
  }
  function* beatTwang() {
    var arm = Math.random() < .5 ? left : right, c = liveIn(arm.m ? 'R' : 'L'), best = null, top = -9;
    if (!c) return;
    var mx = 0, my = 0; mains(c).forEach(function (l) { mx += c.hx - l.other(c).hx; my += c.hy - l.other(c).hy; });
    for (var i = 0; i < 16; i++) {                    // the free direction that points away from the neighbours
      var ux = Math.cos(i / 16 * TAU), uy = Math.sin(i / 16 * TAU), q = { x: c.hx + ux * 88 * S, y: c.hy + uy * 88 * S };
      if (!arm.reaches(q) || inHole(q.x, q.y, 14) || q.x < 12 || q.x > W - 12) continue;
      var v = (ux * mx + uy * my) / (hyp(mx, my) || 1); if (v > top) { top = v; best = q; }
    }
    if (!best) return; look(c);
    run(arm, seq(twang(arm, c, best), goHome(arm)));
    yield* idle(arm);
  }
  /* Both arms dance in step. */
  function* beatDance() {
    look(null);
    [left, right].forEach(function (arm) {
      run(arm, (function* () {
        var steps = [[.42, .58, -.1], [.18, .84, -1.45], [.5, .4, .55], [.18, .84, -1.45], [.46, .66, -.7], [.3, .78, -1.3]];
        for (var i = 0; i < steps.length; i++) yield* move(arm, arm.ik(spot(arm, steps[i][0], steps[i][1]), steps[i][2]), .5, { grip: i % 2 ? 1 : .06 });
        yield* move(arm, arm.q.slice(), .85, { turn: [0, 0, TAU] });
        yield* move(arm, arm.ik(spot(arm, .5, .17), .95), .75, { grip: 1 });      // and a bow
        yield* wait(.55); yield* goHome(arm);
      })());
    });
    for (var t = 0, n = 0; t < 3.6;) { t += yield; if (t > n * .5) { n++; startWave(pick(cells), 1); } }
    yield* idle(left); yield* idle(right);
  }
  /* The left arm passes a node to the right arm. */
  function* beatPass(style) {
    var c = liveIn('L'), slot = emptySlot('R'); if (!c || !slot) return; look(c);
    var p1 = right.release, wide = text.l > left.bx + 60 * S;
    var high = p1.y < text.b ? Math.max(26, text.t - 96 * S) : p1.y - 90 * S, stops = [{ p: p1, apex: high }], ball = { f: null };
    if (style === 'bounce') {
      var ls = wide ? letters() : [];
      if (ls.length > 3) {
        var mid = (ls[0].x + ls[ls.length - 1].x) / 2, m = ls.reduce(function (a, b) { return Math.abs(b.x - mid) < Math.abs(a.x - mid) ? b : a; });
        var hop = [156, 96, 74, 84], prev = null;
        stops = [ls[0], m, ls[ls.length - 1]].map(function (l, i) {
          var ap = Math.max(20, Math.min(l.y, prev ? prev.y : l.y) - hop[i] * S); prev = l;
          return { p: { x: l.x, y: l.y }, apex: ap, hit: function (f) { press(l.i); thud(f); } };
        });
        stops.push({ p: p1, apex: Math.max(20, prev.y - hop[3] * S) });
      }
    }
    if (style === 'fumble') {
      var fy = right.floorY - LOOSE * N - 1, at = function (k) { return { x: right.lx(right.bx + right.floor * k), y: fy }; };
      stops[0].hit = thud;
      [[.97, p1.y - 40 * S], [.86, fy - 62 * S], [.79, fy - 24 * S], [.75, fy - 8 * S]].forEach(function (k, i) {
        stops.push({ p: at(k[0]), apex: k[1], hit: i < 2 ? thud : i === 3 ? function (f) { ball.rest = { x: f.x, y: f.y }; loose.push(ball.rest); } : null });
      });
    }
    run(left, pluck(left, c));
    yield* idle(left);
    if (style === 'rally') {
      for (var n = 0; n < 3; n++) {
        var from = n % 2 ? right : left, to = n % 2 ? left : right, b = { f: null };
        (function (from, to, b, n) {
          run(to, receive(to, b, to.release));
          run(from, (function* () { yield* wait(n ? .02 : .25); b.f = yield* toss(from, [{ p: to.release, apex: high }]); })());
        })(from, to, b, n);
        yield* idle(to); yield* idle(from);
      }
      run(left, seq(applaud(left), goHome(left)));
      run(right, seq(setDown(right, slot, slot), goHome(right)));
    } else {
      run(right, (function* () { yield* (style === 'fumble' ? fumble : receive)(right, ball, p1); look(slot); yield* setDown(right, slot, slot); yield* goHome(right); })());
      run(left, (function* () { yield* wait(.25); ball.f = yield* toss(left, stops); yield* wait(.4); if (style === 'bounce') { while (!ball.f.done) yield; yield* applaud(left); } yield* goHome(left); })());
    }
    yield* idle(right); yield* idle(left);
  }
  function* serve(r) {
    look(r);
    var done = false;
    if (left.reaches(r) && left.lx(r.x) < W * .5) {
      run(left, (function* () { yield* takeFromTube(left); r.met = true; yield* setDown(left, r, null); yield* goHome(left); })());
      yield* idle(left);
    } else {
      run(left, (function* () {
        yield* takeFromTube(left);
        yield* toss(left, [{ p: r, apex: Math.max(24, Math.min(left.release.y, r.y) - (r.y < text.t ? 60 : 130) * S), hit: function () {
          r.met = true; done = true; var c = plant(r.x, r.y, null); ripples.push({ c: c, t: 0 });
        } }]);
        yield* wait(.35); yield* goHome(left);
      })());
      while (!done) yield;
    }
    /* Keep the picture open: the oldest requested cell makes room. */
    var extra = cells.filter(function (c) { return !c.slot && c.state === 'live'; });
    if (extra.length > 7) prune(extra[0], true);
  }
  function* direct() {
    yield* wait(still ? 0 : 3.1);
    startWave(cells.filter(function (c) { return c.state === 'live'; }).sort(function (a, b) { return a.x - b.x; })[0], 99);
    yield* wait(.7);
    /* Each pass moves a node from left to right, so every pass needs one plant and one prune. */
    var beats = [
      function () { return beatPass('bounce'); }, beatPlant, beatTwang, function () { return beatPrune(true); },
      function () { return beatPass('rally'); }, beatPlant, function () { return beatPrune(false); }, beatDance,
      function () { return beatPass('fumble'); }, beatPlant, beatTwang, function () { return beatPrune(true); },
      function () { return beatPass('over'); }, beatPlant, function () { return beatPrune(false); }
    ], i = 0;
    for (;;) {
      yield* idle(left); yield* idle(right);
      if (requests.length) { var r = requests[0]; r.active = true; yield* serve(r); requests.splice(requests.indexOf(r), 1); }
      else { yield* beats[i++ % beats.length](); yield* settle(1.5); }
      yield;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Frame                                                               */
  /* ------------------------------------------------------------------ */
  var LEVELS = 10;
  function drawCells(list, color, size, core) {
    if (!list.length) return;
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 1.25 * N;
    ctx.beginPath(); list.forEach(function (c) { branches(c, c.r * size, false); }); ctx.stroke();
    ctx.beginPath(); list.forEach(function (c) { branches(c, c.r * size, true); }); ctx.fill();
    ctx.beginPath(); list.forEach(function (c) { circle(c.x, c.y, c.r * size); }); ctx.fillStyle = BG; ctx.fill(); ctx.lineWidth = 1.7 * N; ctx.stroke();
    ctx.beginPath(); list.forEach(function (c) { circle(c.x, c.y, c.r * size * core); }); ctx.fillStyle = color; ctx.fill();
  }
  function paint() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var i, c, l, p, a, u, bins = [];

    /* Lines: the shorter the line, the darker it is. Similar lines are drawn together. */
    for (i = 0; i < (LEVELS + 1) * 4; i++) bins.push([]);
    for (i = 0; i < links.length; i++) {
      l = links[i]; if (l.wait > 0 || l.s <= 0) continue;
      a = .5 * (1 - l.len() / (REACH + 16 * N)); if (l.main) a = Math.max(a, .23); if (l.state === 'grow' && l.main) a = Math.max(a, .5);
      if (a > .01) bins[clamp(Math.ceil(a / .5 * LEVELS), 1, LEVELS) * 4 + (l.main ? l.weight : 0)].push(l);
    }
    for (i = 0; i < bins.length; i++) if (bins[i].length) {
      ctx.lineWidth = Math.max(.8, [.9, .95, 1.5, 2.2][i % 4] * N);
      ctx.strokeStyle = 'rgba(' + C.line + ',' + ((i >> 2) / LEVELS * .5).toFixed(3) + ')'; ctx.beginPath();
      bins[i].forEach(function (k) { k.trace(k.keep || k.a, 0, k.main && k.state === 'live' ? k.end() : k.s); });
      ctx.stroke();
    }
    ctx.fillStyle = rgb(C.detail); ctx.beginPath();
    for (i = 0; i < links.length; i++) {
      l = links[i]; if (!l.main || l.state !== 'live') continue;
      u = l.end(); a = lerp(l.a.x, l.b.x, u); c = lerp(l.a.y, l.b.y, u); ctx.moveTo(a + 2 * N, c); ctx.arc(a, c, 2 * N, 0, TAU);
    }
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = INK; ctx.lineWidth = 1.5 * N;
    for (i = 0; i < links.length; i++) {
      l = links[i];
      if (l.heat > .03 && l.state === 'live') { ctx.globalAlpha = l.heat * .6; ctx.beginPath(); l.trace(l.a, 0, 1); ctx.stroke(); ctx.globalAlpha = 1; }
      if (l.state === 'grow' && l.main && l.wait <= 0) { ctx.beginPath(); ctx.arc(lerp(l.a.x, l.b.x, l.s), lerp(l.a.y, l.b.y, l.s), 1.8 * N, 0, TAU); ctx.fill(); }
    }

    /* Signals: a tapered streak. */
    for (i = 0; i < pulses.length; i++) {
      p = pulses[i]; l = p.l; a = l.len(); c = p.fwd ? l.a : l.b;
      for (var s = 0; s < 4; s++) {
        var h1 = p.s - s * 8 * N, h0 = Math.max(0, h1 - 8.6 * N); if (h1 <= 0) break;
        ctx.lineWidth = (3.4 - s * .75) * N; ctx.beginPath(); l.trace(c, h0 / a, Math.min(1, h1 / a)); ctx.stroke();
      }
    }

    /* Cells: the core of an active cell grows until it fills the ring. */
    var quiet = [];
    for (i = 0; i < cells.length; i++) {
      c = cells[i]; if (c.wait > 0 || c.size <= .01) continue;
      u = c.state === 'live' ? c.flash : 0;
      if (c.state === 'live' && u <= .03) { quiet.push(c); continue; }
      if (u > .03) { ctx.globalAlpha = .13 * u; ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(c.x, c.y, c.r + 14 * N * u, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      drawCells([c], mix(C.node, C.ink, c.state === 'live' ? clamp(u * 1.4, 0, 1) : 1), c.size * (1 + .22 * u), .36 + .64 * clamp(u * 1.5, 0, 1));
    }
    drawCells(quiet, rgb(C.node), 1, .36);
    ctx.strokeStyle = INK;
    for (i = 0; i < ripples.length; i++) {
      var rp = ripples[i]; u = rp.t / .7;
      ctx.globalAlpha = (1 - u) * (1 - u) * .6; ctx.lineWidth = 1.2 * N; ctx.beginPath();
      ctx.arc(rp.c.x, rp.c.y, rp.c.r + 17 * N * outCubic(u), 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    /* places that a visitor asked for */
    requests.forEach(function (r) {
      if (r.met) return;
      var k = outBack(Math.min(1, (T - r.t) / .35)), R = 13 * N * k;
      ctx.lineWidth = 1.4 * N; ctx.strokeStyle = INK; ctx.setLineDash([4.2 * N, 4 * N]); ctx.lineDashOffset = -T * 9 * N;
      ctx.beginPath(); ctx.arc(r.x, r.y, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(r.x, r.y, 1.6 * N, 0, TAU); ctx.fill();
    });

    tubeIn.draw(); tubeOut.draw();
    [left, right].forEach(function (arm) {
      if (arm.held) drawBud(arm.held.x, arm.held.y, arm.vx * .8, arm.vy * .8);
      arm.draw();
    });
    loose.forEach(function (d) { drawBud(d.x, d.y, 0, 0); });
    flights.forEach(function (f) { drawBud(f.x, f.y, f.vx, f.vy, f.trail); });
  }

  function step(dt) {
    T += dt;
    director.next(dt);
    left.step(dt); right.step(dt);
    tubeIn.step(dt); tubeOut.step(dt);
    stepFlights(dt); stepCells(dt); stepSpikes(dt);
    /* A stray spike now and then keeps the tissue alive while the robots rest. */
    if (T > 6 && !busy() && Math.random() < dt / 5.5) { var c = pick(cells); if (c && c.state === 'live') startWave(c, 2); }
    if (T < 1.6) { var u = outBack((T - .15) / 1.05); tubeIn.drop = tubeOut.drop = -(tubeIn.mouth + 30) * (1 - u); }
  }

  /* ------------------------------------------------------------------ */
  /* Setup                                                               */
  /* ------------------------------------------------------------------ */
  function populate(instant) {
    cells = []; links = []; pulses = []; ripples = []; flights = []; loose = []; requests = [];
    makeSlots();
    var openL = emptySlot('L'), openR = emptySlot('R');   // room for the first plant and the first pass
    slots.forEach(function (s) {
      if (s === openL || s === openR) return;
      var c = new Cell(s.x, s.y); c.slot = s; s.cell = c; c.joined = true;
      c.wait = .1 + s.x / W * 1.05 + rnd(0, .25); cells.push(c);
    });
    var pairs = [];
    cells.forEach(function (a, i) { for (var j = i + 1; j < cells.length; j++) { var b = cells[j]; if (apart(a, b) < REACH) pairs.push(a.hx < b.hx ? [a, b] : [b, a]); } });
    pairs.sort(function (p, q) { return apart(p[0], p[1]) - apart(q[0], q[1]); })
      .forEach(function (p) { var l = join(p[0], p[1]); if (l) l.wait = Math.max(p[0].wait, p[1].wait - .3) + .3; });
    cells = cells.filter(function (c) { if (!c.links.length) c.slot.cell = null; return c.links.length; });      // no lonely nodes
    slots = slots.filter(function (s) { return s.cell || s === openL || s === openR; });
    cells.forEach(function (c) { c.dress(); });
    if (instant) {
      cells.forEach(function (c) { c.state = 'live'; c.size = c.sway = c.age = 1; c.wait = c.flash = 0; });
      links.forEach(function (l) { l.state = 'live'; l.s = 1; l.wait = 0; });
      tubeIn.drop = tubeOut.drop = 0;
    } else {
      [left, right].forEach(function (arm) {      // start folded, then stand up
        arm.q = arm.ik({ x: arm.lx(arm.bx + arm.reach * .3), y: arm.by - arm.reach * .16 }, 1.1);
        run(arm, (function* () { yield* wait(arm.m ? .55 : .3); yield* move(arm, arm.homeQ, 1.3, { grip: .75 }); if (!arm.m) { yield* greet(arm); yield* goHome(arm); } })());
      });
      tubeIn.drop = tubeOut.drop = -(tubeIn.mouth + 30);
    }
    hello = T; director = direct();
  }

  var started = false, visible = true, running = false, last = 0;
  function frame(now) {
    if (!visible) { running = false; return; }
    /* On a slow device, take several short steps, so the motion keeps its real speed. */
    var left = clamp((now - last) / 1000, .001, .25); last = now;
    while (left > 0) { step(Math.min(left, .025)); left -= .025; }
    paint();
    requestAnimationFrame(frame);
  }
  function resume() {
    if (!started || running || !visible || still) return;
    running = true; requestAnimationFrame(function (now) { last = now - 16; frame(now); });
  }
  function begin() {
    if (started) return;
    if (hero.getBoundingClientRect().height < 80) { setTimeout(begin, 120); return; }
    started = true; readTheme(); layout(); populate(still);
    if (still) { paint(); return; }
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[e.length - 1].isIntersecting; resume(); }).observe(canvas);
    resume();
  }

  var timer;
  window.addEventListener('resize', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!started) return;
      var r = hero.getBoundingClientRect();
      if (Math.abs(r.width - W) < 2 && Math.abs(r.height - H) < 90) return;   // a phone's address bar
      T = Math.max(T, 6); layout(); populate(true); director.next(0); paint();
    }, 180);
  });
  window.addEventListener('themechange', function () { if (!started) return; readTheme(); if (!running) paint(); });

  if (!still) {
    var toHero = function (e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    var nearest = function (p) {
      var best = null, bd = 1e9;
      cells.forEach(function (c) { var d = hyp(c.x - p.x, c.y - p.y); if (c.state !== 'shrink' && d < bd) { bd = d; best = c; } });
      return { c: best, d: bd };
    };
    hero.addEventListener('pointermove', function (e) {
      if (!started || e.pointerType === 'touch') return;
      var p = toHero(e); pointer.x = p.x; pointer.y = p.y; pointer.t = T;
      var n = nearest(p);
      if (n.c && n.d < 40 * N && n.c.state === 'live' && T - n.c.lastFire > 1.6 && T - pointer.fired > .22) { pointer.fired = T; startWave(n.c, 1); }
    }, { passive: true });
    canvas.addEventListener('click', function (e) {
      if (!started) return;
      var p = toHero(e), n = nearest(p);
      if (n.c && n.d < 24 * N) { startWave(n.c, 99); return; }
      if (requests.length >= 4) return;
      /* If the spot is taken, use the closest open one. */
      for (var r = 0; r < 260 * N; r += 9 * N) for (var a = 0; a < 12; a++) {
        var x = p.x + Math.cos(a / 12 * TAU) * r, y = p.y + Math.sin(a / 12 * TAU) * r;
        if (!free(x, y) || nearest({ x: x, y: y }).d < 58 * N) continue;
        if (requests.some(function (q) { return hyp(q.x - x, q.y - y) < 58 * N; })) continue;
        requests.push({ x: x, y: y, t: T }); return;
      }
    });
  }

  /* The name uses a web font. Wait for it briefly, so that its real size is measured. */
  var fonts = document.fonts && document.fonts.ready;
  if (fonts) fonts.then(begin);
  setTimeout(begin, fonts ? 900 : 0);
})();
