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

// Hero roots: a seeded branching drawing. One run at the top splits into
// branches over time; a few accent paths carry a pulse from root to tip.
(() => {
  const canvas = document.querySelector("[data-roots]");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A branch is a polyline; each point carries its distance from the root.
  let branches = [], paths = [], maxD = 1, w = 0, h = 0, start = 0, frame = 0, root = [0, 0];

  function build() {
    const rand = rng(11);
    branches = [];
    const leaves = [];
    const step = Math.max(5, h / 80);
    root = [w * 0.5, h * 0.05];
    function grow(x, y, angle, depth, d, parent) {
      const b = { pts: [[x, y, d]], depth, parent, accent: false };
      branches.push(b);
      const n = 5 + Math.floor(rand() * 9);
      for (let i = 0; i < n; i++) {
        angle += (rand() - 0.5) * 0.3 + (Math.PI / 2 - angle) * 0.05;
        x += Math.cos(angle) * step;
        y += Math.sin(angle) * step;
        d += step;
        b.pts.push([x, y, d]);
        if (y > h || x < 0 || x > w) { leaves.push(b); return; }
      }
      if (depth >= 6) { leaves.push(b); return; }
      const kids = depth < 1 ? 3 : 2;
      for (let k = 0; k < kids; k++) {
        const spread = (k - (kids - 1) / 2) * (0.55 + rand() * 0.3) * (depth < 2 ? 1.25 : 1);
        grow(x, y, angle + spread, depth + 1, d, b);
      }
    }
    grow(root[0], root[1], Math.PI / 2, 0, 0, null);
    maxD = Math.max(...branches.map((b) => b.pts[b.pts.length - 1][2]));
    // light up a few root-to-tip paths, spread across the width
    const deep = leaves.filter((l) => l.depth >= 4).sort((a, b) => a.pts.at(-1)[0] - b.pts.at(-1)[0]);
    paths = [];
    [0.12, 0.42, 0.68, 0.9].forEach((q, i) => {
      const leaf = deep[Math.floor(q * (deep.length - 1))];
      if (!leaf) return;
      const pts = [];
      for (let b = leaf; b; b = b.parent) { b.accent = true; pts.unshift(...b.pts); }
      paths.push({ pts, offset: i * 0.27 });
    });
  }

  function colors() {
    const cs = getComputedStyle(document.documentElement);
    return { line: cs.getPropertyValue("--muted").trim(), accent: cs.getPropertyValue("--accent").trim() };
  }

  function stroke(b, reach) {
    ctx.beginPath();
    ctx.moveTo(b.pts[0][0], b.pts[0][1]);
    for (const [x, y, d] of b.pts) { if (d > reach) break; ctx.lineTo(x, y); }
    ctx.stroke();
  }

  function draw(now) {
    const c = colors();
    const grown = reduce ? 1 : Math.min(1, (now - start) / 3000);
    const reach = (1 - Math.pow(1 - grown, 2)) * maxD;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const accent of [false, true]) {
      ctx.strokeStyle = accent ? c.accent : c.line;
      for (const b of branches) {
        if (b.accent !== accent || b.pts[0][2] > reach) continue;
        ctx.globalAlpha = accent ? 0.8 : Math.max(0.14, 0.5 - b.depth * 0.06);
        ctx.lineWidth = Math.max(0.7, 2 - b.depth * 0.22);
        stroke(b, reach);
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(root[0], root[1], 4, 0, Math.PI * 2);
    ctx.fill();
    if (!reduce && grown >= 1) {
      for (const p of paths) {
        const t = (now / 6000 + p.offset) % 1;
        const [x, y] = p.pts[Math.floor(t * (p.pts.length - 1))];
        ctx.globalAlpha = 0.25;
        ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // fade the edges into the page
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-out";
    const fade = ctx.createLinearGradient(0, 0, w, 0);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(0.12, "rgba(0,0,0,0)");
    fade.addColorStop(0.88, "rgba(0,0,0,0)");
    fade.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    const bottom = ctx.createLinearGradient(0, h * 0.75, 0, h);
    bottom.addColorStop(0, "rgba(0,0,0,0)");
    bottom.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = bottom;
    ctx.fillRect(0, h * 0.75, w, h * 0.25);
    ctx.globalCompositeOperation = "source-over";
    if (!reduce) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    w = r.width; h = r.height;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    cancelAnimationFrame(frame);
    start = performance.now();
    frame = requestAnimationFrame(draw);
  }

  new ResizeObserver(resize).observe(canvas);
  new MutationObserver(() => { if (reduce) requestAnimationFrame(draw); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();
