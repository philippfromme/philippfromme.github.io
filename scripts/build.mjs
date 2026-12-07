import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const masters = path.join(root, "photos", "masters");
const captions = JSON.parse(await readFile(path.join(root, "photos", "captions.json"), "utf8"));
const sizes = { thumb: 480, wall: 1600, detail: 3000 };
const naturalOrder = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

if (!captions || Array.isArray(captions) || typeof captions !== "object") {
  throw new Error("photos/captions.json must contain an object");
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const slugify = (value) => value.normalize("NFKD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const directoryEntries = await readdir(masters, { withFileTypes: true });
const rootFile = directoryEntries.find((entry) => !entry.isDirectory());
if (rootFile) throw new Error(`Put photos in one-level folders, not at the root: ${rootFile.name}`);
const folders = directoryEntries.sort((a, b) => naturalOrder.compare(a.name, b.name));
if (!folders.length) throw new Error("Add a folder of photos in photos/masters/");

if (!dist.startsWith(root + path.sep)) throw new Error("Unsafe output path");
await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, "images"), { recursive: true });
for (const file of ["styles.css", "gallery.js", "favicon.svg", "CNAME"]) {
  await copyFile(path.join(root, file), path.join(dist, file));
}

const collectionLinks = [];
const collectionSections = [];
const usedFolderIds = new Set();
let totalPhotos = 0;

for (const [folderIndex, folder] of folders.entries()) {
  const folderId = slugify(folder.name);
  if (!folderId || usedFolderIds.has(folderId)) throw new Error(`Invalid or duplicate folder name: ${folder.name}`);
  usedFolderIds.add(folderId);

  const folderPath = path.join(masters, folder.name);
  const entries = (await readdir(folderPath, { withFileTypes: true }))
    .sort((a, b) => naturalOrder.compare(a.name, b.name));
  if (!entries.length) throw new Error(`Folder is empty: ${folder.name}`);
  const invalid = entries.find((entry) => !entry.isFile() || !/\.(?:jpe?g|png|tiff?|webp)$/i.test(entry.name));
  if (invalid) throw new Error(`Only image files are allowed one level deep: ${folder.name}/${invalid.name}`);

  const figures = [];
  const usedPhotoIds = new Set();
  for (const [photoIndex, entry] of entries.entries()) {
    const photoId = slugify(path.parse(entry.name).name);
    if (!photoId || usedPhotoIds.has(photoId)) throw new Error(`Invalid or duplicate photo name: ${folder.name}/${entry.name}`);
    usedPhotoIds.add(photoId);

    const frameNumber = String(photoIndex + 1).padStart(3, "0");
    const collectionNumber = String(folderIndex + 1).padStart(2, "0");
    const caption = captions[`${folder.name}/${entry.name}`] ?? {};
    if (!caption || Array.isArray(caption) || typeof caption !== "object") {
      throw new Error(`Invalid caption for ${folder.name}/${entry.name}`);
    }
    const title = caption.title || `Frame ${frameNumber}`;
    const alt = caption.alt || `Photograph ${photoIndex + 1} from ${folder.name}`;
    const imageDir = path.join(dist, "images", folderId, photoId);
    await mkdir(imageDir, { recursive: true });
    const variants = {};

    for (const [name, longestEdge] of Object.entries(sizes)) {
      const info = await sharp(path.join(folderPath, entry.name))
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

    const srcset = [...new Map(Object.values(variants)
      .map(({ src, width }) => [width, `${src} ${width}w`])).values()].join(", ");
    const displayedTitle = `${folder.name} / ${title}`;
    const imageSizes = photoIndex === 0
      ? "(max-width: 900px) 100vw, 90vw"
      : "(max-width: 900px) 50vw, 30vw";
    figures.push(`<figure class="photo" data-id="${folderId}-${photoId}">
      <a class="photo-link" href="${variants.detail.src}" data-title="${escapeHtml(displayedTitle)}" aria-label="Open ${escapeHtml(displayedTitle)}">
        <div class="photo-art">
          <img src="${variants.wall.src}" srcset="${srcset}" sizes="${imageSizes}"
            width="${variants.wall.width}" height="${variants.wall.height}" alt="${escapeHtml(alt)}"
            loading="${totalPhotos === 0 ? "eager" : "lazy"}" decoding="async">
          <canvas aria-hidden="true"></canvas>
          <span class="photo-frame" aria-hidden="true"></span>
          <span class="photo-code" aria-hidden="true">PF—${collectionNumber}.${frameNumber} / RX</span>
          <span class="photo-open" aria-hidden="true">Open image</span>
        </div>
      </a>
      <figcaption><span class="photo-title">${escapeHtml(title)}</span><span class="photo-meta">${photoIndex + 1} / ${entries.length}</span></figcaption>
    </figure>`);
    totalPhotos++;
  }

  const collectionNumber = String(folderIndex + 1).padStart(2, "0");
  collectionLinks.push(`<a href="#${folderId}"><span>${collectionNumber}</span><strong>${escapeHtml(folder.name)}</strong><span>${entries.length} photographs ↗</span></a>`);
  collectionSections.push(`<section class="collection" id="${folderId}" aria-labelledby="heading-${folderId}">
    <header class="collection-head">
      <div><p>Collection / ${collectionNumber}</p><h2 id="heading-${folderId}">${escapeHtml(folder.name)}</h2></div>
      <span>${entries.length} photographs</span>
    </header>
    <div class="gallery">${figures.join("\n")}</div>
  </section>`);
  console.log(`Built ${folder.name}: ${entries.length} photos`);
}

const template = await readFile(path.join(root, "index.html"), "utf8");
const assetVersion = async (file) => createHash("sha256")
  .update(await readFile(path.join(root, file))).digest("hex").slice(0, 12);
const page = template
  .replace("__STYLE_VERSION__", await assetVersion("styles.css"))
  .replace("__SCRIPT_VERSION__", await assetVersion("gallery.js"))
  .replace("<!-- COLLECTION_INDEX -->", collectionLinks.join("\n"))
  .replace("<!-- COLLECTIONS -->", collectionSections.join("\n"));
await writeFile(path.join(dist, "index.html"), page);
console.log(`Built ${folders.length} collections, ${totalPhotos} photos`);
