# Flock Print Studio

[Open the colour-field studio](https://gwb2025.github.io/svg-plotter-ta4/flock-print-studio/) · [Open the original ribbon studio](https://gwb2025.github.io/svg-plotter-ta4/flock-print-studio/classic.html)

This static browser app reconstructs the process Dan Catt demonstrates in his film about *7VV1N5* (“Twins”). It includes an independently written simulation, original palette studies and a three-ink interpretation for pen plotting.

## Follow the film

Use **Build stage** and the arrow buttons under the proof to step through the construction. Each stage has a link back to the relevant section of the film.

| Film | Studio implementation |
| --- | --- |
| [0:48 – 2:07](https://youtu.be/p7O4gGNuWVI?t=48) | A square with two opposite quarter-circle corners. Choose an ordered pair from six colour families, turn the diagonal or invert the colours. The 30 ordered pairs give 60 colour-and-orientation combinations. |
| [2:07 – 4:54](https://youtu.be/p7O4gGNuWVI?t=127) | Subdivide vertical strips into rectangular cells. Sample at each cell midpoint from four 16 × 16 spatial maps and an accent map. Seeded flips and cyclic offsets change the sample locations. Under **Palette sources**, upload up to four pictures per role to build your own maps locally. |
| [4:54 – 6:33](https://youtu.be/p7O4gGNuWVI?t=294) | Two colour samples per cell give solid, horizontal-gradient or vertical-gradient blocks. An undercoat of 180 fine columns receives a partially visible 40-column overprint. A second set of columns is revealed through the corner masks. |
| [6:49 – 9:17](https://youtu.be/p7O4gGNuWVI?t=409) | At each frame, compute the flock centre, steer towards it and avoid near collisions. Change the initial distribution or move the centre. The diagnostic stage reveals the resulting tracks. |
| [9:17 – 10:54](https://youtu.be/p7O4gGNuWVI?t=557) | Place heading-aligned rectangles at every 40th, 10th, 5th or every position. Compare unrotated, narrow or wide marks. |
| [10:54 – 12:35](https://youtu.be/p7O4gGNuWVI?t=654) | Scatter clustered grit around every seventh track origin. Adjust the spread and density or add occasional horizontal or vertical accents. |
| [12:35 – 15:33](https://youtu.be/p7O4gGNuWVI?t=755) | Add digital grain at the final stage. For a smooth print on textured paper, set digital grain to zero. Click a detail or press **Z** for a closer look. Zoom only affects the preview. |
| [15:33 – 17:29](https://youtu.be/p7O4gGNuWVI?t=933) | The collection is designed to connect edge to edge. View two, four or six separately seeded tiles with matching colours and alternating corner orientations. |

Catt describes building his source maps from generated paintings. The included maps here are original procedural colour studies. The film does not specify every width distribution, flock coefficient, scatter distance or noise amplitude. Those parameters are studio choices, several of which you can adjust. The film discusses digital and fine-art prints. The pen conversion was developed for this app.

## Export

**Save PNG** exports the complete finished sheet with embedded 300 ppi physical resolution, regardless of the stage or zoom currently displayed. **Pen proof** colour-separates the final masked composition into the field ink, the corner ink and carbon on bare paper. Its plan samples the topmost visible elements, including gradients and grit, before converting them to strokes. Set **Plot detail** to **Quick proof** to reduce the number of pen lifts. **Export pen SVG** uses the same physical paths and three named colour layers. For very large or dense sheets, hatch spacing adapts to the SVG Plotter sampling budget.

Choose **Paper & pens → A6 postcard** for 148 × 105 mm, and import at actual size. A single square is centred on the sheet. A matching pair uses the landscape surface more fully. Rotate a landscape A4 import by 90° when using a portrait T-A4 bed.

## Run locally

Open `index.html` or use any static HTTP server. All scripts and palette data ship with the app. Run `node --test tests/*.cjs` from this folder. The existing repository workflow publishes `site/` to GitHub Pages. The revised studio and the original ribbon studio keep separate browser settings. The **Starting editions** buttons retain any custom palette maps you loaded.
