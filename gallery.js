const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const renderers = new WeakMap();
const visiblePhotos = "IntersectionObserver" in window
  ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const renderer = renderers.get(entry.target);
      if (entry.isIntersecting) renderer.activate();
      else renderer.deactivate();
    }
  }, { rootMargin: "350px" })
  : null;

function hashString(value) {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function noise(value) {
  let x = value >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
}

for (const photo of document.querySelectorAll(".photo")) {
  const art = photo.querySelector(".photo-art");
  const image = art.querySelector("img");
  const canvas = art.querySelector("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) continue;

  const seed = hashString(photo.dataset.id);
  const pointer = { x: 0, y: 0 };
  let width = 0;
  let height = 0;
  let strength = 0;
  let targetStrength = 0;
  let frame = 0;
  let active = false;

  function draw() {
    if (!active || !image.naturalWidth || !width || !height) return;

    const imageRatio = image.naturalWidth / image.naturalHeight;
    const frameRatio = width / height;
    const cropWidth = imageRatio > frameRatio ? image.naturalHeight * frameRatio : image.naturalWidth;
    const cropHeight = imageRatio > frameRatio ? image.naturalHeight : image.naturalWidth / frameRatio;
    const cropX = (image.naturalWidth - cropWidth) / 2;
    const cropY = (image.naturalHeight - cropHeight) / 2;
    const columns = frameRatio > 1.4 ? 9 : 6;
    const rows = frameRatio > 1.4 ? 5 : 7;

    context.fillStyle = "#182018";
    context.fillRect(0, 0, width, height);

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const cell = row * columns + column;
        const x = column * width / columns;
        const y = row * height / rows;
        const cellWidth = width / columns;
        const cellHeight = height / rows;
        const sourceWidth = cropWidth / columns;
        const sourceHeight = cropHeight / rows;
        const fragmented = noise(seed + cell * 17) > .67;
        const staticX = fragmented ? (noise(seed + cell * 29) - .5) * cropWidth * .22 : 0;
        const staticY = fragmented ? (noise(seed + cell * 41) - .5) * cropHeight * .12 : 0;
        const centerX = (x + cellWidth / 2 - pointer.x) / width;
        const centerY = (y + cellHeight / 2 - pointer.y) / height;
        const proximity = Math.max(0, 1 - Math.hypot(centerX, centerY) / .55);
        const liveX = (noise(seed + cell * 53) - .5) * cropWidth * .4 * proximity * strength;
        const liveY = (noise(seed + cell * 67) - .5) * cropHeight * .12 * proximity * strength;
        const sourceX = clamp(cropX + column * sourceWidth + staticX + liveX, cropX, cropX + cropWidth - sourceWidth);
        const sourceY = clamp(cropY + row * sourceHeight + staticY + liveY, cropY, cropY + cropHeight - sourceHeight);

        context.drawImage(
          image, sourceX, sourceY, sourceWidth, sourceHeight,
          x, y, cellWidth - .7, cellHeight - .7
        );
      }
    }

    context.fillStyle = "rgba(31, 63, 28, .12)";
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 3; i++) {
      const lineY = noise(seed + i * 101) * height;
      const lineX = noise(seed + i * 113) * width * .7;
      context.fillStyle = i === 1 ? "rgba(215, 237, 101, .8)" : "rgba(230, 245, 220, .45)";
      context.fillRect(lineX, lineY, width * (i === 1 ? .08 : .2), 1);
    }
    art.classList.add("is-rendered");
  }

  function resize() {
    if (!active) return;
    const bounds = art.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    draw();
  }

  function animate() {
    frame = 0;
    if (!active) return;
    strength += (targetStrength - strength) * .17;
    if (Math.abs(targetStrength - strength) < .01) strength = targetStrength;
    draw();
    if (strength !== targetStrength) frame = requestAnimationFrame(animate);
  }

  function activate() {
    if (active) return;
    active = true;
    resize();
  }

  function deactivate() {
    if (!active) return;
    active = false;
    targetStrength = 0;
    strength = 0;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    canvas.width = 0;
    canvas.height = 0;
    art.classList.remove("is-rendered");
  }

  if (finePointer.matches && !reducedMotion.matches) {
    art.addEventListener("pointermove", (event) => {
      const bounds = art.getBoundingClientRect();
      pointer.x = event.clientX - bounds.left;
      pointer.y = event.clientY - bounds.top;
      targetStrength = 1;
      if (!frame) frame = requestAnimationFrame(animate);
    });
    art.addEventListener("pointerleave", () => {
      targetStrength = 0;
      if (!frame) frame = requestAnimationFrame(animate);
    });
  }

  image.addEventListener("load", resize);
  new ResizeObserver(resize).observe(art);
  if (visiblePhotos) {
    renderers.set(art, { activate, deactivate });
    visiblePhotos.observe(art);
  } else {
    activate();
  }
}

const links = [...document.querySelectorAll(".photo-link")];
const viewer = document.querySelector("#image-viewer");
const viewerImage = viewer.querySelector("img");
const viewerTitle = viewer.querySelector("h2");
const viewerCounter = viewer.querySelector("[data-counter]");
let currentLinks = [];
let currentIndex = 0;

function showImage(index) {
  currentIndex = (index + currentLinks.length) % currentLinks.length;
  const link = currentLinks[currentIndex];
  viewerImage.src = link.href;
  viewerImage.alt = link.querySelector("img").alt;
  viewerTitle.textContent = link.dataset.title;
  viewerCounter.textContent = `${currentIndex + 1} / ${currentLinks.length}`;
  if (!viewer.open) viewer.showModal();
  document.body.classList.add("viewer-open");
}

if (links.length && typeof viewer.showModal === "function") {
  links.forEach((link) => link.addEventListener("click", (event) => {
    event.preventDefault();
    currentLinks = [...link.closest(".collection").querySelectorAll(".photo-link")];
    showImage(currentLinks.indexOf(link));
  }));
  viewer.querySelector("[data-close]").addEventListener("click", () => viewer.close());
  viewer.querySelector("[data-previous]").addEventListener("click", () => showImage(currentIndex - 1));
  viewer.querySelector("[data-next]").addEventListener("click", () => showImage(currentIndex + 1));
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") showImage(currentIndex - 1);
    if (event.key === "ArrowRight") showImage(currentIndex + 1);
  });
  viewer.addEventListener("close", () => {
    document.body.classList.remove("viewer-open");
    viewerImage.removeAttribute("src");
  });
}
