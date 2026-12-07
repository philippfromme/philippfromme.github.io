# Photography gallery

A static photography gallery built from edited Lightroom exports. Each direct child folder of `photos/masters/` becomes one section on the page. The current collections are `Berlin 2023` and `London Januar 2023`.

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

The build creates 480, 1600, and 3000 pixel WebP versions (maximum longest edge) in `dist/images/`. It writes a static `dist/index.html` with responsive image markup. Only `dist/` is deployed by GitHub Pages.

Each preview is split into stable, seeded image fragments. On desktop, moving the pointer across a preview briefly increases the displacement. Opening a photo shows the clean image in a full-screen viewer. The original image link works without JavaScript. Motion is disabled for touch pointers and when the visitor prefers reduced motion. The canvas is active only near the viewport so a large collection does not keep every image in memory.

The GitHub Action runs the same build and deploys `dist/` from `master`. GitHub Pages uses **GitHub Actions** as its deployment source.
