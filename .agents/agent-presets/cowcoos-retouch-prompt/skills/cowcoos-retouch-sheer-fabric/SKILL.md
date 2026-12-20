---
name: cowcoos-retouch-sheer-fabric
description: Rendering playbook for sheer fabrics such as bridal tulle, organza, chiffon, and illusion tulle. Gives the four sheer types and their optical differences, the five rendering dimensions, noise and muddiness controls, a ready-to-use Sheer Fabric Rendering module with per-material addenda, region-based handling for a wedding dress, and the distinction between visual translucency and file alpha.
whenToUse: Load when the image contains a veil, a tulle skirt, sheer sleeves, an illusion neckline, an organza structure, or any semi-transparent overlay, or when sheer areas render as opaque white cloth, gray noise, or dense mesh clutter.
---

# Sheer Fabric Rendering

Core proposition: sheer fabric is not "transparent". It is semi-transparent, light-transmitting, layered, background-softening, and still structurally present. Never reduce it to `transparent fabric` or `highly detailed sheer fabric`; control light transmission, material, layering, and edge separately.

Failure modes to prevent, in the order they appear: sheer rendered as opaque white cloth; semi-transparent areas turned into gray-white speckle; random mesh, grain, and broken lines across the tulle; several layers collapsing into one white or gray mass; a veil blurring the face and hair far too much; plastic, glassy, or metallic reflections on the edges; the skirt losing its lightness and turning heavy and stiff.

## 1. Four sheer types

Do not use one description for all of them; their optics differ.

| Type | Optics and structure | Typical use | What to write |
|---|---|---|---|
| Soft tulle | Light, soft, fine open mesh; gentle semi-transparency; each added layer increases occlusion | Veil, voluminous bridal skirt | `fine airy mesh`, `gentle light transmission`, `soft layered opacity` |
| Organza | Thin but with body; good light transmission; a fine sheen; holds crisp folds and a three-dimensional outline | Structured skirt layers, decorative overlays | `crisp yet delicate folds`, `subtle satin-like sheen`, `structured fabric volume` |
| Chiffon | Soft, fluid, strongly draped; soft diffusion; fine folds; no obvious mesh | Floating veil, light hem | `fluid flowing drapery`, `delicate matte surface`, `gentle light diffusion` |
| Illusion tulle | Extremely thin, strongly see-through; the boundary against skin is weak; keeps the skin's color and structure | Sheer shoulders, sleeves, décolletage overlay | `subtle visibility of the underlying tone`, `soft boundary`, `preserve the underlying structure` |

What all four share: white alone cannot prove the fabric exists. Show it through background show-through, edge highlights, folds, and layer overlap.

## 2. Five rendering dimensions

1. **Light transmission.** Light passes through but is not lossless like glass. The subject or background behind the sheer area stays visible; colors seen through it are slightly softened; the fabric itself carries a faint white or milky cast; no large opaque white block.
2. **Layering.** Transparency is not constant. Single layer: clear transmission, detail behind still readable. Double layer: slightly more occlusion, soft color blending. Multiple layers: progressive occlusion into a natural milky area, with light transmission and spatial separation still visible between layers.
3. **Edge definition.** Sheer fabric is thin, so its edge is not a heavy contour. Use a fine soft edge, a faint highlight where light strikes, and an outline defined by background contrast. Never a continuous bright white outline.
4. **Drapery.** Folds are light, continuous, and natural. Never render them as the heavy folds of thick cloth.
5. **Microstructure.** A fine weave may exist, but its density must be controlled. The mesh is a material property, not noise.

## 3. Noise and muddiness control

| Problem | Constraint |
|---|---|
| Random speckle | Remove irregular dot-like texture |
| Mesh too dense | Keep a fine, even weave; do not multiply the grid |
| Sheer area turning white | Preserve the show-through of the color and contours behind it |
| Chaotic folds | Use continuous, natural fold direction |
| Over-bright edges | Limit the highlight area; no white halo |

Words that backfire: `Highly detailed mesh texture`, `Extremely fine net pattern`, `Ultra-detailed fabric fibers`. They push the model to cover the whole sheer area with dense mesh and speckle.

Preferred block:

```
Fine and delicate fabric weave,
subtle and evenly distributed mesh structure,
restrained textile micro-details,
clean and consistent fabric surface,
no excessive visible fibers,
no random speckles or irregular patterns.
```

To express transparency, describe what is behind the fabric rather than repeating that it is transparent. For a veil over the head: the hairstyle behind it is still recognizable, the facial features keep a clear structure, the complexion shows through naturally, the fabric carries a slight milky cast, and the covered region has a soft shift in brightness and contrast. This is a far stronger constraint than `transparent veil`.

Layers must not share one opacity: single-layer areas read more open, overlapping areas read more milky, and both keep some background information.

## 4. The Sheer Fabric Rendering module

Keep sheer fabric in its own section; do not bury it inside a general wedding-dress material paragraph.

General version, for veils, tulle skirts, sheer sleeves, and overlay layers:

```
Refine the sheer fabric with delicate, natural and physically coherent translucency.
Preserve the lightweight and airy qualities of the original fabric.
Maintain subtle light transmission, allowing the underlying subject, colors, contours and structural details to remain naturally visible through the sheer layers.
Create soft and gradual tonal transitions between overlapping fabric layers.
Preserve delicate folds, natural draping, subtle fabric tension and graceful contours.
Render fine and consistent textile structures without excessive mesh patterns or artificial micro-textures.
Use restrained, soft edge highlights to define the fabric silhouette without creating harsh white outlines.
Maintain a clean, refined and lightweight appearance with balanced transparency, natural light scattering and realistic fabric layering.
Avoid opaque white surfaces, muddy gray transparency, random speckles, excessive mesh density, noisy fabric patterns, plastic-like reflections and harsh edges.
```

Add one of the following to the module:

- **A. Veil**: `Delicate translucent bridal tulle veil, softly flowing over the head and shoulders, subtle visibility of the underlying hair and facial features, fine airy mesh, gentle light transmission.`
- **B. Tulle skirt**: `Multiple layers of lightweight translucent tulle, naturally overlapping and flowing, soft volumetric folds, subtle differences in transparency between layers, airy and graceful skirt silhouette.`
- **C. Organza**: `Fine translucent organza, crisp yet delicate folds, subtle satin-like sheen, structured fabric volume, controlled light transmission.`
- **D. Chiffon**: `Lightweight translucent chiffon, fluid flowing drapery, soft natural folds, delicate matte surface, gentle light diffusion and graceful movement.`

## 5. Region-based handling for a wedding dress

Never treat the whole dress as one translucent material. Split it:

| Region | Strategy |
|---|---|
| Veil | High transmission, softly covering the subject |
| Skirt outer layer | Semi-transparent, emphasizing layering and volume |
| Skirt inner layer | Progressively more occlusion |
| Lining | Keep the opaque structure of the original design |
| Lace trim | Keep its independent pattern; never let transparency dissolve it |
| Sheer edges | Soft contour with a local highlight |

The two errors to prevent: turning the lining transparent as well, and melting an independent lace pattern into the mesh of the tulle.

## 6. Visual translucency is not file alpha

A sheer layer in an illustration is ordinary RGB image content. Its transparency is produced by the color showing through from beneath, brightness blending, and edge behavior. It does not require, and must not receive, real transparency in the file.

- Keep the character silhouette fully opaque; a veil inside the silhouette is drawn, not punched through.
- Only the background-removal step touches the alpha channel, and it only clears pixels outside the character.
- Never write an instruction that would create alpha holes inside the character to "make the veil see-through".

This is the same rule as the alpha skill, stated from the material side.

## 7. Garment material analysis

Identify materials inside the garment, not just the garment category:

- **Opaque**: satin, lining, heavy cloth
- **Semi-transparent**: tulle, organza, chiffon
- **Decorative**: lace, embroidery, beading
- **Structural**: folds, hoop and crinoline, seams

Render each group separately and control its own transparency, texture density, lighting, edge, and layering; then check that the groups did not contaminate each other. When the fabric cannot be read from the pixels, name the garment category and the visible finish, and let the generation model infer the rest.

## 8. Workflow and quality gate

For a model that supports image-to-image or local repaint:

1. Fix the actual coverage of the sheer area first.
2. Define separate repaint regions for veil, skirt, and sheer sleeves.
3. Keep the complexion, hair, and main dress structure as reference.
4. Repaint only the sheer area that needs improvement.
5. Verify that light transmission looks natural and that the layers are still distinguishable.

Denoising strength trades fidelity against change: the higher it is, the more the reference image moves. Match it to the size of the repair instead of using a high value by default.

Quality gate, six standards:

- [ ] The sheer fabric transmits light but does not disappear.
- [ ] It reads as white but never as opaque white cloth.
- [ ] It carries texture but never turns into speckle.
- [ ] It has layers but never collapses into a gray-white mass.
- [ ] It has highlights but never a plastic reflection.
- [ ] It stays light and airy but keeps the original skirt structure and coverage.

The last one dominates: never sacrifice the original garment design in order to show transparency.
