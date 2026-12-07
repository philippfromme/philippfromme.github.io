const runway = document.querySelector(".series-runway");
const stage = runway.querySelector(".series-stage");
const canvas = runway.querySelector("canvas");
const fallback = runway.querySelector(".series-fallback");
const counter = document.querySelector("#frame-counter");
const overview = document.querySelector("#series-overview");
const overviewToggle = document.querySelector(".overview-toggle");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

function createRenderer(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false });
  if (!gl) return null;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    return shader;
  }

  const vertex = compile(gl.VERTEX_SHADER, `
    attribute vec2 position;
    uniform vec4 rectangle;
    uniform vec2 viewport;
    uniform vec2 tilt;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x, 1.0 - position.y);
      vec2 local = (position - 0.5) * rectangle.zw * viewport * 0.5;
      vec3 rotated = vec3(local.x, local.y * cos(tilt.x), local.y * sin(tilt.x));
      rotated = vec3(rotated.x * cos(tilt.y) + rotated.z * sin(tilt.y),
        rotated.y, -rotated.x * sin(tilt.y) + rotated.z * cos(tilt.y));
      float perspective = 1.0 - rotated.z / 1200.0;
      vec2 center = rectangle.xy + rectangle.zw * 0.5;
      gl_Position = vec4(center * perspective + rotated.xy * 2.0 / viewport, 0.0, perspective);
    }
  `);
  const fragment = compile(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D photo;
    uniform float drift;
    uniform float opacity;
    varying vec2 uv;
    void main() {
      float band = floor(uv.y * 19.0);
      float signal = fract(sin(band * 12.9898) * 437.58) - 0.5;
      vec2 sampleUV = vec2(clamp(uv.x + signal * drift, 0.0, 1.0), uv.y);
      gl_FragColor = vec4(texture2D(photo, sampleUV).rgb, opacity);
    }
  `);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const rectangle = gl.getUniformLocation(program, "rectangle");
  const viewport = gl.getUniformLocation(program, "viewport");
  const tilt = gl.getUniformLocation(program, "tilt");
  const drift = gl.getUniformLocation(program, "drift");
  const opacity = gl.getUniformLocation(program, "opacity");

  function upload(image) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return texture;
  }

  function clear(width, height) {
    const density = Math.min(devicePixelRatio || 1, 2, 2560 / Math.max(width, height));
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function draw(texture, width, height, imageWidth, imageHeight, verticalOffset, distortion, alpha, tiltX = 0, tiltY = 0) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform4f(rectangle, -imageWidth / width, (-imageHeight - 2 * verticalOffset) / height,
      2 * imageWidth / width, 2 * imageHeight / height);
    gl.uniform1f(drift, distortion);
    gl.uniform1f(opacity, alpha);
    gl.uniform2f(viewport, width, height);
    gl.uniform2f(tilt, tiltX, tiltY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return { upload, clear, draw, remove: (texture) => gl.deleteTexture(texture) };
}

async function start() {
  const response = await fetch(runway.dataset.manifest);
  if (!response.ok) throw new Error("Unable to load the series");
  const { photos } = await response.json();
  let renderer;
  try { renderer = createRenderer(canvas); } catch (error) { console.warn(error); }

  const cache = new Map();
  const photoHashes = photos.map((photo) => `#photo-${photo.id}`);
  const lastIndex = photos.length - 1;
  let frame = 0;
  let activeIndex = -1;
  let urlTimer;
  let layoutDistance;
  let anchoredIndex = 0;
  const tilt = { x: 0, y: 0, targetX: 0, targetY: 0 };
  let tiltTime = 0;
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(render);
  };
  const scrollDistance = () => Math.max(1, runway.offsetHeight - stage.clientHeight);
  const framePosition = (distance) => Math.max(0, Math.min(1, scrollY / distance)) * lastIndex;

  function resetTilt() {
    tilt.targetX = tilt.targetY = 0;
    schedule();
  }

  stage.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || !finePointer.matches || reducedMotion.matches || overview.open) return;
    const bounds = stage.getBoundingClientRect();
    const clamp = (value) => Math.max(-1, Math.min(1, value));
    // At most three degrees, with the photograph's center as the pivot.
    tilt.targetX = clamp((event.clientY - bounds.top) / bounds.height * 2 - 1) * .05236;
    tilt.targetY = clamp((event.clientX - bounds.left) / bounds.width * 2 - 1) * .05236;
    schedule();
  }, { passive: true });
  stage.addEventListener("pointerleave", resetTilt);
  addEventListener("blur", resetTilt);
  finePointer.addEventListener("change", resetTilt);

  function scrollToFrame(index, distance = scrollDistance()) {
    layoutDistance = distance;
    anchoredIndex = index;
    scrollTo({ top: lastIndex ? distance * index / lastIndex : 0, behavior: "auto" });
  }

  function openLinkedPhoto() {
    clearTimeout(urlTimer);
    const index = photoHashes.indexOf(location.hash);
    if (index >= 0) scrollToFrame(index);
    schedule();
  }

  function updatePhotoLink(index) {
    clearTimeout(urlTimer);
    const hash = photoHashes[index];
    if (location.hash === hash) return;
    // Let fast scrolling settle before replacing the current history entry.
    urlTimer = setTimeout(() => history.replaceState(history.state, "", hash), 180);
  }

  function navigateWithArrows(event) {
    if (overview.open) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.closest("input, textarea, select"))) return;

    let direction;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") direction = 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") direction = -1;
    else return;

    if (lastIndex <= 0) return;
    event.preventDefault();
    const distance = scrollDistance();
    const current = Math.round(framePosition(distance));
    const next = Math.max(0, Math.min(lastIndex, current + direction));
    if (next !== current) scrollToFrame(next, distance);
  }

  const grid = overview.querySelector(".overview-grid");
  const thumbnails = photos.map((photo, index) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = photoHashes[index];
    link.className = "overview-photo";
    link.setAttribute("aria-label", `Open photograph ${index + 1}: ${photo.alt}`);
    const image = document.createElement("img");
    image.src = photo.thumb.src;
    image.width = photo.thumb.width;
    image.height = photo.thumb.height;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    const number = document.createElement("span");
    number.textContent = String(index + 1).padStart(3, "0");
    link.append(image, number);
    link.addEventListener("click", (event) => {
      event.preventDefault();
      overview.close();
      scrollToFrame(index);
      schedule();
    });
    item.append(link);
    grid.append(item);
    return link;
  });

  overviewToggle.hidden = false;
  overviewToggle.addEventListener("click", () => {
    resetTilt();
    const index = Math.round(framePosition(scrollDistance()));
    thumbnails.forEach((link, i) => {
      if (i === index) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    document.body.classList.add("overview-open");
    overview.showModal();
    thumbnails[index].focus({ preventScroll: true });
    thumbnails[index].scrollIntoView({ block: "center", behavior: "instant" });
  });
  overview.querySelector(".overview-close").addEventListener("click", () => overview.close());
  overview.addEventListener("close", () => document.body.classList.remove("overview-open"));

  function textureAt(index) {
    if (index < 0 || index >= photos.length) return null;
    if (!cache.has(index)) {
      const record = {};
      cache.set(index, record);
      const image = new Image();
      image.onload = () => {
        if (renderer && cache.get(index) === record) {
          record.texture = renderer.upload(image);
          schedule();
        }
      };
      image.src = photos[index].wall;
    }
    return cache.get(index).texture;
  }

  function render(time) {
    frame = 0;
    const delta = Math.min(32, Math.max(0, time - tiltTime));
    tiltTime = time;
    if (reducedMotion.matches || !finePointer.matches || overview.open) {
      tilt.x = tilt.y = tilt.targetX = tilt.targetY = 0;
    } else {
      const ease = 1 - Math.exp(-delta / 110);
      for (const [axis, target] of [["x", "targetX"], ["y", "targetY"]]) {
        tilt[axis] += (tilt[target] - tilt[axis]) * ease;
        if (Math.abs(tilt[target] - tilt[axis]) < .00005) tilt[axis] = tilt[target];
      }
      if (tilt.x !== tilt.targetX || tilt.y !== tilt.targetY) schedule();
    }
    fallback.style.transform = `translate(-50%, -50%) perspective(1200px) rotateY(${tilt.y}rad) rotateX(${-tilt.x}rad)`;
    const { clientWidth: width, clientHeight: height } = stage;
    const distance = scrollDistance();
    if (layoutDistance !== undefined && distance !== layoutDistance) scrollToFrame(anchoredIndex, distance);
    layoutDistance = distance;
    const progress = framePosition(distance);
    const index = Math.round(progress);
    anchoredIndex = index;
    const photo = photos[index];
    if (index !== activeIndex) {
      activeIndex = index;
      fallback.alt = photo.alt;
      fallback.src = photo.wall;
      counter.textContent = `${String(index + 1).padStart(3, "0")} / ${photos.length}`;
      updatePhotoLink(index);
    }
    document.body.classList.toggle("has-scrolled", scrollY > 24);
    if (!renderer || !width || !height) return;

    const focused = textureAt(index);
    const neighbors = [index - 1, index + 1];
    for (const neighbor of neighbors) textureAt(neighbor);
    for (const [cachedIndex, record] of cache) {
      if (Math.abs(cachedIndex - index) > 2) {
        if (record.texture) renderer.remove(record.texture);
        cache.delete(cachedIndex);
      }
    }
    canvas.classList.toggle("is-ready", Boolean(focused));
    if (!focused) return;

    renderer.clear(width, height);
    const mobile = width <= 700;
    const fit = Math.min(width * (mobile ? .90 : .66) / photo.width, height * .64 / photo.height, 1);
    const imageWidth = photo.width * fit;
    const imageHeight = photo.height * fit;
    const phase = reducedMotion.matches ? 0 : progress - index;
    for (const neighbor of neighbors) {
      const texture = cache.get(neighbor)?.texture;
      if (!texture) continue;
      const adjacent = photos[neighbor];
      const size = Math.min(width * .18 / adjacent.width, height * .075 / adjacent.height);
      const direction = Math.sign(neighbor - index);
      const offset = direction * (imageHeight / 2 + height * .075) - phase * height * .045;
      renderer.draw(texture, width, height, adjacent.width * size, adjacent.height * size, offset, .025, .24);
    }
    renderer.draw(focused, width, height, imageWidth, imageHeight, 0, Math.abs(phase) * .065, 1, tilt.x, tilt.y);
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    renderer = null;
    cache.clear();
    canvas.classList.remove("is-ready");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    try { renderer = createRenderer(canvas); } catch (error) { console.warn(error); }
    schedule();
  });
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("hashchange", openLinkedPhoto);
  addEventListener("keydown", navigateWithArrows);
  addEventListener("resize", schedule);
  reducedMotion.addEventListener("change", schedule);
  openLinkedPhoto();
}

start().catch((error) => {
  console.warn(error);
  runway.style.height = "100svh";
  runway.querySelector(".series-scroll-cue")?.remove();
});
