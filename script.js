(() => {
  "use strict";

  // ---------------------------- Theme toggle ----------------------------

  const themeToggle = document.querySelector("[data-theme-toggle]");
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const current = document.documentElement.dataset.theme || "dark";
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("norns-theme", next);
      } catch (_) {
        // storage unavailable — theme just won't persist
      }
    });
  }

  // ---------------------------- Copy button ----------------------------

  const copyButtons = document.querySelectorAll("[data-copy-target]");
  copyButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text =
        btn.dataset.copyText ||
        document.querySelector(btn.dataset.copyTarget)?.innerText ||
        "";
      try {
        await navigator.clipboard.writeText(text.trim());
        btn.classList.add("is-copied");
        setTimeout(() => btn.classList.remove("is-copied"), 1600);
      } catch {
        // no-op — user can still select the text
      }
    });
  });

  // ------------------------- Waitlist form -------------------------

  document.querySelectorAll("[data-waitlist]").forEach((form) => {
    const status = form.querySelector("[data-waitlist-status]");
    const button = form.querySelector("button[type=submit]");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      button.disabled = true;
      try {
        const res = await fetch(form.action, { method: "POST", body: new URLSearchParams(new FormData(form)) });
        if (res.ok) {
          form.classList.add("is-done");
          status.textContent = "Thanks. You are on the waitlist. We will contact you when your account is ready.";
        } else if (res.status === 422) {
          status.textContent = "That email address does not look right.";
        } else {
          status.textContent = "Something went wrong. Please try again later.";
        }
      } catch {
        status.textContent = "Something went wrong. Please try again later.";
      } finally {
        button.disabled = false;
      }
    });
  });

  document.querySelectorAll("[data-demo-deck]").forEach((deck) => {
    const cards = [...deck.querySelectorAll("[data-reminder-demo]")];
    const controls = deck.querySelector(".demo-deck__controls");
    const previous = deck.querySelector("[data-deck-previous]");
    const next = deck.querySelector("[data-deck-next]");
    const position = deck.querySelector("[data-deck-position]");
    let current = 0;

    function showCard(index) {
      cards[current].dispatchEvent(new Event("demo-deactivate"));
      current = (index + cards.length) % cards.length;
      cards.forEach((card, i) => {
        card.hidden = i !== current;
      });
      const title = cards[current].querySelector("figcaption strong").textContent;
      position.textContent = current + 1 + " of " + cards.length;
      position.setAttribute("aria-label", position.textContent + ": " + title);
    }

    previous.addEventListener("click", () => showCard(current - 1));
    next.addEventListener("click", () => showCard(current + 1));
    controls.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      showCard(current + (event.key === "ArrowRight" ? 1 : -1));
    });

    showCard(0);
    controls.hidden = false;
  });

  // Play each conversation once as it comes into view.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches || !("IntersectionObserver" in window)) return;

  document.querySelectorAll("[data-reminder-demo]").forEach((demo) => {
    const steps = [...demo.querySelectorAll("[data-reminder-step]")];
    const controls = demo.querySelector(".reminder__controls");
    const status = demo.querySelector("[data-reminder-status]");
    const play = demo.querySelector("[data-reminder-play]");
    const title = demo.querySelector("figcaption strong").textContent;
    let step = steps.length - 1;
    let timer;

    function setButton(label) {
      play.textContent = label;
      play.setAttribute("aria-label", label + " — " + title);
    }

    function pause() {
      clearTimeout(timer);
      timer = undefined;
    }

    function show(index) {
      step = index;
      steps.forEach((item, i) => {
        item.toggleAttribute("data-pending", i > index);
      });
      if (status) status.textContent = steps[index].dataset.reminderStep;
    }

    function advance() {
      if (step === steps.length - 1) {
        pause();
        setButton("Replay");
        return;
      }

      setButton("Pause");
      const current = steps[step];
      const hold = Number(current.dataset.hold) || Math.min(2500, 750 + current.textContent.trim().length * 12);
      timer = setTimeout(() => {
        show(step + 1);
        advance();
      }, hold);
    }

    play.addEventListener("click", () => {
      if (timer !== undefined) {
        pause();
        setButton("Resume");
        return;
      }
      if (step === steps.length - 1) show(0);
      advance();
    });

    demo.addEventListener("demo-deactivate", () => {
      if (timer === undefined) return;
      pause();
      setButton("Resume");
    });

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || demo.hidden) return;
      observer.disconnect();
      controls.hidden = false;
      show(0);
      advance();
    }, { threshold: 0.25 });
    observer.observe(demo);
    reducedMotion.addEventListener("change", (event) => {
      if (!event.matches) return;
      observer.disconnect();
      pause();
      show(steps.length - 1);
      controls.hidden = true;
    });
  });
})();

// Hero roots, adapted from the deeptree.com visualizer. A new tree grows on
// every visit. Light runs from the root down to a tip when a run starts, and
// a small live branch grows there, splits, and is eventually pruned. A moving
// cursor stirs a breeze through the roots; a tap sends light down from that
// point. Colours come from the page's --muted and --accent, so the drawing
// follows the light and dark themes.
(() => {
  const stage = document.querySelector("[data-roots-stage]");
  const c = stage && stage.querySelector("[data-roots]");
  if (!c || !c.getContext) return;
  const x = c.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const text = stage.querySelector(".hero > div");
  let W, H, N, t0, narrow, rootX, rootY;
  let bx, by, ox, oy, lx, ly, ix, iy, vx, vy, par, dep, tt, du, leaf, ph, kids, glow;
  const ptr = { x: -1e4, y: -1e4, vx: 0, vy: 0, on: false };
  let pulses = [], runs = [], tips = [], flashes = [], lenAt = 20;
  let liveTarget = 3, nextCheck = 0, nextFlash = 0, nextBig = 0;
  let line = [140, 160, 185], light = [228, 184, 113];

  function rgb(name) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const m = v.match(/^#([0-9a-f]{6})$/i);
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  function readColors() {
    line = rgb("--muted") || line;
    light = rgb("--accent") || light;
  }
  const rgba = (c3, a) => "rgba(" + c3[0] + "," + c3[1] + "," + c3[2] + "," + a + ")";

  let returning = false;
  try {
    returning = !!localStorage.getItem("norns-roots");
    if (!returning) localStorage.setItem("norns-roots", "1");
  } catch (err) {}
  const seed = 1 + Math.floor(Math.random() * 2147483646);
  let rnd;
  function rng(a) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let gustAt = -1, firstGrow = true, gdx = 1, gdy = 0, gustFrom = 0, gustTo = 0, gustPower = 1, nextGust = 0;
  function launchGust(at, power) {
    const th = Math.random() * Math.PI * 2;
    gdx = Math.cos(th); gdy = Math.sin(th);
    let lo = 1e9, hi = -1e9;
    for (let k = 0; k < N; k++) {
      const pr = (bx[k] - W / 2) * gdx + (by[k] - H / 2) * gdy;
      if (pr < lo) lo = pr;
      if (pr > hi) hi = pr;
    }
    gustFrom = lo - 300; gustTo = hi + 900; gustAt = at; gustPower = power;
    nextGust = at + (gustTo - gustFrom) / 0.32 + 4000 + Math.random() * 12000;
  }

  function grow() {
    rnd = rng(seed);
    const r = c.getBoundingClientRect();
    W = r.width; H = r.height;
    if (!W || !H) return false;
    c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    narrow = W < 52 * 16;
    if (narrow) {
      rootX = W / 2;
      rootY = text ? text.getBoundingClientRect().bottom - r.top + 36 : H * 0.55;
    } else {
      rootX = W * 0.7; rootY = H * 0.1;
    }
    const L = { bx: [], by: [], par: [], dep: [], tt: [], du: [], leaf: [] };
    function node(px, py, p, d, t, dur, isLeaf) {
      L.bx.push(px); L.by.push(py); L.par.push(p); L.dep.push(d); L.tt.push(t); L.du.push(dur); L.leaf.push(isLeaf);
      return L.bx.length - 1;
    }
    // Each tree gets its own character: how wide, how bushy, how it wanders.
    const P = { wide: 0.85 + rnd() * 0.5, one: 0.2 + rnd() * 0.35, three: 0.05 + rnd() * 0.15, fan: 0.25 + rnd() * 0.2,
      pull: 0.68 + rnd() * 0.22, decay: 0.8 + rnd() * 0.08, wander: 0.3 + rnd() * 0.45, roots: rnd() < 0.5 ? 3 : rnd() < 0.5 ? 2 : 4 };
    const room = H - rootY;
    const len = Math.min(room * 0.3, W * 0.3);
    const sx = Math.max(1, Math.min(1.7, (W / room) * 0.5)) * P.wide;
    const root = node(rootX, rootY, -1, 0, 0, 0, 0);
    (function branch(from, px, py, a, l, d, t) {
      const mx = px + Math.cos(a) * l * 0.5 * sx, my = py + Math.sin(a) * l * 0.5;
      const a2 = a + (rnd() - 0.5) * P.wander;
      const nx = mx + Math.cos(a2) * l * 0.5 * sx, ny = my + Math.sin(a2) * l * 0.5;
      const dur = 300 + l * 5;
      const end = d >= 11 || l < 3.5 || ny > H * 1.1 || nx < -W * 0.1 || nx > W * 1.1;
      const m = node(mx, my, from, d, t, dur / 2, 0);
      const e = node(nx, ny, m, d, t + dur / 2, dur / 2, end ? 1 : 0);
      if (end) return;
      const r2 = rnd(), n = d < 1 ? P.roots : d > 2 && r2 < P.one ? 1 : r2 > 1 - P.three ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const spread = P.fan + rnd() * 0.35 + (d < 2 ? 0.35 : 0);
        let na = a2 + (i - (n - 1) / 2) * spread + (rnd() - 0.5) * 0.35;
        na = Math.PI / 2 + (na - Math.PI / 2) * (d < 2 ? 1 : P.pull);
        branch(e, nx, ny, na, l * (P.decay + rnd() * 0.1), d + 1, t + dur * 0.9);
      }
    })(root, rootX, rootY, Math.PI / 2, len * 0.6, 0, 0);
    N = L.bx.length;
    bx = Float32Array.from(L.bx); by = Float32Array.from(L.by); par = Int32Array.from(L.par);
    dep = Uint8Array.from(L.dep); tt = Float32Array.from(L.tt); du = Float32Array.from(L.du); leaf = Uint8Array.from(L.leaf);
    ox = new Float32Array(N); oy = new Float32Array(N); lx = new Float32Array(N); ly = new Float32Array(N);
    ix = new Float32Array(N); iy = new Float32Array(N); vx = new Float32Array(N); vy = new Float32Array(N);
    ph = new Float32Array(N); kids = [];
    for (let i = 0; i < N; i++) { ph[i] = Math.random() * 6.28; kids.push([]); if (par[i] >= 0) kids[par[i]].push(i); }
    pulses = []; runs = []; flashes = []; glow = new Float32Array(N); t0 = performance.now();
    tips = [];
    for (let j = 0; j < N; j++) if (leaf[j]) tips.push(j);
    let sum = 0;
    for (const tp of tips) { const pq = par[par[tp]]; sum += Math.hypot(bx[tp] - bx[pq], by[tp] - by[pq]); }
    lenAt = Math.max(12, Math.min(32, sum / (tips.length || 1)));
    // Live runs only start from tips that are visible and clear of the text.
    const minX = narrow ? 30 : W * 0.5;
    tips = tips.filter((j) => bx[j] > minX && bx[j] < W - 30 && by[j] > rootY && by[j] < H * 0.85);
    if (!tips.length) for (let q = 0; q < N; q++) if (leaf[q]) tips.push(q);
    if (returning || !firstGrow) t0 -= 60000;
    if (returning && firstGrow && !still) launchGust(t0 + 60000 + 150, 1);
    firstGrow = false;
    return true;
  }

  // A breeze that builds from the pointer's motion, drifts after it, and
  // washes over the roots with a soft falloff. Springs pull every joint home.
  const bz = { x: 0, y: 0, vx: 0, vy: 0, on: false }, BR = 320;
  function breeze() {
    if (ptr.on) {
      if (!bz.on) { bz.x = ptr.x; bz.y = ptr.y; bz.on = true; }
      bz.x += (ptr.x - bz.x) * 0.04; bz.y += (ptr.y - bz.y) * 0.04;
      bz.vx += (ptr.vx - bz.vx) * 0.03; bz.vy += (ptr.vy - bz.vy) * 0.03;
    }
    bz.vx *= 0.985; bz.vy *= 0.985;
    const m = Math.hypot(bz.vx, bz.vy);
    if (m > 14) { bz.vx *= 14 / m; bz.vy *= 14 / m; }
    return m;
  }
  function breezeAt(px, py) {
    const dx = px - bz.x, dy = py - bz.y;
    return Math.exp(-(dx * dx + dy * dy) / (2 * BR * BR)) * 0.0035;
  }
  function gustForce(px, py, now) {
    if (gustAt < 0) return 0;
    const g = ((px - W / 2) * gdx + (py - H / 2) * gdy - (gustFrom + (now - gustAt) * 0.32)) / 340;
    return g > -3 && g < 3 ? Math.exp(-g * g) * 0.08 * gustPower : 0;
  }
  function physics(now) {
    const push = breeze() > 0.2;
    for (let i = 1; i < N; i++) {
      const flex = Math.min(1, dep[i] / 8);
      const gf = gustForce(bx[i], by[i], now) * (0.2 + flex);
      vx[i] += gf * gdx; vy[i] += gf * gdy;
      vx[i] += Math.sin(now * 0.004 + ph[i]) * 0.004 * flex;
      if (push) { const f = breezeAt(bx[i], by[i]) * (0.2 + flex); vx[i] += bz.vx * f; vy[i] += bz.vy * f; }
      vx[i] = (vx[i] - lx[i] * 0.03) * 0.93; vy[i] = (vy[i] - ly[i] * 0.03) * 0.93;
      lx[i] += vx[i]; ly[i] += vy[i];
      const p = par[i];
      ix[i] += (ox[p] * 0.97 - ix[i]) * 0.2; iy[i] += (oy[p] * 0.97 - iy[i]) * 0.2;
      ox[i] = ix[i] + lx[i]; oy[i] = iy[i] + ly[i];
    }
    if (gustAt > 0 && gustFrom + (now - gustAt) * 0.32 > gustTo) gustAt = -1;
    if (gustAt < 0 && now - t0 > 6000 && now > nextGust) launchGust(now, 0.5 + Math.random() * 0.3);
    ptr.vx *= 0.8; ptr.vy *= 0.8;
  }

  function subtreeDistances(top) {
    const dist = new Float32Array(N).fill(-1), stack = [top];
    let max = 0;
    dist[top] = 0;
    while (stack.length) {
      const n = stack.pop();
      for (const ch of kids[n]) {
        dist[ch] = dist[n] + Math.hypot(bx[ch] - bx[n], by[ch] - by[n]);
        if (dist[ch] > max) max = dist[ch];
        stack.push(ch);
      }
    }
    return { dist, max };
  }
  function pulse(px, py) {
    let best = -1, bd = 70 * 70;
    for (let i = 0; i < N; i++) {
      const dx = bx[i] + ox[i] - px, dy = by[i] + oy[i] - py, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = i; }
    }
    if (best < 0) return;
    const { dist, max } = subtreeDistances(best);
    pulses.push({ s: performance.now(), dist, max });
    if (pulses.length > 5) pulses.shift();
  }

  // Live runs: light travels from the root to a tip and a branch grows there.
  // Each live end splits or dies off over time; a run's tree is pruned back
  // when its time is up, and another run starts elsewhere.
  const MAXLVL = 5, PRUNE = 1650, SPEED = 0.3, TRAIL = 120;
  function sprout(parent, anchor, ang, lvl, at) {
    const l = lenAt * (0.9 + Math.random() * 0.7) * Math.pow(0.84, lvl);
    const s = { p: parent, a: anchor, ang, len: l, lvl, born: at, dur: 500 + l * 28,
      kids: 0, dead: 0, fl: -1e9, lx: 0, ly: 0, vx: 0, vy: 0, sx: 0, sy: 0, ex: 0, ey: 0, ph: Math.random() * 6.28 };
    if (parent) parent.kids++;
    else s.end = at + 15000 + Math.random() * 25000;
    runs.push(s);
    return s;
  }
  function startRun(now) {
    let leafAt = -1, far = -1;
    for (let k = 0; k < 8; k++) {
      const cand = tips[Math.floor(Math.random() * tips.length)];
      let near = 1e9;
      for (const r of runs) if (!r.p) near = Math.min(near, Math.hypot(bx[r.a] - bx[cand], by[r.a] - by[cand]));
      if (near > far) { far = near; leafAt = cand; }
    }
    const dist = new Float32Array(N).fill(-1), path = [];
    for (let k = leafAt; k >= 0; k = par[k]) path.push(k);
    dist[0] = 0;
    for (let i = path.length - 2; i >= 0; i--) { const n = path[i], pp = par[n]; dist[n] = dist[pp] + Math.hypot(bx[n] - bx[pp], by[n] - by[pp]); }
    pulses.push({ s: now, dist, max: dist[leafAt] });
    if (pulses.length > 8) pulses.shift();
    const pa = par[leafAt], ang = Math.atan2(by[leafAt] - by[pa], bx[leafAt] - bx[pa]);
    sprout(null, leafAt, ang + (Math.random() - 0.5) * 0.6, 0, now + dist[leafAt] / SPEED);
  }
  const runRoot = (s) => { while (s.p) s = s.p; return s; };
  const liveCount = () => runs.filter((r) => !r.p && !r.dead).length;
  function prune(now, top) {
    if (!top) {
      const pool = runs.filter((r) => r.kids && !r.dead && r.p);
      if (!pool.length) return;
      top = pool[Math.floor(Math.random() * pool.length)];
    }
    const set = runs.filter((r0) => { let r = r0; while (r && r !== top) r = r.p; return !!r; });
    for (const n of set) n.hh = 0;
    for (let b = set.length - 1; b >= 0; b--) { const n = set[b]; if (n !== top && n.p.hh < n.hh + 1) n.p.hh = n.hh + 1; }
    for (const n of set) if (!n.dead || n.dead > now) n.dead = now + n.hh * 220;
  }
  function lifecycle(now) {
    if (liveCount() < liveTarget) startRun(now);
    for (let i = 0, n = runs.length; i < n; i++) {
      const s = runs[i];
      if (s.dead || s.kids || now - s.born - s.dur < 1100) continue;
      const r = Math.random();
      if (s.lvl < MAXLVL && r < 0.36 - s.lvl * 0.04) {
        const w = Math.random(), m = w < 0.4 ? 1 : w < 0.72 ? 2 : w < 0.88 ? 3 : w < 0.96 ? 4 : 5;
        const fan = 0.35 + m * 0.12;
        for (let j = 0; j < m; j++) {
          let na = s.ang + (m > 1 ? (j / (m - 1) - 0.5) * fan * 2 : 0) + (Math.random() - 0.5) * 0.4;
          na = Math.PI / 2 + (na - Math.PI / 2) * 0.85;
          sprout(s, -1, na, s.lvl + 1, now + Math.random() * 400);
        }
      } else if (r > 1 - (0.05 + s.lvl * 0.035)) s.dead = now;
    }
    if (Math.random() < 0.12) prune(now);
    for (const rt of runs) if (!rt.p && !rt.dead && now > rt.end) prune(now, rt);
    for (let z = runs.length - 1; z >= 0; z--) {
      const d = runs[z];
      if (d.dead && now - d.dead > PRUNE) { if (d.p) d.p.kids--; runs.splice(z, 1); }
    }
  }
  // Activity: now and then a limb lights up, sweeping down from its fork.
  function bigFlash(now) {
    const want = 1 + Math.floor(Math.random() * 3), pool = [];
    for (let i = 1; i < N; i++) if (dep[i] === want && dep[par[i]] < want) pool.push(i);
    if (!pool.length) return;
    const top = pool[Math.floor(Math.random() * pool.length)];
    const { dist } = subtreeDistances(top), set = [], dl = [];
    for (let i = 0; i < N; i++) if (dist[i] >= 0) { set.push(i); dl.push(dist[i] / 0.35); }
    flashes.push({ s: now, set, dl, len: 2600 });
    if (flashes.length > 6) flashes.shift();
    for (const r of runs) { const rr = runRoot(r); if (dist[rr.a] >= 0) r.fl = now + dist[rr.a] / 0.35; }
  }
  function flash(now) {
    if (now > nextBig) { nextBig = now + 14000 + Math.random() * 16000; bigFlash(now); return; }
    if (runs.length && Math.random() < 0.35) {
      const s = runs[Math.floor(Math.random() * runs.length)];
      for (const r0 of runs) { let r = r0; while (r && r !== s) r = r.p; if (r) r0.fl = now; }
      return;
    }
    let cand = 0;
    for (let k = 0; k < 20; k++) { cand = 1 + Math.floor(Math.random() * (N - 1)); if (dep[cand] >= 2) break; }
    const set = [cand], stack = [cand];
    while (stack.length) for (const ch of kids[stack.pop()]) { set.push(ch); stack.push(ch); }
    flashes.push({ s: now, set });
    if (flashes.length > 6) flashes.shift();
  }

  const depthAlpha = (d) => Math.max(0.05, 0.42 - d * 0.034);
  const depthWidth = (d) => Math.max(0.4, 1.5 - d * 0.14);

  function liveBranches(now) {
    const push = Math.hypot(bz.vx, bz.vy) > 0.2;
    for (const s of runs) {
      if (s.p) { s.sx = s.p.ex; s.sy = s.p.ey; } else { s.sx = bx[s.a] + ox[s.a]; s.sy = by[s.a] + oy[s.a]; }
      if (!still) {
        const gf = gustForce(s.ex, s.ey, now);
        s.vx += gf * gdx; s.vy += gf * gdy;
        s.vx += Math.sin(now * 0.004 + s.ph) * 0.004;
        if (push) { const f = breezeAt(s.ex, s.ey) * 1.2; s.vx += bz.vx * f; s.vy += bz.vy * f; }
        s.vx = (s.vx - s.lx * 0.03) * 0.93; s.vy = (s.vy - s.ly * 0.03) * 0.93; s.lx += s.vx; s.ly += s.vy;
      }
      let k = Math.max(0, Math.min(1, (now - s.born) / s.dur));
      k = 1 - (1 - k) * (1 - k);
      s.ex = s.sx + (Math.cos(s.ang) * s.len + s.lx) * k; s.ey = s.sy + (Math.sin(s.ang) * s.len + s.ly) * k;
      if (k <= 0) continue;
      const ps = s.dead ? now - s.dead : -1, fade = ps < 350 ? 1 : Math.max(0, 1 - (ps - 350) / (PRUNE - 350));
      const d = dep[runRoot(s).a] + 1 + s.lvl;
      x.strokeStyle = rgba(line, depthAlpha(d) * fade);
      x.lineWidth = depthWidth(d);
      x.beginPath(); x.moveTo(s.sx, s.sy); x.lineTo(s.ex, s.ey); x.stroke();
      const hl = Math.max(k < 1 ? 1 : Math.max(0, 1 - (now - s.born - s.dur) / 1100), now < s.fl ? 0 : Math.max(0, 1 - (now - s.fl) / 1000));
      if (ps >= 0) {
        // Being pruned: a brief flash, then it cools to red as it fades.
        const pa = ps < 350 ? 1 : fade * 0.75;
        x.strokeStyle = ps < 350 ? rgba(light, pa * 0.6) : rgba([200, 70, 55], pa * 0.5);
        x.lineWidth = Math.max(1, 2 - s.lvl * 0.15);
        x.beginPath(); x.moveTo(s.sx, s.sy); x.lineTo(s.ex, s.ey); x.stroke();
      } else if (hl > 0.01) {
        x.strokeStyle = rgba(light, hl * hl * 0.55 * fade);
        x.lineWidth = Math.max(0.9, 1.8 - s.lvl * 0.15);
        x.beginPath(); x.moveTo(s.sx, s.sy); x.lineTo(s.ex, s.ey); x.stroke();
      }
      if (!s.kids && k >= 1 && ps < 0) {
        const age = now - s.born - s.dur, fl = Math.max(0, 1 - age / 900, now < s.fl ? 0 : 1 - (now - s.fl) / 1200);
        const a = ((0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now / 900 + s.ph))) * 0.3 + fl * 0.8) * fade, rad = 1.2 + fl * 1.8;
        x.fillStyle = rgba(light, Math.min(1, a) * 0.15);
        x.beginPath(); x.arc(s.ex, s.ey, rad * 2.4, 0, 6.29); x.fill();
        x.fillStyle = rgba(light, Math.min(1, a) * 0.8);
        x.beginPath(); x.arc(s.ex, s.ey, rad, 0, 6.29); x.fill();
      }
    }
  }

  // Keep the text readable: fade the drawing out behind it and at the edges.
  function mask() {
    x.globalCompositeOperation = "destination-out";
    if (narrow) {
      const g = x.createLinearGradient(0, rootY - 40, 0, rootY);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(0, 0, W, rootY);
    } else {
      const g = x.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.36, "rgba(0,0,0,0.92)"); g.addColorStop(0.54, "rgba(0,0,0,0)");
      g.addColorStop(0.94, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.8)");
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    const b = x.createLinearGradient(0, H * 0.78, 0, H);
    b.addColorStop(0, "rgba(0,0,0,0)"); b.addColorStop(1, "rgba(0,0,0,1)");
    x.fillStyle = b; x.fillRect(0, H * 0.78, W, H * 0.22);
    x.globalCompositeOperation = "source-over";
  }

  function frame(now) {
    if (!N) return;
    const e = now - t0, t = still ? 1e9 : 1.2 * e + (e * e) / 3750;
    if (!still) physics(now);
    x.clearRect(0, 0, W, H);
    x.lineCap = "round";
    if (!still) {
      glow.fill(0);
      for (let f = flashes.length - 1; f >= 0; f--) {
        const F = flashes[f], fl = F.len || 1600;
        if (F.dl) {
          let alive = false;
          for (let fi = 0; fi < F.set.length; fi++) {
            const since = now - F.s - F.dl[fi];
            if (since < fl) alive = true;
            if (since < 0) continue;
            let fb = 1 - since / fl;
            if (fb <= 0) continue;
            fb *= fb;
            if (glow[F.set[fi]] < fb) glow[F.set[fi]] = fb;
          }
          if (!alive) flashes.splice(f, 1);
          continue;
        }
        let fa = 1 - (now - F.s) / fl;
        if (fa <= 0) { flashes.splice(f, 1); continue; }
        fa *= fa;
        for (const n of F.set) if (glow[n] < fa) glow[n] = fa;
      }
    }
    // The roots: one path per depth, since each depth shares a look.
    for (let dd = 0; dd <= 11; dd++) {
      x.beginPath();
      for (let i = 1; i < N; i++) {
        if (dep[i] !== dd) continue;
        let k = (t - tt[i]) / du[i];
        if (k <= 0) continue;
        if (k > 1) k = 1;
        const p = par[i], xa = bx[p] + ox[p], ya = by[p] + oy[p];
        x.moveTo(xa, ya); x.lineTo(xa + (bx[i] + ox[i] - xa) * k, ya + (by[i] + oy[i] - ya) * k);
      }
      x.strokeStyle = rgba(line, depthAlpha(dd));
      x.lineWidth = depthWidth(dd);
      x.stroke();
    }
    // Light on top: flashes and pulses.
    for (let i = 1; i < N; i++) {
      if (glow[i] <= 0.01 && !pulses.length) continue;
      let k = (t - tt[i]) / du[i];
      if (k <= 0) continue;
      if (k > 1) k = 1;
      const p = par[i], x0 = bx[p] + ox[p], y0 = by[p] + oy[p];
      const x1 = x0 + (bx[i] + ox[i] - x0) * k, y1 = y0 + (by[i] + oy[i] - y0) * k;
      if (glow[i] > 0.01) {
        x.strokeStyle = rgba(light, glow[i] * 0.45);
        x.lineWidth = Math.max(0.8, 2 - dep[i] * 0.15);
        x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
      }
      for (const P of pulses) {
        const di = P.dist[i];
        if (di < 0) continue;
        const g = 1 - ((now - P.s) * SPEED - di) / TRAIL;
        if (g <= 0 || g > 1.15) continue;
        x.strokeStyle = rgba(light, Math.min(1, g) * 0.7);
        x.lineWidth = Math.max(0.9, 2.2 - dep[i] * 0.15);
        x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
      }
    }
    // Tips stay faintly lit; only some twinkle, or they blur into a band.
    for (let j = 0; j < N; j++) {
      if (!leaf[j]) continue;
      if (j % 3 && glow[j] <= 0.01 && !pulses.length) continue;
      const age = t - tt[j] - du[j];
      if (age <= 0) continue;
      let a = Math.max(Math.min(1, age / 800) * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now / 900 + ph[j]))) * 0.25, glow[j]), rad = 1 + glow[j];
      for (const P of pulses) {
        const dj = P.dist[j];
        if (dj < 0) continue;
        const since = (now - P.s) * SPEED - dj;
        if (since > 0 && since < 900) { const h = 1 - since / 900; a = Math.max(a, h); rad = 1 + h * 1.5; }
      }
      x.fillStyle = rgba(light, a * 0.7);
      x.beginPath(); x.arc(bx[j] + ox[j], by[j] + oy[j], rad, 0, 6.29); x.fill();
    }
    if (!still) {
      if (e > 3200 && now > nextCheck) { lifecycle(now); nextCheck = now + 1200; }
      if (e > 3600 && !nextBig) nextBig = now + 8000 + Math.random() * 8000;
      if (e > 3600 && now > nextFlash) { flash(now); nextFlash = now + 1500 + Math.random() * 3500; }
      liveBranches(now);
    }
    // The root itself.
    x.fillStyle = rgba(light, 0.9);
    x.beginPath(); x.arc(rootX + ox[0], rootY + oy[0], 3.5, 0, 6.29); x.fill();
    for (let z = pulses.length - 1; z >= 0; z--)
      if ((now - pulses[z].s) * SPEED > pulses[z].max + 900 * SPEED + TRAIL) pulses.splice(z, 1);
    mask();
    if (!still) requestAnimationFrame(frame);
  }

  if (!still) {
    let down = null;
    const local = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    stage.addEventListener("pointermove", (e) => {
      const [px, py] = local(e);
      if (ptr.on) { ptr.vx += px - ptr.x; ptr.vy += py - ptr.y; }
      ptr.x = px; ptr.y = py; ptr.on = true;
    }, { passive: true });
    stage.addEventListener("pointerdown", (e) => {
      const [px, py] = local(e);
      ptr.x = px; ptr.y = py; ptr.on = true; down = { x: px, y: py };
    }, { passive: true });
    stage.addEventListener("pointerup", (e) => {
      const [px, py] = local(e);
      if (down && Math.hypot(px - down.x, py - down.y) < 10 && !(e.target.closest && e.target.closest("a, button"))) pulse(px, py);
      down = null;
      if (e.pointerType !== "mouse") ptr.on = false;
    }, { passive: true });
    stage.addEventListener("pointerleave", () => { ptr.on = false; });
  }

  // Real numbers from Norns Cloud, when they're reachable. The live branches
  // follow the number of active runs.
  const statsLine = stage.querySelector("[data-roots-stats]");
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const plural = (n, one, many) => fmt(n) + " " + (n === 1 ? one : many);
  function span(sec) {
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    return d ? d + "d " + h + "h" : h ? h + "h " + m + "m" : Math.max(1, m) + "m";
  }
  function loadStats() {
    fetch("https://cloud.nornscode.com/api/v1/public/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (!s) return;
        if (typeof s.active_runs === "number") liveTarget = Math.max(1, Math.min(12, s.active_runs));
        if (!statsLine || typeof s.runs !== "number") return;
        const parts = [];
        if (typeof s.agents === "number") parts.push(plural(s.agents, "agent", "agents"));
        if (typeof s.active_runs === "number") parts.push(plural(s.active_runs, "active run", "active runs"));
        parts.push(plural(s.runs, "total run", "total runs"));
        if (s.longest_run_seconds > 0) parts.push("longest run " + span(s.longest_run_seconds));
        statsLine.textContent = parts.join(" · ");
        statsLine.hidden = false;
      })
      .catch(() => {});
  }
  loadStats();
  setInterval(loadStats, 60000);

  let rt;
  function regrow() { readColors(); if (grow() && still) frame(0); }
  new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(regrow, 150); }).observe(stage);
  new MutationObserver(() => { readColors(); if (still) frame(0); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  readColors();
  if (grow()) requestAnimationFrame(frame);
})();
