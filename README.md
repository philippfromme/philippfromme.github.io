# Photography gallery

A static homepage with a photography gallery at `/photography/`. Each direct child folder of `photos/masters/` becomes a row on the photography index and a separate series page. The first photo in each folder is its index preview.

Empty series folders are skipped until photos are added.

## Add photos or folders

1. Export edited JPEGs from Lightroom. Keep RAW and print masters outside this repository.
2. Put each export in `photos/masters/<folder name>/`. Use one folder level only; nested folders and loose files in `photos/masters/` are rejected by the build.
3. Prefix filenames with a number if you want a specific order. The build sorts filenames naturally, so `2-photo.jpg` comes before `10-photo.jpg`. Folders sort by name.
4. Run `npm ci` once, then `npm run build`. Serve `dist/` locally with any static server to preview.

The folder and every supported image inside it are picked up automatically. To give a photo a custom title and descriptive alt text, add an entry to `photos/captions.json`:

```json
{
  "Berlin 2023/1-DSC00205.jpg": {
    "title": "Building under a pale sky",
    "alt": "A low modern building beneath a wide, pale sky"
  }
}
```

Without an entry, the page labels the photo by frame number and uses a generic alt description. The image files in `photos/masters/` are part of this public GitHub repository.

## Build and presentation

The build creates 480, 1600, and 3000 pixel WebP versions (maximum longest edge) in `dist/images/`. It generates the homepage, photography index, and series pages in `dist/`. GitHub Pages deploys that directory.

The series viewer uses native scrolling to choose the focused photograph. WebGL adds a slight horizontal displacement during scrolling and shows smaller previews of the adjacent frames. Reduced motion disables displacement of the focused image. The series still responds to scrolling without WebGL. Without JavaScript, the series page provides direct links to the photos.

Open **Overview** in a series to browse every photograph as numbered thumbnails. Switch between **Browse** and **Contact sheet** for larger or smaller previews. The current photograph is outlined; select a thumbnail to jump to it, or use **Close** or Escape to return to the same photograph. Thumbnails load lazily using the small WebP variants.

The GitHub Action runs the same build and deploys `dist/` from `master`. GitHub Pages uses **GitHub Actions** as its deployment source.
