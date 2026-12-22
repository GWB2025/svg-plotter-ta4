# Glyph Field Studio — December 2026 update

[Launch the studio](https://gwb2025.github.io/svg-plotter-ta4/glyph-field-studio/).

An original triangular-lattice generator for physical pen plots. The existing
geometry and default layer widths remain available. Older shared links retain
their previous appearance.

## New controls

- **Omit interior strokes:** seed-controlled omission from the route and ring
  layers. At 100% only the outlines (and optional construction dots) remain.
  The outer geometry stays unchanged.
- **Plotting order:** sequential (original), seeded random, or interleaved
  (even-numbered strokes followed by odd-numbered strokes). This changes the
  order inside each layer in the SVG, not the set of strokes. The importer or
  plotter may apply its own optimisation.
- **Pen / physical line width:** original layer styles, EF 0.36, F 0.46,
  M 0.56, B 0.675 mm, or a measured line from 0.10 to 1.50 mm. These estimates
  are not calibrated to a specific pen. Measure a dry test line on your paper.
- **Ring spacing:** when concentric fill is enabled, Auto uses the lattice
  pitch; otherwise specify a radial interval. The effective spacing is raised
  as needed to keep an ideal gap of at least 0.15 mm and remain within the
  estimated plotter point budget. Intersecting layers and ink spread can still
  overlap.
- **Stock:** A6 105 × 148 mm, A5 148 × 210 mm, A4 210 × 297 mm,
  business card 55 × 85 mm, bookmark 50 × 180 mm, each with either orientation.
- **Plot simulation:** play, pause, resume, reset and set an illustrative
  speed. A hollow marker represents pen-up movement, a solid marker pen-down.
  Animation begins at SVG (0,0), follows document order and does not predict
  actual motor or pen-lift timing. The drawing itself does not change.

Export the complete SVG at actual size using **Outline paths** in SVG Plotter.
All generator settings are embedded in the SVG metadata and the share link.
The displayed path count, estimated importer points and pen-down distance
reflect the selected layers and omissions. Export is disabled when the
estimated budget (250,000 points or 8 MiB) is exceeded; a physical trial is
still recommended. Use actual size and verify rotation on your T-A4.

## Tests

From the repository root:

```sh
node --test tests/glyph-field-studio.cjs
```

No third-party runtime dependencies. The app is served by the existing GitHub
Pages workflow. It does not operate the plotter directly.
