/*
 * Homepage research pictures.
 *
 *   data-figure="hands"   the robot hand and the human hand move toward each other
 *                         as the visitor scrolls, and touch.
 *   data-figure="neuron"  the drawing grows out of its cell body. After that, inputs
 *                         arrive on the dendrites, meet at the cell body, and leave
 *                         through the circuit.
 *
 * Without JavaScript, or with reduced motion, the original pictures stay as they are.
 */
(function () {
  'use strict';
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.IntersectionObserver) return;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ready(img, fn) { if (img.complete && img.naturalWidth) fn(); else img.addEventListener('load', fn, { once: true }); }
  function wrapImage(img, cls) {
    var w = document.createElement('span'); w.className = 'figure ' + cls;
    img.parentNode.insertBefore(w, img); w.appendChild(img); return w;
  }
  /* Runs fn(seconds passed) on every frame, but only while the element is on screen. */
  function whileVisible(el, margin, fn) {
    var on = false, running = false, last = 0;
    function frame(now) {
      if (!on) { running = false; return; }
      fn(clamp((now - last) / 1000, .001, .05)); last = now; requestAnimationFrame(frame);
    }
    new IntersectionObserver(function (e) {
      on = e[e.length - 1].isIntersecting;
      if (on && !running) { running = true; requestAnimationFrame(function (t) { last = t - 16; frame(t); }); }
    }, { rootMargin: margin }).observe(el);
  }

  /* ---------------------------------------------------------------- */
  /* Hands                                                             */
  /* ---------------------------------------------------------------- */
  var hands = document.querySelector('img[data-figure="hands"]');
  if (hands) ready(hands, function () {
    var box = wrapImage(hands, 'figure-hands'), human = hands.cloneNode(false), NS = 'http://www.w3.org/2000/svg';
    human.alt = ''; human.setAttribute('aria-hidden', 'true'); human.removeAttribute('data-figure');
    hands.classList.add('hand-robot'); human.classList.add('hand-human'); box.appendChild(human);
    var spark = document.createElementNS(NS, 'svg');
    spark.setAttribute('viewBox', '-50 -50 100 100'); spark.setAttribute('aria-hidden', 'true'); spark.setAttribute('class', 'hand-spark');
    [[-96, 15, 34], [-58, 17, 30], [-128, 17, 29], [84, 15, 33], [122, 17, 28], [52, 17, 28]].forEach(function (r) {
      var l = document.createElementNS(NS, 'line'), a = r[0] / 180 * Math.PI;
      l.setAttribute('x1', Math.cos(a) * r[1]); l.setAttribute('y1', Math.sin(a) * r[1]); l.setAttribute('x2', Math.cos(a) * r[2]); l.setAttribute('y2', Math.sin(a) * r[2]);
      l.setAttribute('pathLength', '1'); spark.appendChild(l);
    });
    box.appendChild(spark);

    var gap = null, v = 0, armed = true, shown = -1;
    function goal() {
      var r = box.getBoundingClientRect(), h = window.innerHeight;
      return clamp(((r.top + r.height / 2) / h - .6) / .4, 0, 1);
    }
    whileVisible(box, '10% 0px', function (dt) {
      var to = goal();
      if (gap === null) gap = to;
      v += ((to - gap) * 70 - v * 15) * dt; gap += v * dt;      // a soft spring, so the hands do not jerk with the wheel
      var g = Math.max(0, gap);
      if (Math.abs(g - shown) > .0004) {
        shown = g;
        hands.style.transform = 'translate(' + (-8 * g) + '%,' + (1.6 * g) + '%) rotate(' + (-2.2 * g) + 'deg)';
        human.style.transform = 'translate(' + (8 * g) + '%,' + (-1.2 * g) + '%) rotate(' + (-1.8 * g) + 'deg)';
      }
      if (armed && g < .012) { armed = false; spark.classList.remove('on'); void spark.getBoundingClientRect(); spark.classList.add('on'); }
      if (!armed && g > .3) armed = true;
    });
  });

  /* ---------------------------------------------------------------- */
  /* Neuron and circuit                                                */
  /* ---------------------------------------------------------------- */
  /* Centre lines traced from compneuro.png (1024 x 572).
     Each entry: start node, end node, distance from the cell body, points. */
  var LINES = [[0,1,0,[314,298,309,298]],[1,4,5,[309,298,308,302,305,305]],[0,3,0,[314,298,315,294,319,290,329,286,333,283]],[4,6,14,[305,305,300,305,297,307,292,308]],[3,9,27,[333,283,332,280]],[1,5,5,[309,298,308,297,308,291,303,285,293,284]],[5,12,31,[293,284,294,267]],[9,13,30,[332,280,332,278,340,264,341,253,342,252]],[12,15,48,[294,267,286,256]],[3,8,27,[333,283,337,282,341,283,371,283]],[0,2,0,[314,298,319,307,339,328,344,337,346,343,346,352,344,359]],[15,17,63,[286,256,287,243]],[5,14,31,[293,284,279,290,272,290,271,291,256,291,246,289,242,290]],[6,11,28,[292,308,291,307,280,307,279,308,272,308,256,311,241,317,234,323]],[14,23,86,[242,290,239,286,237,286]],[8,19,66,[371,283,373,286,378,288,386,294,401,310,401,312]],[6,10,28,[292,308,292,310,285,315,276,325,252,374]],[4,7,14,[305,305,305,310,302,317,302,321,300,325,297,340,297,353,296,354,295,367,291,386,287,398]],[7,28,114,[287,398,283,399,276,404]],[19,26,110,[401,312,408,315,422,327]],[8,18,66,[371,283,374,280,380,278,387,273,424,236,428,233,430,233]],[15,16,63,[286,256,280,255,277,253,271,252,264,249,254,237,251,231,249,222,249,196]],[17,21,76,[287,243,290,242,298,233,308,228,322,223,343,218,346,215]],[18,34,146,[430,233,430,229]],[23,24,93,[237,286,236,287,227,286,224,284,216,283,192,275,185,274]],[19,27,110,[401,312,401,328,396,341,390,351,390,353]],[14,22,86,[242,290,238,293,227,295,211,302,201,310,186,326]],[23,25,93,[237,286,234,282,225,277,218,270,211,259,204,245,201,236]],[22,44,158,[186,326,182,326]],[28,31,128,[276,404,275,403,271,404,242,403]],[17,20,76,[287,243,286,242,286,234,279,217,279,203,284,188,299,165]],[26,32,137,[422,327,426,327,438,333,448,335]],[27,43,156,[390,353,387,353,379,362]],[26,33,137,[422,327,423,331,443,351,444,355]],[34,39,150,[430,229,431,210,429,206,429,202]],[34,38,150,[430,229,435,228,445,222,452,220,457,220]],[39,56,178,[429,202,435,201]],[32,50,167,[448,335,452,338,460,339,469,342,476,342]],[38,59,181,[457,220,455,215,455,210,457,207,458,202]],[38,58,181,[457,220,476,224]],[28,30,128,[276,404,275,407,266,416,255,434,242,467]],[18,35,146,[430,233,438,235,446,243,453,260,458,277]],[39,57,178,[429,202,421,191,410,181]],[50,61,198,[476,342,497,339]],[33,54,174,[444,355,443,359,445,366,445,384,443,392,443,401]],[16,36,147,[249,196,246,194,244,187,237,176,213,154,202,148,200,148,199,146]],[33,55,174,[444,355,447,355,479,389,480,392]],[59,63,201,[458,202,465,198,477,188,485,184]],[56,60,185,[435,201,428,181,428,168,432,158,432,154]],[60,77,236,[432,154,432,151]],[58,64,201,[476,224,478,227,496,232,499,234,507,236,509,238]],[25,47,161,[201,236,198,235,193,228,181,216,172,209,146,194,134,191]],[57,66,208,[410,181,408,175,395,162,383,153]],[27,42,156,[390,353,391,355,385,382,382,425,376,444]],[66,80,249,[383,153,376,152]],[43,52,171,[379,362,373,363,366,369,347,380,306,396]],[7,29,114,[287,398,287,405,283,419,279,441,266,487,254,511,245,524,242,526]],[43,53,171,[379,362,378,366,368,379,322,429]],[54,71,223,[443,401,441,401,426,420,424,424,423,432]],[50,62,198,[476,342,478,346,487,349,500,357,511,368,524,386,525,385]],[44,48,162,[182,326,180,331,143,367,117,388,100,399,95,401]],[32,51,167,[448,335,512,273,519,268,525,266,539,265]],[61,69,220,[497,339,499,336,512,329,534,307,541,302,550,299]],[51,86,287,[539,265,542,267,546,267]],[16,37,147,[249,196,251,194,251,187,252,186,254,166,256,158,256,135,255,134,254,122,246,97,237,79,229,66,225,62,225,60]],[44,49,162,[182,326,179,325,173,328,163,329,162,330,132,332,99,339,86,345,71,360,61,367]],[58,65,201,[476,224,480,221,489,219,513,206,522,203,532,201,541,201,542,200,552,200,553,201,565,201,566,200]],[61,68,220,[497,339,498,340,516,341,531,346,541,347,561,342,570,337,572,337,574,334]],[57,67,208,[410,181,399,181,397,180,396,181,389,181,379,183,337,197,324,197,319,195]],[80,82,256,[376,152,349,149,337,144,332,141,330,138]],[71,85,263,[423,432,420,435,420,440,418,446,416,480]],[24,41,151,[185,274,182,270,148,253,104,234,63,220,44,215,43,216]],[80,83,256,[376,152,376,150,364,141,352,128,347,120,341,102]],[22,45,158,[186,326,187,328,181,341,178,352,175,384,168,398,154,411,136,421,111,430,92,434]],[24,40,151,[185,274,173,276,145,289,120,294,115,296,110,296,86,301,66,303,65,304,56,304,55,305,47,305,37,307,19,307,18,308]],[60,76,236,[432,154,439,152,460,130,480,113,495,97,499,91,505,86]],[25,46,161,[201,236,201,230,199,226,198,218,188,184,177,161,167,146,140,118,118,102,107,97]],[86,89,295,[546,267,547,266,595,266,596,267,602,267]],[86,88,295,[546,267,546,269,575,298,582,309]],[71,84,263,[423,432,426,433,426,435,432,445,437,463,439,484,440,485,440,515,439,516,440,518]],[77,79,239,[432,151,430,149,430,133,427,121,423,114,410,100,397,76,390,51,391,48]],[55,72,228,[480,392,480,395,484,406,495,422,519,446,553,471,565,478,569,479]],[89,91,351,[602,267,603,266,621,266,624,265]],[63,74,235,[485,184,490,184,501,179,504,179,507,177,513,176,519,173,535,169,548,164,573,158,590,152,610,147]],[66,81,249,[383,153,382,147,375,138,359,101,355,88,342,56,338,44,339,42]],[91,93,374,[624,265,626,267,631,267]],[77,78,239,[432,151,436,147,442,128,443,104,445,96,453,80,460,61,466,35,468,18]],[55,73,228,[480,392,484,392,504,408,520,418,531,419,539,417,557,409,566,407,578,407,601,412,631,424]],[54,70,223,[443,401,445,402,445,405,448,410,466,428,477,437,490,451,500,471,507,489,507,492,515,514,516,521,519,528,524,548]],[93,96,382,[631,267,632,266,646,266,647,267,661,268]],[91,94,374,[624,265,636,252,657,234]],[63,75,235,[485,184,485,181,502,166,512,155,516,148,519,137,521,134,522,127,527,112,527,108,535,85,536,79,538,76,541,65,549,50,559,39,567,33,586,24,592,24]],[94,99,421,[657,234,658,235,660,234,692,234,693,235,698,235]],[96,98,413,[661,268,663,266,724,266]],[99,101,463,[698,235,699,234,716,233]],[98,102,477,[724,266,730,267]],[101,103,482,[716,233,717,234,732,234,733,235]],[102,104,483,[730,267,730,269,737,277,741,278]],[89,90,351,[602,267,602,270,672,340,690,342,698,346,723,370,724,374]],[90,107,521,[724,374,731,375]],[107,95,529,[731,375,733,374]],[95,109,531,[733,374,739,375]],[102,105,483,[730,267,731,266,784,266,785,267]],[105,112,539,[785,267,791,266]],[94,100,421,[657,234,658,231,701,188,708,184,712,183,762,184]],[109,111,537,[739,375,740,374,753,374]],[100,115,548,[762,184,769,183]],[96,97,413,[661,268,663,271,676,278,720,321,736,335,744,339,760,342,781,342,784,341]],[104,106,501,[741,278,741,281,769,309,777,312,809,312,810,313]],[106,119,586,[810,313,815,311]],[119,121,592,[815,311,816,312,845,312]],[112,114,546,[791,266,887,266]],[115,116,556,[769,183,770,178,797,152,804,149,830,149,831,148,845,148,847,149]],[51,87,287,[539,265,539,263,581,222,586,220,612,220,624,214,694,144,702,138,713,134,756,134,757,135,787,135,790,134,831,94]],[107,108,529,[731,375,731,378,755,402,759,404,764,405,843,405,844,403]],[88,92,351,[582,309,582,312,591,328,608,354,680,426,689,429,778,429,783,430,787,432,818,463,822,465]],[97,118,568,[784,341,785,342,885,342]],[112,113,546,[791,266,792,262,836,218,842,214,849,212,908,212]],[109,110,537,[739,375,739,377,750,388,761,394,884,394]],[115,117,556,[769,183,774,183,775,184,925,184,926,183,952,184,953,183,964,183,965,184]],[119,120,592,[815,311,831,295,837,292,847,290,994,290]],[-1,-1,382,[631,267,631,270,729,367,733,374]],[-1,-1,568,[784,341,810,313]],[-1,-1,185,[435,201,437,201,442,205,448,205,455,202,458,202]],[-1,-1,30,[332,280,318,278,309,274,298,267,294,267]],[-1,-1,351,[582,309,585,309,648,371,654,374,661,374,662,375,724,374]],[-1,-1,501,[741,278,742,277,775,277,779,275,784,270,785,267]],[-1,-1,463,[698,235,698,237,723,263,724,266]],[-1,-1,482,[716,233,755,194,761,187,762,184]]];
  var SOMAS = [[314, 284, 0], [443, 215, 150]];

  var neuron = document.querySelector('img[data-figure="neuron"]');
  if (neuron) ready(neuron, function () {
    var VW = 1024, VH = 572, SPEED = 330;
    var box = wrapImage(neuron, 'figure-neuron'), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    var mask = document.createElement('canvas'), mctx = mask.getContext('2d');
    canvas.setAttribute('aria-hidden', 'true'); box.appendChild(canvas); box.classList.add('live');

    var end = 0, kids = {}, into = {}, edges = LINES.map(function (l, i) {
      var p = l[3], d = [0];
      for (var k = 2; k < p.length; k += 2) d.push(d[d.length - 1] + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]));
      var e = { a: l[0], b: l[1], d0: l[2], p: p, d: d, len: d[d.length - 1], done: 0 };
      end = Math.max(end, e.d0 + e.len);
      if (e.a >= 0) { (kids[e.a] = kids[e.a] || []).push(e); into[e.b] = e; }
      return e;
    });
    /* Ends on the right belong to the circuit, ends on the left are dendrites. */
    var inputs = [];
    edges.forEach(function (e) {
      if (e.a < 0 || kids[e.b]) return;
      var x = e.p[e.p.length - 2];
      if (x > 640) for (var q = e; q; q = into[q.a]) q.out = true;
      else inputs.push(e);
    });
    inputs = inputs.filter(function (e) { return e.len > 12 && e.d0 + e.len > 90; });

    function at(e, s) {
      var d = e.d, i = 1; s = clamp(s, 0, e.len); while (i < d.length - 1 && d[i] < s) i++;
      var t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1), p = e.p, k = i * 2;
      return [p[k - 2] + (p[k] - p[k - 2]) * t, p[k - 1] + (p[k + 1] - p[k - 1]) * t];
    }
    function trace(c, e, s0, s1) {
      var a = at(e, s0); c.moveTo(a[0], a[1]);
      for (var i = 0; i < e.d.length; i++) if (e.d[i] > s0 && e.d[i] < s1) c.lineTo(e.p[i * 2], e.p[i * 2 + 1]);
      a = at(e, s1); c.lineTo(a[0], a[1]);
    }

    var scale = 1, grown = 0, t = 0, phase = 'wait', pulses = [], rings = [], next = 0, tone = 1;
    function size() {
      var w = box.clientWidth, h = w * VH / VW, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!w || Math.round(w * dpr) === canvas.width) return;
      canvas.width = mask.width = Math.round(w * dpr); canvas.height = mask.height = Math.round(h * dpr); scale = canvas.width / VW;
      edges.forEach(function (e) { e.done = 0; }); SOMAS.forEach(function (m) { m[3] = false; });
      if (phase !== 'wait') reveal(grown);
    }
    function reveal(g) {
      mctx.setTransform(scale, 0, 0, scale, 0, 0); mctx.lineCap = mctx.lineJoin = 'round'; mctx.lineWidth = 11; mctx.beginPath();
      edges.forEach(function (e) { var s = clamp(g - e.d0, 0, e.len); if (s > e.done) { trace(mctx, e, Math.max(0, e.done - 1), s); e.done = s; } });
      mctx.stroke();
      SOMAS.forEach(function (m) { if (!m[3] && g >= m[2]) { m[3] = true; mctx.beginPath(); mctx.arc(m[0], m[1], 10, 0, TAU); mctx.fill(); } });
    }
    function volley() {
      var from = [], pool = inputs.slice(), far = 0;
      while (from.length < 5 && pool.length) { var e = pool.splice(Math.random() * pool.length | 0, 1)[0]; from.push(e); far = Math.max(far, e.d0 + e.len); }
      /* Inputs start at different moments, so that all of them reach the cell body together. */
      from.forEach(function (e) { pulses.push({ e: e, s: e.len, dir: -1, wait: (far - e.d0 - e.len) / SPEED }); });
      next = far / SPEED;
    }
    function fire() {
      rings.push({ x: 314, y: 284, t: 0, r: 30 });
      (kids[0] || []).forEach(function (e) { if (e.out) pulses.push({ e: e, s: 0, dir: 1, wait: .06 }); });
    }
    function step(dt) {
      t += dt;
      if (phase === 'grow') {
        var u = clamp(t / 3, 0, 1); grown = (end + 2) * (1 - Math.pow(1 - u, 2.1)); reveal(grown);
        if (u >= 1) { phase = 'rest'; t = 0; next = .5; }
        return;
      }
      tone += (.62 - tone) * Math.min(1, dt * 2);
      if (phase === 'rest') { next -= dt; if (next <= 0) { phase = 'in'; volley(); } }
      else if (phase === 'in') { next -= dt; if (next <= 0) { phase = 'out'; fire(); } }
      else if (phase === 'out' && !pulses.length) { phase = 'rest'; next = 2.6; }
      for (var i = pulses.length - 1; i >= 0; i--) {
        var p = pulses[i]; if (p.wait > 0) { p.wait -= dt; continue; }
        p.s += p.dir * SPEED * dt;
        if (p.dir < 0 && p.s <= 0) { pulses.splice(i, 1); if (into[p.e.a]) pulses.push({ e: into[p.e.a], s: into[p.e.a].len + p.s, dir: -1 }); }
        else if (p.dir > 0 && p.s >= p.e.len) {
          pulses.splice(i, 1); var on = (kids[p.e.b] || []).filter(function (e) { return e.out; }), over = p.s - p.e.len;
          on.forEach(function (e) { pulses.push({ e: e, s: over, dir: 1 }); });
          if (!on.length) { var q = p.e.p; rings.push({ x: q[q.length - 2], y: q[q.length - 1], t: 0, r: 13 }); }
        }
      }
    }
    function paint() {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (phase === 'wait') return;
      ctx.globalAlpha = 1;
      if (phase === 'grow') { ctx.drawImage(mask, 0, 0); ctx.globalCompositeOperation = 'source-in'; }
      else ctx.globalAlpha = tone;
      ctx.drawImage(neuron, 0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.strokeStyle = ctx.fillStyle = '#000'; ctx.lineCap = ctx.lineJoin = 'round';
      if (phase === 'grow') {
        ctx.beginPath();
        edges.forEach(function (e) { if (e.done > 0 && e.done < e.len) { var a = at(e, e.done); ctx.moveTo(a[0] + 2.6, a[1]); ctx.arc(a[0], a[1], 2.6, 0, TAU); } });
        ctx.fill();
      }
      pulses.forEach(function (p) {
        if (p.wait > 0) return;
        for (var k = 0; k < 4; k++) {
          var h = p.s - p.dir * k * 9, s0 = p.dir > 0 ? h - 9.5 : h, s1 = p.dir > 0 ? h : h + 9.5;
          if (s1 <= 0 || s0 >= p.e.len) continue;
          ctx.lineWidth = 4.2 - k * .9; ctx.beginPath(); trace(ctx, p.e, clamp(s0, 0, p.e.len), clamp(s1, 0, p.e.len)); ctx.stroke();
        }
      });
      for (var i = rings.length - 1; i >= 0; i--) {
        var r = rings[i], u = r.t / .75; if (u >= 1) { rings.splice(i, 1); continue; }
        ctx.globalAlpha = (1 - u) * (1 - u); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(r.x, r.y, 5 + r.r * (1 - Math.pow(1 - u, 3)), 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x, r.y, (r.r > 20 ? 8 : 5) * (1 - u) + 1, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      }
    }

    size();
    new IntersectionObserver(function (e, o) {
      if (e[e.length - 1].intersectionRatio >= .4) { o.disconnect(); if (phase === 'wait') { phase = 'grow'; t = 0; } }
    }, { threshold: [.4, .6] }).observe(box);
    whileVisible(box, '0px', function (dt) { size(); if (phase !== 'wait') { rings.forEach(function (r) { r.t += dt; }); step(dt); } paint(); });
  });
})();
