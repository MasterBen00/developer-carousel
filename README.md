# Carousel Studio

Turn a developer tip or code snippet into a carousel in your browser. The sample deck opens as a starting point.

1. Pick **LinkedIn** for square (1080 × 1080) or **Instagram** for portrait (1080 × 1350). Both sizes are available from the preview menu, and you can use either size on either platform.
2. Select a slide. Edit the title, tip, or code, then pick a language and one of the three templates. Use **Add** to start a new slide, and the up and down controls to set the reading order.
3. Select **Download PNG** for the current slide. For a LinkedIn document post, select **Export PDF**. It creates one page per slide in order. For an image carousel, download the slides you want and select them in order when uploading.

The editor supports up to 24 slides. If text overflows, shorten the content or select **Split into slides** under the preview. Code splits between lines, text splits at paragraphs, lines, or words, and the title stays on the first slide. **Undo split** restores the original slide until you reload the page. PDF pages contain the same raster artwork rendered for PNG and preview. Text in the PDF cannot be selected. Typography uses installed system fonts, so its appearance can vary by device. Your current deck autosaves to this browser and origin. Clearing site data removes the draft. Code, text, and exports stay in the browser.

## Run locally

Use Node.js 22.12 or newer. From this directory run:

```sh
npm ci
npm test
npm run dev
```

For a production build and local preview:

```sh
npm run build
npm run preview
```

## Deploy

The [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) configuration serves `dist/` under the `developer-carousel` Worker name. From this directory, run `npx wrangler login` and then `npm run deploy`. Use `npx wrangler deploy --dry-run` after building to validate the asset manifest locally. For a connected repository, set the root directory to `developer-carousel`, the build command to `npm run build`, and the deploy command to `npx wrangler deploy`.

## Licence

The code is open source under the [MIT licence](LICENSE).
