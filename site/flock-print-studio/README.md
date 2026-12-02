# Flock Print Studio

[Open Flock Print Studio on GitHub Pages](https://gwb2025.github.io/svg-plotter-ta4/flock-print-studio/)

Create a seeded generative print, then export the colour image or a set of pen paths. This independent implementation draws on the techniques Dan Catt describes in [his film about 7VV1N5](https://youtu.be/p7O4gGNuWVI). The simulation, compositions, palettes and rendering code were written for this studio.

## Make a print

1. Start with **Amber current**, **Tidal fold** or **Rose drift**. Enter a numeric seed or select **New seed** to explore another flock.
2. Set a single panel, diptych or triptych. Choose a palette or select **Seeded palette draw** for a weighted choice. Rotation turns the entire composition inside the paper margin.
3. Open **Flock behaviour** to adjust the number of agents, trail length, cohesion, alignment and separation. All three steering rules operate on nearby agents at each simulation step. A seeded circulation field supplies the broad sweep. The panels share the recorded simulation.
4. Open **Paper & finish** for sheet size, grid grit, digital paper grain, nib width and tonal hatching. Reloading restores the last settings when browser storage is available.
5. **Save PNG** exports the colour print with pixel dimensions corresponding to 300 pixels per inch at the selected size. For example, A6 gives 1748 × 1240 pixels. When printing the PNG, explicitly set the paper dimensions.
6. **Pen paths** previews the three physical pen passes. **Export SVG** downloads these same clipped paths as named colour layers in millimetres. Hatching stands in for a gradient, and short strokes represent grit. The SVG metadata records the complete settings.

## Use with the T-A4

Choose the matching stock in SVG Plotter, import the SVG at actual size and follow the pen order in the preview. The default is A6 landscape, 148 × 105 mm. For A4 landscape, rotate the import by 90° to fit the portrait bed. The displayed distance measures pen-down travel. When a particularly dense sheet reaches the SVG Plotter sampling limit, the engine retains a distributed subset of whole strokes, and the pen preview and SVG both use that subset.

## Run and test

Open this folder’s `index.html` in a modern browser or serve the folder using any static HTTP server. All runtime files are local and there are no build steps, API keys or external libraries. In this repository, the existing GitHub Pages workflow publishes the `site` directory.

From the studio folder run `node --test tests/*.cjs` to check the simulation, seed reproducibility, clipping, dimensional accuracy, SVG layer output and import budget.
