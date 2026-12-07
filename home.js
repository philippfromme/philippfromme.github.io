const canvas = document.querySelector(".home-art");
const photos = JSON.parse(canvas.dataset.photos);
const shades = " .:`-+*#%@";

async function showArt() {
  if (!photos.length) return;
  const art = canvas.getContext("2d");
  const sampleCanvas = document.createElement("canvas");
  const sample = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!art || !sample) return;

  const image = new Image();
  image.src = photos[Math.floor(Math.random() * photos.length)];
  await Promise.all([image.decode(), document.fonts.load('600 12px "Geist Sans"')]);

  function draw() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 2, 2560 / Math.max(width, height));
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    art.setTransform(density, 0, 0, density, 0, 0);

    const cellWidth = width < 600 ? 6 : 8;
    const cellHeight = cellWidth * 1.35;
    const columns = Math.ceil(width / cellWidth);
    const rows = Math.ceil(height / cellHeight);
    sampleCanvas.width = columns;
    sampleCanvas.height = rows;

    // Sample a centered crop in screen proportions before stretching it into the glyph grid.
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    sample.fillStyle = "#fff";
    sample.fillRect(0, 0, columns, rows);
    sample.drawImage(image, (image.naturalWidth - cropWidth) / 2, (image.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, 0, 0, columns, rows);
    const { data } = sample.getImageData(0, 0, columns, rows);

    art.font = `600 ${cellHeight}px "Geist Sans"`;
    art.fillStyle = "#141414";
    art.textAlign = "center";
    art.textBaseline = "middle";
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const offset = (row * columns + column) * 4;
        const light = (data[offset] * .2126 + data[offset + 1] * .7152 + data[offset + 2] * .0722) / 255;
        const shade = Math.round((1 - light) * (shades.length - 1));
        if (shade) art.fillText(shades[shade], (column + .5) * cellWidth, (row + .5) * cellHeight);
      }
    }
  }

  draw();
  new ResizeObserver(draw).observe(canvas);
}

showArt().catch(() => {
  // The decoration can be skipped if its image or font is unavailable.
});
