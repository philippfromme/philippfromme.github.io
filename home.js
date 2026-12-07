const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const characters = "abcdefghijklmnopqrstuvwxyz";

for (const link of document.querySelectorAll(".home-title a")) {
  const text = link.textContent;
  const original = document.createElement("span");
  original.className = "scramble-original";
  original.textContent = text;
  const visual = document.createElement("span");
  visual.className = "scramble-visual";
  visual.setAttribute("aria-hidden", "true");
  link.classList.add("scramble-link");
  link.replaceChildren(original, visual);
  let frame = 0;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    link.classList.remove("is-scrambling");
    visual.textContent = text;
  }

  function scramble() {
    reset();
    if (reducedMotion.matches) return;
    let start;
    let updated = -Infinity;
    link.classList.add("is-scrambling");
    function tick(time) {
      start ??= time;
      const progress = (time - start) / 400;
      if (progress >= 1) return reset();
      if (time - updated >= 30) {
        const revealed = Math.floor(Math.max(0, (progress - .15) / .85) * text.length);
        visual.textContent = [...text].map((letter, index) => index < revealed
          ? letter : characters[Math.floor(Math.random() * characters.length)]).join("");
        updated = time;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  link.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") scramble();
  });
  link.addEventListener("pointerleave", reset);
  link.addEventListener("focus", scramble);
  link.addEventListener("blur", reset);
  reducedMotion.addEventListener("change", reset);
}
