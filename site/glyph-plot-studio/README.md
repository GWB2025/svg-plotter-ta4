# Glyph Plot Studio

[Open Glyph Plot Studio](https://gwb2025.github.io/svg-plotter-ta4/glyph-plot-studio/)

A static image-to-SVG app inspired by [Andrew Sink’s single-letter plotter demonstration](https://youtu.be/tOjvhArcpUw). It runs in a browser on GitHub Pages. Open `index.html` directly for offline use. All scripts and the sample image are included.

## Use the drawing table

1. Choose an image or drop a JPEG, PNG or WebP onto the preview. The included cat photograph works immediately. Images are processed entirely on the device.
2. Start with the lowercase **e**. Grid spacing controls detail and pen lifts. Increase contrast for stronger light and dark areas. Increase the highlight setting to leave more bare paper. Compare the source and the plot, or zoom in to inspect the letters.
   Use **Reset sliders** to recall 1.5 mm spacing, 1.35× contrast and 8% blank highlights.
3. Match the paper, orientation, margin and physical nib width. The picture is centred and fitted without cropping or stretching. Spacing is a target in millimetres. Complete cells are distributed over the fitted frame.
4. To add text beneath the image, tick **Show caption** and type in **Caption text**. Press Enter for a new line. Longer lines wrap automatically. The app centres the lettering beneath the picture and fits both inside the margins. Switch the caption off to return to the image alone. Your wording stays in the field until you close or reload the page.
5. Under **Image position**, enter a nudge step in millimetres and choose a direction. The image and visible caption move together until either reaches the paper edge. **On page** restores both axes to the centre. **Horizontal** and **Vertical** centre one axis at a time.
6. Export the SVG and load it in SVG-Plotter at **Actual size**. Select the same stock size and orientation. Alternate image rows run in opposite directions. The caption uses Hershey Sans pen paths with a 3.2 mm capital height and the selected pen width.

### Fountain-pen nibs

In **Paper & pen → Pen width / nib**, choose EF (extra fine), F (fine), M (medium) or B (broad). The initial stroke widths of 0.36, 0.46, 0.56 and 0.675 mm use [LAMY reference figures reported by Inktipodes](https://www.inktipodes.com/fountain-pens/pen-guides/lamy-nib-guide/). A clone may lay down a different line. To match it, draw a short line with the pen, ink and paper you plan to use, measure the dry line, and enter the result under **Measured line width (mm)**. The preview and the exported SVG both use that width. Your browser remembers the measurement for each grade when local storage is available. Clear the field to restore the estimate.

Click a circled **?** beside a control for a brief explanation. Click it again, click elsewhere or press Escape to dismiss it. **Method** explains the drawing technique and **About** gives credits and project links.

The T-A4 import check estimates the importer’s resampled points with a small allowance for rounding. Increase grid spacing if a design exceeds its 250,000-point limit or the SVG reaches 8 MiB. The pen-down distance excludes pen-up travel and lifting time.

## Development and hosting

Run `node --test plot.test.cjs` to test the conversion engine. No installation or build is required. This app lives in the SVG Plotter repository under `site/glyph-plot-studio/`. The repository’s Pages workflow publishes changes to `site/` on the main branch. The app uses relative asset paths so project-site URLs work.

The sample is *Chelsea the cat* by Stefan van der Walt (CC0), supplied with [scikit-image](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea). The Hershey single-stroke letters are adapted from Inkscape’s Hershey Sans 1-stroke SVG. The complete Hershey acknowledgements and redistribution conditions are included in `glyphs.js`.
