---
name: cowcoos-retouch-alpha-canvas
description: Transparent-background and canvas-geometry rule set. Covers hard alpha-channel rules, preservation of semi-transparent and luminous elements, white-background and checkerboard detection, and concrete wording for crop, outpainting, rotation, ratio preservation, and verification.
whenToUse: Load when the task involves background removal, transparent PNG, cutout, canvas extension, cropping, ratio change, or rotation, or when the image contains semi-transparent elements such as veils, smoke, glow, or water rings.
---

# Transparent Background and Canvas Geometry

## 1. Hard alpha-channel rules

Choose the branch from what the input actually is. The three are not interchangeable, and using the wrong one is how an already-clean cutout gets re-matted and loses its edges.

Default delivery, when the user says nothing about the background or the canvas: the subject isolated on a genuine transparent canvas, exported as PNG, at the source ratio. Keeping a background, cropping, outpainting, rotating, or changing the ratio happens only on an explicit request.

**Branch (a), opaque background.** Cut out. State all three, or the model produces a fake-transparent white background:

1. The background is genuine alpha: `Export a PNG with a genuine alpha transparency channel.`
2. No simulation: `Do not simulate transparency using a white background, solid-color background, or gray-and-white checkerboard pattern.`
3. Solid content stays opaque: `Keep the character, clothing, hair, and all solid elements fully opaque; preserve partial transparency only for elements that are genuinely translucent in the source. Allow only minimal natural antialiasing along the outer contour.`

**Branch (b), alpha already present.** Normalize, never re-cut:

> The source already carries an alpha channel. Preserve the existing silhouette, edges, and canvas exactly; do not re-matte, do not redraw the contour, and do not shift the subject. Normalize the channel instead: solid elements at Alpha 255, partial alpha kept only where an element has nothing behind it (an outer glow, a light trail, a detached wisp), translucency lying over the character left opaque and drawn in RGB, empty areas at Alpha 0 with no colored residue, and no new fringe along the contour.

**Branch (c), damaged alpha.** Repair before anything else: fill interior holes in solid elements to 255, clear fringe, halo, and colored pixels sitting under Alpha 0, then apply the branch (a) rules to whatever is left.

Alpha values are a requirement handed to the model; a text prompt cannot set channel values pixel by pixel. Say so in the delivery note and ask the user to verify the channel after generation.

Additional prohibitions: transparent holes or unexplained semi-transparent patches inside solid elements, white fringes, dark outlines, halos, color contamination, and accidental cutouts.

Where the translucency sits decides how it is made, and this is the single ruling for the whole bundle: a veil, a sheer layer, or smoke lying **over** the character or over another object is drawn, so it stays at Alpha 255 and its see-through quality comes from RGB color and value, never from a punched hole. Alpha below 255 is reserved for elements that have nothing behind them in the source, such as an outer glow, a light trail, or a detached wisp of smoke at the silhouette edge, and only where the source already shows it.

## 2. Detecting white backgrounds and checkerboards

- A white background is not white content: require "completely remove every white background region that is not the character or the artwork, and set it to transparent". Never keep the background because the color is close, and never delete white garments, white lace, or white lettering by mistake.
- If a checkerboard has been painted into the pixels, identify it as fake transparency and remove it (set Alpha to 0). Never replace it with a solid color, and never delete a genuine checkerboard pattern that belongs to the artwork.
- After export it must be verifiable: background pixels at Alpha 0, subject at Alpha 255.

## 3. Semi-transparent elements: declare ownership first, then preservation

Fixed pattern:

> Fully preserve the [element]. Do not mistake it for background content, erase it, crop it, shrink it, or diminish its visibility.

- **Veils and sheer fabric**: preserve structure, contour, folds, drape, mesh texture, semi-transparent quality, light transmission, layering, and shading; never turn it into an opaque white solid; separate the foreground veil layer from the background at the boundary.
- **Smoke**: preserve original form, direction, curl flow, density, and edges; keep contour and internal light-and-dark even when pale, softly edged, and low contrast; forbid rigid lines, solid white blocks, and excessively blurred glowing clouds.
- **Neon and glow**: preserve neon colors, luminous effects, glow, rim lighting, and contrast; never weaken brightness or glow intensity; avoid white or gray halos and broken glow effects. If the user asks to soften it, write only `subtle, restrained, premium-looking light scatter` and forbid large light rings, strong lens flares, exaggerated starbursts, glitter particles, neon-like illumination, and rectangular haze.
- **Water rings and droplets**: preserve transparency layers, refraction, reflection, highlights, and fine ripples; never simplify into ordinary white dots or blurred blobs; where a water contour is visible only against the black background, "recover it through precise edge preservation and necessary local reconstruction; do not simply erase it or over-cut it".
- **Colored ribbons and streamers**: treat them as must-keep foreground; render the semi-transparent look through color and value, not by lowering Alpha.
- **Wings, books behind the character, dolls, gears, crystals**: declare them explicitly as parts of the character or the composition, not as background.

## 4. Cutout-stage safety catch

> This step is purely a background removal operation. Do not repaint, smooth, or reinterpret any surface. Preserve the original three-dimensional volume, fabric tension, and fold structure exactly as depicted.

> Do not reconstruct or modify the garment neckline, garment edges, or the character's silhouette during isolation.

Clear residue after isolation: `Remove residual background fragments, text artifacts, color fringes, and unwanted halos.`

## 5. Cropping

- Crop only blank and excess margins: `Crop away excessive blank margins. Adjust the crop to the existing composition rather than stretching or distorting the artwork.`
- Name the crop baseline: `Crop the image at the area below the character's knees.`
- Cropping must not remove headpiece, hair tips, or held items; achieve a target ratio first by combining "crop blank margins with extend the other side".
- Pure character showcase, done by default: `Crop only the excessive empty band above the character so the headroom is tight, about 3 to 6 percent of the frame height.` Measure the gap from the highest point of hair, ears, horns, a headpiece, or a raised prop; never crop into them. The top band is the only crop: do not crop the left edge, the right edge, or the bottom, so the full width and the full lower frame are kept, and never stretch or squash. Any standard-ratio finish is done by extending the canvas vertically with transparent pixels, never by cropping a side.

## 6. Outpainting

- Fix the baseline and direction: `Extend the canvas horizontally from the center of the original image.` or `Expand the canvas downward from the bottom edge.`
- Never stretch to fake a ratio: `Do not stretch, compress, or non-uniformly scale the original to reach the target ratio.`
- Requirements for the new area: continue the original style, color transitions, light direction, and spatial depth; leave no seam, repeated pattern, or mirror trace.
- Content of the new area: when extending a transparent-background image, keep the added region transparent and generate no extra figures, objects, or background.
- When space is needed: `Extend the canvas rather than stretching the character.`
- Scaling down is only for an explicit "fit more content" request: `Slightly scale down the existing image content, proportionally and uniformly.` Never scale down to fake a ratio, and never scale down when a crop or an extension would do.

## 7. Rotation

> Treat the rotation as a unified rigid transformation. Preserve the relative positions, proportions, pose, structure, and details of all elements within the character. Do not rotate the head, torso, limbs, or decorations independently.

- State the pivot: `around the exact center of the image` or `around the character's own visual center`.
- State the angle: `20 degrees clockwise`, `25 degrees clockwise`.
- Reserve edge space to prevent cropping; when the canvas is exceeded, extend the canvas rather than compress the character.

## 8. Ratio

- Priority: a ratio the user names always wins. Only when the user names none does the original ratio hold, apart from the two exceptions below.
- Default, no user ratio: `Strictly preserve the original width-to-height ratio and canvas proportions. Do not crop, expand, stretch, compress, rotate, or recompose the image.` This governs the ratio itself; it does not cancel a crop, an extension, or a rotation the user explicitly asked for, and it does not cancel the two standing housekeeping defaults below, which need no request.
- Exception, content clipped by the frame: when the source frame cuts off part of an element, such as hair tips, a veil edge, a skirt hem, shoes, or a held prop, extend the canvas just enough to restore that element with the same design continued naturally. Set no fixed percentage, invent nothing new to fill the space, and name in the prompt which part was clipped.
- Exception, pure character showcase: when the deliverable is a bare character on transparency (background removed, one figure, no scene), empty area above the figure is excess margin, not composition. Crop it by default, without waiting for a request: leave about 3 to 6 percent of the frame height as headroom above the highest point of hair, ears, horns, a headpiece, or a raised prop, never clipping any of them. The top band is the only crop: never crop the left edge, the right edge, or the bottom, so the canvas keeps its full width and its full lower frame. Never stretch or squash, and never turn a side margin into a ratio tool. Any other ratio change requires an explicit user request. When a standard ratio is wanted, reach it only by extending the canvas vertically with fully transparent pixels - never by cropping the left, right, or bottom edge, and never by inventing content - and list it as an optional step in the delivery note.
- Change the ratio: use only cropping and outpainting; `Do not stretch, squash, or distort the character to fit a different ratio.`
- Name the target canvas (9:16 portrait, 16:9 landscape, 16:10, 12:16) and the implementation path (which side to crop, which side to extend).

## 9. Verification checklist

- Background Alpha is 0, solid subject elements are Alpha 255, and there are no transparent holes inside solid elements; translucency lying over the character is drawn in RGB, and only elements with nothing behind them keep partial alpha.
- The ratio matches the user's request; with no request it matches the source, except that an element clipped by the frame may be extended to restore it, and in a pure character showcase only the empty band above the figure is trimmed to a headroom of about 3 to 6 percent, leaving the left, right, and bottom edges untouched; a standard ratio, when wanted, is reached only by vertical transparent padding.
- Outside the contour there is only natural antialiasing: no white fringe, dark edge, or color halo.
- Semi-transparent elements survive, with layer count, boundary, and transparency matching the source.
- Canvas ratio matches the request; the character is neither stretched, compressed, nor mirrored.
- The extended area has no seam, no repeated pattern, and no invented figures or objects.
- Text, watermark, logo, grid, and lighting residue are fully cleared.
- The outer outline is gone, and no new outline or halo was generated.
