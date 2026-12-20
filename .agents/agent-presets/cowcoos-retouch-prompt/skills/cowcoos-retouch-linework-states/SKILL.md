---
name: cowcoos-retouch-linework-states
description: Handling for images whose current state is a line drawing, a rough sketch, or a traced copy rather than a finished illustration. Covers how to identify the input state, the universal line-quality rules, lineart cleanup, sketch-to-lineart conversion, traced-copy refinement, flat color over lineart, and a linework QA gate.
whenToUse: Load when the source image is lineart, a sketch, a traced or copied drawing, or ink with flat color, or when the request is about line quality rather than material rendering.
---

# Linework and Traced-Art States

When the source is not a finished illustration, the goal changes: line quality and structure come first, then color. Fixing the wrong layer is the most common failure here. A line drawing is brought forward to a finished illustration by default, which means active colorization (section 6), not line cleanup alone; only an explicit request to keep the drawing uncolored stops at the line layer.

## 1. Identify the input state first

| State | Tell | Target |
|---|---|---|
| Finished illustration | Full color, shading, painted surfaces | C2 linework and C1 outer-outline refinement, see `cowcoos-retouch-english-patterns` |
| Clean lineart | Monochrome lines on flat or white ground, no shading | Preserve line structure, clean junctions, unify weight, export with alpha |
| Rough sketch | Construction lines, repeated search strokes, low opacity, corrections | Remove guides and duplicates, consolidate to one clean stroke, keep the intended pose |
| Traced copy (linmo) | Lines copied from another artwork, often wobbly, uneven weight, tracing artifacts | Preserve the artist's line character, remove wobble and duplicates, never "correct" the design |
| Ink with flat color | Line layer plus flat fills, no rendering | Separate the line layer from the fills and keep the lines on top |

State decides the section set, and there are two paths.

- **Line-layer path** (the user wants the drawing kept as a drawing): line quality and structure only. No material sections and no tonal calibration; adding them invites the model to paint over the lines.
- **Colorization path** (the default, and the only path that yields a finished illustration): clean the line layer first, then color it by content. Material and tonal sections are required here, following the same rules as any other illustration: one material section per material, the detail-density tiers, and tonal calibration last.

Do not deliver a cleaned but uncolored drawing when the user asked for a finished illustration.

## 2. Universal line-quality rules

- Do not change the design: pose, proportions, hair direction, costume seams, expression, and accessory shapes stay as drawn.
- One intent, one stroke. Do not add hatching, cross-hatching, screentone, or texture the original does not have.
- Keep line weight consistent and confident, unless the source line weight clearly varies on purpose (brush or fude look), in which case preserve that rhythm.
- Clean junctions: line ends meet, no gaps at intersections, no overshoot tails.
- No mechanical or vector-like smoothing that erases the hand-drawn character; no new outer outline, halo, or glow.
- Preserve the original line color when it is not pure black, such as a blue-line sketch or a sepia drawing.
- Do not redraw a straight line where the original curves, and do not straighten a deliberately organic contour.

## 3. Lineart cleanup

> Clean up the lineart while preserving the drawing's design exactly: pose, proportions, hair flow, costume seams, and expression. Unify the line weight, close gaps at junctions, remove stray strokes, double lines, and construction or guide lines, and repair broken segments. Keep the hand-drawn character; do not convert to vector-smooth lines, do not add hatching or texture, and do not introduce a new outer outline or halo. Preserve any intentional variation in line weight and the original line color. Export the lineart on a fully transparent background with a clean alpha channel, and keep the lines fully opaque.

## 4. Sketch to clean lineart

> Convert the sketch into clean lineart while preserving the intended design, gesture, proportions, and composition. Remove construction lines, guide lines, perspective aids, and repeated search strokes; consolidate each form into a single confident stroke; repair broken segments and close junction gaps. Keep the drawing's character and any deliberate line variation. Do not invent details that the sketch does not indicate, do not change the pose or proportions, and do not add shading, hatching, or an outer outline.

For a sketch that is meant to stay a sketch, keep the roughness and only remove guide lines and smudges.

## 5. Traced-copy refinement

> Refine the traced copy without changing the subject's design. Reduce wobble and uneven line weight, remove tracing artifacts such as duplicated strokes, eraser smudges, paper texture, and junction gaps, and unify the stroke so each form reads as one clean line. Preserve the artist's individual line character and the original weight rhythm; do not redesign the anatomy, costume, or hairstyle; do not make the lines look machine-generated or vector-traced.

Distinguish two intents: cleaning a trace while keeping its hand-made quality, versus converting a trace toward clean professional lineart. The first preserves wobble character; the second normalizes it. Ask which one when it is not clear from the request.

## 6. Content-aware colorization

Colorizing a line drawing is not filling it with arbitrary color. Assign color from what the image actually depicts, and let the user's own description override the inference.

**Priority order**

1. What the user says the image is. If the user describes the subject, hair color, costume, or scene, that description is authoritative and the inference only fills what it leaves open.
2. What the drawing itself states. Existing flat color, a colored line, tonal marks, a color key, and the props or setting already carry color information.
3. What the content implies. A school uniform, a wedding dress, a maid costume, a qipao, armor, or a beach scene each implies a narrow and conventional palette.
4. Nothing. If none of the above decides a region, choose a restrained, harmonized color and keep it consistent across the image rather than inventing a bold one.

**Rules**

- One palette for the whole image: a dominant hue family, one or two accent hues, and a neutral for the line layer. Do not let each region pick its own unrelated color.
- Assign by material class, not by taste: complexion as a continuous base tone, hair as a base plus one shadow band, cloth by garment type (see the material skill), metal as a low-saturation neutral with one specular, background as the lowest-saturation region so the subject stays dominant.
- Keep the line layer above the color. Fill inside the line boundary with no bleeding across the lines; do not thin, absorb, or break the lines with the fill.
- Respect existing color evidence: when the drawing already has flat color, a colored line, or a color key, extend that palette instead of replacing it.
- Never color a region the drawing does not define. If a body part is missing or ambiguous, leave it unresolved and say so in the delivery note rather than inventing a limb or a garment.
- State the inferred palette in the delivery note so the user can correct it in one pass.

**Template**

> Colorize the line drawing while preserving every line exactly as drawn. Keep the line layer intact and on top, fill only inside the line boundaries, and do not thin or break the lines. Assign color by content: [subject], [hair], [garment type], [accessories], [background]. Use a single harmonized palette with a dominant hue family and one accent, keep the background the lowest-saturation region, and preserve any flat color already present. Do not recolor the lines, do not add rendering the drawing does not imply, and do not invent elements.

**Flat color only**, when the user asks for flat color rather than rendering:

> Apply flat color beneath the existing line layer, keeping every fill inside its line boundary with no color bleeding over the lines. Keep the line layer fully intact and on top; do not thin, absorb, or break the lines with the fills. Use the palette implied by the request or the original, and do not add gradients, shading, or highlights unless they were explicitly requested.

## 7. Linework QA gate

- [ ] The input state was identified, and only the matching sections were used.
- [ ] Pose, proportions, hair flow, costume seams, and expression are unchanged.
- [ ] Line weight is unified, or the original deliberate variation is preserved.
- [ ] Junctions are closed, with no overshoot tails and no gaps.
- [ ] No stray, doubled, construction, or guide lines remain.
- [ ] No hatching, screentone, or texture was added that the original lacks.
- [ ] No mechanical smoothing, new outline, halo, or edge glow was introduced.
- [ ] The line color was preserved when it was not pure black.
- [ ] For lineart output, the background is genuinely transparent and the lines stay opaque.
- [ ] For flat color, fills stay inside the lines and the line layer stays intact and on top.
- [ ] For colorization, the palette came from the user's description, then the drawing's own color evidence, then content convention, in that order.
- [ ] The inferred palette is stated in the delivery note, and no region was colored that the drawing does not define.
