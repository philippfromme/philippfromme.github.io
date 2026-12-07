# Photography gallery

A static homepage with a photography gallery at `/photography/`. Each direct child folder of `photos/masters/` becomes a row on the photography index and a separate series page. Each series has an explicit index cover selected in `photos/covers.json`.

Empty series folders are skipped until photos are added.

## Add photos or folders

1. Export edited JPEGs from Lightroom. Keep RAW and print masters outside this repository.
2. Put each export in `photos/masters/<folder name>/`. Use one folder level only; nested folders and loose files in `photos/masters/` are rejected by the build.
3. Prefix filenames with a number if you want a specific order. The build sorts filenames naturally, so `2-photo.jpg` comes before `10-photo.jpg`. Folders sort by name.
4. Choose a cover filename for the folder in `photos/covers.json`.
5. Run `npm ci` once, then `npm run build`. Serve `dist/` locally with any static server to preview.

## Choose series covers

In `photos/covers.json`, map each series folder name to the exact filename of its cover photo. For example:

```json
{
  "Berlin": "31-DSC00323.jpg"
}
```

Change the existing entry for a series and rebuild to update its index preview. Cover selection does not change photo order or the first photo shown in the viewer. Every populated series needs a valid cover; the build reports missing selections or filenames that no longer exist.

## Photo captions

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

The homepage links for software, music, and photos briefly scramble on mouse hover or keyboard focus. Their layout and accessible text remain stable; reduced motion disables the animation.

The build creates 480, 1600, and 3000 pixel WebP versions (maximum longest edge) in `dist/images/`. It generates the homepage, photography index, and series pages in `dist/`. GitHub Pages deploys that directory.

The series viewer uses native scrolling to choose the focused photograph. WebGL adds a slight horizontal displacement during scrolling and shows smaller previews of the adjacent frames. Reduced motion disables displacement of the focused image. The series still responds to scrolling without WebGL. Without JavaScript, the series page provides direct links to the photos.

On devices with a mouse, the focused photo follows the cursor with a subtle perspective tilt, easing back to flat when the pointer leaves or the overview opens. Touch input and reduced motion disable the tilt. The effect also works with the fallback image when WebGL is unavailable.

Open **Overview** in a series to browse every photograph as numbered thumbnails. The current photograph is outlined; select a thumbnail to jump to it, or use **Close** or Escape to return to the same photograph. Thumbnails load lazily using the small WebP variants.

The GitHub Action runs the same build and deploys `dist/` from `master`. GitHub Pages uses **GitHub Actions** as its deployment source.
