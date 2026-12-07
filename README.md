# Photography gallery

A static photography page built from edited Lightroom exports. No site framework or image hosting service is required.

## Add photos

1. Export an edited, high-quality JPEG from Lightroom. Keep RAW and print masters outside this repository.
2. Put the export in `photos/masters/`.
3. Add an entry to `photos/gallery.json` with a lowercase, hyphenated `id`, filename, title, and descriptive alt text. Remove the demo entries when you add your own photographs.
4. Run `npm ci` once, then `npm run build`. Serve `dist/` locally with any static server to preview.

The build creates 480, 1600, and 3000 pixel WebP versions (maximum longest edge) in `dist/images/`. It writes a static `dist/index.html` with responsive image markup. Only `dist/` is published; files in `photos/masters/` remain accessible in a public GitHub repository.

The GitHub Action runs the same build and deploys `dist/`. GitHub Pages must use **GitHub Actions** as its build and deployment source. The old `gh-pages` branch is retained for history but is no longer the publishing source.
