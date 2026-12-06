# Halftone Studio

[Open Halftone Studio on GitHub Pages](https://gwb2025.github.io/svg-plotter-ta4/halftone-studio/)

Open a photo or try the sample. Choose a paper size, adjust the dot pattern, and download the preview as an SVG sized in millimetres. Photos are processed in the browser.

- **Filled circles** are for viewing or printing.
- **Circle outlines** provide one closed path per dot.
- **Spiral-filled dots** provide one path per dot with turns based on the selected pen width. Small dots use short strokes.

Use Actual Size when importing the SVG into SVG Plotter. The path count equals the dot count. Pen-down estimates exclude pen-up moves and pauses.

Serve this folder from any static web server to run it locally. Run `node --test core.test.mjs` to check the SVG generation.
