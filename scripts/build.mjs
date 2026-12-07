import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const masters = path.join(root, "photos", "masters");
const captions = JSON.parse(await readFile(path.join(root, "photos", "captions.json"), "utf8"));
const covers = JSON.parse(await readFile(path.join(root, "photos", "covers.json"), "utf8"));
const sizes = { thumb: 480, wall: 1600, detail: 3000 };
const naturalOrder = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

if (!captions || Array.isArray(captions) || typeof captions !== "object") {
  throw new Error("photos/captions.json must contain an object");
}
if (!covers || Array.isArray(covers) || typeof covers !== "object") {
  throw new Error("photos/covers.json must contain an object");
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const slugify = (value) => value.normalize("NFKD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const version = async (file) => createHash("sha256")
  .update(await readFile(path.join(root, file))).digest("hex").slice(0, 12);

const directoryEntries = await readdir(masters, { withFileTypes: true });
const rootFile = directoryEntries.find((entry) => !entry.isDirectory());
if (rootFile) throw new Error(`Put photos in one-level folders, not at the root: ${rootFile.name}`);
const folders = directoryEntries.sort((a, b) => naturalOrder.compare(a.name, b.name));
if (!folders.length) throw new Error("Add a folder of photos in photos/masters/");

if (!dist.startsWith(root + path.sep)) throw new Error("Unsafe output path");
await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, "images"), { recursive: true });
for (const file of ["styles.css", "series.js", "home.js", "favicon.svg", "CNAME"]) {
  await copyFile(path.join(root, file), path.join(dist, file));
}
await mkdir(path.join(dist, "fonts"), { recursive: true });
for (const file of ["geist-sans-v1.9.2.woff2", "OFL.txt"]) {
  await copyFile(path.join(root, "fonts", file), path.join(dist, "fonts", file));
}

const styleVersion = await version("styles.css");
const scriptVersion = await version("series.js");
const homeScriptVersion = await version("home.js");
const homeTemplate = await readFile(path.join(root, "index.html"), "utf8");
const indexTemplate = await readFile(path.join(root, "photography.html"), "utf8");
const seriesTemplate = await readFile(path.join(root, "series.html"), "utf8");
const rows = [];
const usedFolderIds = new Set();
let totalPhotos = 0;

for (const folder of folders) {
  const folderId = slugify(folder.name);
  if (!folderId || usedFolderIds.has(folderId)) throw new Error(`Invalid or duplicate folder name: ${folder.name}`);
  usedFolderIds.add(folderId);

  const folderPath = path.join(masters, folder.name);
  const entries = (await readdir(folderPath, { withFileTypes: true }))
    .sort((a, b) => naturalOrder.compare(a.name, b.name));
  if (!entries.length) {
    console.log(`Skipped empty series: ${folder.name}`);
    continue;
  }
  const invalid = entries.find((entry) => !entry.isFile() || !/\.(?:jpe?g|png|tiff?|webp)$/i.test(entry.name));
  if (invalid) throw new Error(`Only image files are allowed one level deep: ${folder.name}/${invalid.name}`);
  const coverIndex = entries.findIndex((entry) => entry.name === covers[folder.name]);
  if (coverIndex < 0) {
    throw new Error(`Choose an existing cover filename for "${folder.name}" in photos/covers.json`);
  }

  const photos = [];
  const usedPhotoIds = new Set();
  for (const [photoIndex, entry] of entries.entries()) {
    const photoId = slugify(path.parse(entry.name).name);
    if (!photoId || usedPhotoIds.has(photoId)) throw new Error(`Invalid or duplicate photo name: ${folder.name}/${entry.name}`);
    usedPhotoIds.add(photoId);

    const caption = captions[`${folder.name}/${entry.name}`] ?? {};
    if (!caption || Array.isArray(caption) || typeof caption !== "object") {
      throw new Error(`Invalid caption for ${folder.name}/${entry.name}`);
    }
    const frameNumber = String(photoIndex + 1).padStart(3, "0");
    const source = path.join(folderPath, entry.name);
    const imageDir = path.join(dist, "images", folderId, photoId);
    await mkdir(imageDir, { recursive: true });
    const variants = {};

    for (const [name, longestEdge] of Object.entries(sizes)) {
      const info = await sharp(source)
        .rotate()
        .resize({ width: longestEdge, height: longestEdge, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(path.join(imageDir, `${name}.webp`));
      variants[name] = {
        src: `/images/${folderId}/${photoId}/${name}.webp`,
        width: info.width,
        height: info.height
      };
    }

    photos.push({
      id: photoId,
      title: caption.title || `Frame ${frameNumber}`,
      alt: caption.alt || `Photograph ${photoIndex + 1} from ${folder.name}`,
      wall: variants.wall.src,
      detail: variants.detail.src,
      width: variants.detail.width,
      height: variants.detail.height,
      thumb: variants.thumb
    });
    totalPhotos++;
  }

  const first = photos[0];
  const cover = photos[coverIndex];
  rows.push(`<a class="series-row" id="${folderId}" href="/series/${folderId}/">
    <span class="series-name">${escapeHtml(folder.name)}</span>
    <span class="series-count">${photos.length}</span>
    <img class="series-preview" src="${cover.thumb.src}" width="${cover.thumb.width}" height="${cover.thumb.height}" alt="" loading="lazy">
  </a>`);

  const seriesDir = path.join(dist, "series", folderId);
  await mkdir(seriesDir, { recursive: true });
  const manifest = JSON.stringify({ photos: photos.map(({ id, alt, wall, width, height, thumb }) => ({ id, alt, wall, width, height, thumb })) });
  const manifestVersion = createHash("sha256").update(manifest).digest("hex").slice(0, 12);
  await writeFile(path.join(seriesDir, "data.json"), manifest);
  const seriesPage = seriesTemplate
    .replaceAll("__SERIES_TITLE__", escapeHtml(folder.name))
    .replaceAll("__SERIES_COUNT__", String(photos.length))
    .replace("__RUNWAY_HEIGHT__", String(100 + (photos.length - 1) * 65))
    .replace("__MANIFEST_URL__", `/series/${folderId}/data.json?v=${manifestVersion}`)
    .replace("__FIRST_SRC__", first.wall)
    .replace("__FIRST_ALT__", escapeHtml(first.alt))
    .replace("__STYLE_VERSION__", styleVersion)
    .replace("__SCRIPT_VERSION__", scriptVersion)
    .replace("<!-- SCROLL_CUE -->", photos.length > 1 ? '<p class="series-scroll-cue">Scroll ↓</p>' : "")
    .replace("<!-- FRAME_LINKS -->", photos.map((photo) =>
      `<li id="photo-${photo.id}"><a href="${photo.detail}">${escapeHtml(photo.title)}</a></li>`).join("\n"));
  await writeFile(path.join(seriesDir, "index.html"), seriesPage);
  console.log(`Built ${folder.name}: ${photos.length} photos`);
}

if (!totalPhotos) throw new Error("Add photos to a series folder in photos/masters/");

const indexPage = indexTemplate
  .replace("__STYLE_VERSION__", styleVersion)
  .replace("<!-- SERIES_ROWS -->", rows.join("\n"));
await mkdir(path.join(dist, "photography"), { recursive: true });
await writeFile(path.join(dist, "photography", "index.html"), indexPage);
await writeFile(path.join(dist, "index.html"), homeTemplate
  .replace("__STYLE_VERSION__", styleVersion)
  .replace("__HOME_SCRIPT_VERSION__", homeScriptVersion));
console.log(`Built ${rows.length} series, ${totalPhotos} photos`);
