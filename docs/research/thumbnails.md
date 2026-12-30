# Research: fast thumbnails on Android (loading, sizing, caching)

Ticket: #20 "Fast thumbnails on Android: loading, sizing, caching" (map #16 "Map: View style (Lines / Grid)").
Throwaway research branch `research/thumbnails`; never merged. Findings feed the card look ticket.

Context: the view is plain DOM (no React). On a phone the explorer lives in the mobile drawer, a separate
Android WebView (Obsidian 1.16) that opens and closes by CSS transform only (see docs/README.md, header fix 1.0.48).
The Grid style shows 2 columns of cards, each with an optional thumbnail.

## Recommendations (in order)

1. **Use `app.vault.getResourcePath(file)` for `<img src>`; do not read binaries.** It is the documented way to
   get a URL the WebView can load, it streams from disk without going through JS, and it works on mobile
   (Android: `http://localhost/_capacitor_file_/…`). `vault.readBinary()` + Blob URL costs a full JS copy of every
   image and is only worth it for the optional downscale step in (6).
2. **Add our own cache-buster on Android.** On desktop the URL ends in `?<mtime>`, on mobile it has *no* query, so a
   changed image keeps the same URL and the WebView keeps showing the old picture. Build the src as:
   `url.includes('?') ? url : url + '?' + file.stat.mtime` (same technique obsidian-image-converter uses on mobile).
   Use the **image file's** mtime, not the note's.
3. **Lazy-load with one `IntersectionObserver` per view, with `root` = the view's own scroll container** and
   `rootMargin` of about one screen (e.g. `'600px 0px'`). Cards render a fixed-size placeholder; on first intersect set
   `img.src`, then `unobserve`. Disconnect the observer in `onClose()` and before a full re-render.
   Why not only `loading="lazy"`: Chromium's lazy margin works in nested scrollers only since the 2023 "lazy load
   scroll margin" change, and an `overflow: clip/hidden` ancestor or a CSS mask above the scroller cancels that margin
   (images then load only when visible → pop-in). The drawer is exactly that kind of clipped, transformed ancestor.
   An observer with an explicit root is measured against our scroller only, so the drawer's transform and clips
   don't matter. Keep `loading="lazy"` on the `<img>` anyway as a harmless fallback.
4. **`decoding="async"` on every thumbnail, fixed box size, `object-fit: cover`.** Give the card image box a fixed
   `aspect-ratio` (or width/height) so nothing shifts when an image arrives, and a background colour as placeholder.
   Optionally fade in on `load` (or after `img.decode()` resolves) so the swap is not janky.
   `content-visibility: auto` + `contain-intrinsic-size` on cards lets the WebView skip layout/paint of far cards.
5. **Find a note's thumbnail from the metadata cache only, synchronously, no file read.**
   ```ts
   const cache = app.metadataCache.getFileCache(note);
   for (const e of cache?.embeds ?? []) {
     const dest = app.metadataCache.getFirstLinkpathDest(getLinkpath(e.link), note.path); // strips #heading / ^block
     if (dest && IMAGE_EXT.has(dest.extension.toLowerCase())) return dest;
   }
   return null;
   ```
   An image file is its own thumbnail. `getFileCache` is sync and cheap; `cachedRead` (what FTA does) is only needed
   for the text excerpt, so the Grid thumbnail path never touches the disk for notes. `getFileCache` can return null
   before indexing finishes: render without a thumbnail and fill in on `changed`/`resolved`.
6. **Only if device testing shows lag with big camera photos:** add a downscale step. Read once with
   `vault.readBinary`, `createImageBitmap(blob, { resizeWidth: ~2× card width, resizeQuality: 'medium' })`,
   draw to a canvas, `toBlob('image/webp')`, `URL.createObjectURL`; keep an in-memory LRU (~200 entries) keyed by
   `path + mtime`, revoke URLs on evict/unload; cap concurrent jobs to 2–3. A 12 MP photo decodes to ~48 MB of
   pixels at full size, so a screen of them is a real memory/jank risk on mid-range phones, but do not build this
   before measuring: start with (1)–(5). Persisting thumbnails to disk/IndexedDB is a later step, not needed now.

## Caching and invalidation

Keep a module-level `Map<notePath, { mtime, imagePath | null }>` like FTA, valid while `entry.mtime === note.stat.mtime`.

| Event | Action |
|---|---|
| `metadataCache.on('changed', file)` | Drop the note's entry; re-resolve its first image; update the visible card's `<img>` only. Fires after re-index, so embeds are current (better than `vault 'modify'`, which fires before). |
| `vault.on('modify', file)` for an **image** | `changed` does not fire for non-markdown files. Update `src` (new `?mtime`) on every rendered card that shows this image. |
| `vault.on('rename', file, oldPath)` | Move/drop the entry. `changed` is **not** fired on rename (documented in obsidian.d.ts). |
| `vault.on('delete', file)` | Drop the entry; cards pointing at a deleted image fall back to no thumbnail. |
| `metadataCache.on('resolved')` (optional) | A newly created image can resolve an embed that was unresolved; cheap to re-resolve visible cards with `imagePath === null`. |
| Plugin unload / view close | Clear the map, disconnect the observer, revoke any Blob URLs. |

Register all of these after `workspace.onLayoutReady` (FTA does this to avoid a storm of `create` events at startup),
always via `this.registerEvent`, and debounce card updates to one `requestAnimationFrame`.

## How File Tree Alternative 2.6.7 does it (`/workspace/work/fta`)

- `src/utils/previewCache.ts`: `Map<path, FilePreview>` + `pending` map (dedupes concurrent builds) + per-path
  listeners. Entry valid while `cached.mtime === file.stat.mtime`. `getFirstImagePath` walks `metadata.embeds`,
  strips `#…` by `split('#')[0]`, resolves with `getFirstLinkpathDest(link, file.path)`, accepts
  png/jpg/jpeg/gif/webp/svg/bmp/avif. Image files are their own preview.
- Builds the preview with `vault.cachedRead` (for the excerpt) for every note, even when only the image is needed.
- `src/components/FileView/FileComponent.tsx` ~L599–638: `<img src={vault.getResourcePath(imageFile)} loading="lazy">`,
  44×44 px, `object-fit: cover` (`styles.css` `.oz-nav-file-preview-thumbnail`). No `decoding`, no own observer per
  image; rows are mounted in lazy **blocks of 25** (`FILES_PER_BLOCK`) because one placeholder + observer per file
  made search slow in large vaults (their comment).
- `src/main.ts` ~L100–110: `metadataCache.on('changed') → invalidatePreview(path)`; `delete`/`rename` remove the entry.
- Gaps to avoid copying: (a) no cache-busting on Android, so an edited image stays stale; (b) editing an image file
  does not invalidate anything (`changed` never fires for it); (c) reads the whole note text just to find an image.

Lesson from (block of 25): for our grid, one shared observer is fine (one observer, many targets is cheap); what
hurt FTA was creating/destroying thousands of observers and placeholders on each keystroke. Keep one observer per
view and only observe cards actually in the DOM.

## Open questions for the grilling / card-look ticket

- Thumbnail source order: first embedded image only, or also a frontmatter property (`cover`/`image`, via
  `frontmatterLinks` or the property value)? Ignore external `https://` images (network on a phone) or allow them?
- Card image size/aspect ratio (fixes the downscale target in (6)).
- Is the downscale pipeline needed at all? Decide after a device test on a folder with ~100 camera photos.

## Sources

- Obsidian API typings, `node_modules/obsidian/obsidian.d.ts` (npm 1.12.3): `Vault.getResourcePath`, `readBinary`,
  `cachedRead`, `MetadataCache.getFirstLinkpathDest`, `on('changed')` (not fired on rename), `on('resolve')`,
  `getLinkpath`, `CachedMetadata.embeds`/`frontmatterLinks`. Docs: https://docs.obsidian.md/Reference/TypeScript+API/Vault/getResourcePath
- Obsidian 1.2.8 changelog (use `getResourcePath`, works on mobile): https://obsidian.md/changelog/2023-05-03-desktop-v1.2.8/
- Mobile URL has no `?mtime`; cache-bust by appending `?<time>`: https://github.com/xRyul/obsidian-image-converter/blob/main/src/utils/refreshImageInView.ts
  and https://github.com/xRyul/obsidian-image-converter/blob/main/tests/unit/utils/vaultAddress.test.ts
- Android URL shape `http://localhost/_capacitor_file_/…`: https://github.com/Jin1c-3/obsidian-advanced-maps/pull/62
- Lazy loading in nested scrollers: https://chromestatus.com/feature/5106926245642240 ,
  https://github.com/whatwg/html/pull/9932 , clipped-ancestor caveat https://github.com/whatwg/html/issues/13510 ,
  mask caveat https://issues.chromium.org/issues/599826945
- FTA 2.6.7 source at `/workspace/work/fta`: `src/utils/previewCache.ts`, `src/hooks/usePreview.tsx`,
  `src/components/FileView/FileComponent.tsx`, `src/main.ts`, `styles.css`.

Not verified on a device: the exact WebView behaviour of `loading="lazy"` inside the 1.16 drawer, and real decode
cost of large photos on the owner's phone. Both are cheap to check with the first Grid build.
