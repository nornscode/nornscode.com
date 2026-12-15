// Mimir page: step through the walkthrough and light up the matching
// lines of the run's event log. Without JS every step and event shows.
(() => {
  document.querySelectorAll("[data-walk]").forEach((walk) => {
    const steps = [...walk.querySelectorAll("[data-walk-steps] > li")];
    const events = [...walk.querySelectorAll(".evlog li[data-at]")];
    const controls = walk.querySelector("[data-walk-controls]");
    const prev = walk.querySelector("[data-walk-prev]");
    const next = walk.querySelector("[data-walk-next]");
    const status = walk.querySelector("[data-walk-status]");
    if (!steps.length) return;

    let current = 0;

    function show(index) {
      current = Math.max(0, Math.min(steps.length - 1, index));
      const at = Number(steps[current].dataset.step);
      steps.forEach((step, i) => {
        step.classList.toggle("is-current", i === current);
        if (i === current) step.setAttribute("aria-current", "step");
        else step.removeAttribute("aria-current");
      });
      events.forEach((ev) => {
        const n = Number(ev.dataset.at);
        ev.dataset.state = n < at ? "past" : n === at ? "now" : "future";
      });
      prev.disabled = current === 0;
      next.disabled = current === steps.length - 1;
      status.textContent = `Step ${current + 1} of ${steps.length}`;
    }

    steps.forEach((step, i) => {
      step.tabIndex = 0;
      step.addEventListener("click", () => show(i));
      step.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          show(i);
        }
      });
    });
    prev.addEventListener("click", () => show(current - 1));
    next.addEventListener("click", () => show(current + 1));

    controls.hidden = false;
    walk.classList.add("is-live");
    show(0);
  });
})();
