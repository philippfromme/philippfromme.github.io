import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const masters = path.join(root, "photos", "masters");
const photos = JSON.parse(await readFile(path.join(root, "photos", "gallery.json"), "utf8"));
const sizes = { thumb: 480, wall: 1600, detail: 3000 };

if (!Array.isArray(photos)) throw new Error("photos/gallery.json must contain an array");

const ids = new Set();
for (const photo of photos) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(photo.id) || ids.has(photo.id)) {
    throw new Error(`Invalid or duplicate photo id: ${photo.id}`);
  }
  if (!/^[\w.-]+\.(?:jpe?g|png|tiff?|webp)$/i.test(photo.file)) {
    throw new Error(`Invalid photo filename: ${photo.file}`);
  }
  if (!photo.title || !photo.alt) throw new Error(`Photo ${photo.id} needs title and alt text`);
  ids.add(photo.id);
}

if (!dist.startsWith(root + path.sep)) throw new Error("Unsafe output path");
await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, "images"), { recursive: true });
await copyFile(path.join(root, "styles.css"), path.join(dist, "styles.css"));
await copyFile(path.join(root, "favicon.svg"), path.join(dist, "favicon.svg"));
await copyFile(path.join(root, "CNAME"), path.join(dist, "CNAME"));

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

const figures = [];
for (const [index, photo] of photos.entries()) {
  const imageDir = path.join(dist, "images", photo.id);
  await mkdir(imageDir, { recursive: true });
  const variants = {};

  for (const [name, longestEdge] of Object.entries(sizes)) {
    const info = await sharp(path.join(masters, photo.file))
      .rotate()
      .resize({ width: longestEdge, height: longestEdge, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(path.join(imageDir, `${name}.webp`));
    variants[name] = { src: `/images/${photo.id}/${name}.webp`, width: info.width, height: info.height };
  }

  const srcset = [...new Map(Object.values(variants).map(({ src, width }) => [width, `${src} ${width}w`])).values()].join(", ");
  figures.push(`<figure class="photo">
    <a href="${variants.detail.src}" aria-label="View ${escapeHtml(photo.title)} at full size">
      <img src="${variants.wall.src}" srcset="${srcset}" sizes="(max-width: 700px) calc(100vw - 2rem), 45vw"
        width="${variants.wall.width}" height="${variants.wall.height}" alt="${escapeHtml(photo.alt)}"
        loading="${index === 0 ? "eager" : "lazy"}" decoding="async">
    </a>
    <figcaption>${escapeHtml(photo.title)}${photo.demo ? " <span>Demo</span>" : ""}</figcaption>
  </figure>`);
  console.log(`Built ${photo.id}`);
}

const template = await readFile(path.join(root, "index.html"), "utf8");
const demoNotice = photos.some((photo) => photo.demo)
  ? '<p class="demo-notice">These are demo illustrations. Replace them with your Lightroom exports.</p>'
  : "";
const page = template
  .replace("<!-- DEMO_NOTICE -->", demoNotice)
  .replace("<!-- GALLERY -->", figures.join("\n"));
await writeFile(path.join(dist, "index.html"), page);
console.log(`Built ${photos.length} photos`);
