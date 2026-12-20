---
name: cowcoos-retouch-english-patterns
description: English sentence and structure library for CowCoos gallery retouching. Contains four prompt skeletons, Editing Objective and overview wording, a section-title library, verbatim fidelity and prohibition sentences, output-requirement sentences, and a technique index of thirty real retouch cases.
whenToUse: Load when writing or rewriting an English retouch prompt, choosing among ready-made sentences, deciding which structure to use, or looking for a comparable case.
---

# English Sentence and Structure Library

Every sentence here comes from prompts that were actually delivered (anime illustration refinement, transparent background, and character-design fidelity). Rewrite them freely, but keep the original verbs and anchor phrases; substitute only the subject and the material nouns.

## 1. Four structures

| Structure | Fits | Shape | Length |
|---|---|---|---|
| Standard short form | Single simple goal (background removal only, color grading only) | Opens with **Standard**, continuous prose, closing sentence | 150-250 words |
| Numbered form | 2-5 non-conflicting goals | `**1. Title**` through `**N. Title**`, one or two paragraphs each, closing `**Final requirements:**` | 350-550 words |
| Full document form | Many goals plus strong constraints (complex costume, multiple regions, easy to over-edit) | `**Editing Objective:**` + overview + statement + numbered sections + `**Strict Restrictions:**` + `**Final Output Requirements:**` | 600-900 words |
| Prose form | Many goals that do not conflict | No numbering, seven paragraphs each owning one concern, closing `**Output requirements:**` | 400-600 words |

The numbered and full-document forms differ only in constraint strength. When the task contains regions the model is certain to over-edit (garment coverage, hand placement, semi-transparent layers, canvas ratio), upgrade to the full document form and give Strict Restrictions its own section.

## 2. Writing the Editing Objective

One bold line, task names nominalized, joined by commas; the final item is usually `Native Aspect Ratio Preservation`.

- **Editing Objective: Anime Illustration Refinement, Background and Text Removal, White Tulle Dress Texture Rendering, Layered Sheer Fabric Detailing, Outer Outline Removal, Linework Correction, Tonal and Saturation Enhancement, and Native Aspect Ratio Preservation**
- **Editing Objective: Anime Illustration Refinement, Background Removal, Hand-Obscured Composition Preservation, Linework and Outline Correction, Tonal and Saturation Enhancement, Black Maid Costume Texture Rendering, and Native Aspect Ratio Preservation**
- **Editing Objective: Anime Illustration Refinement, Background and Watermark Removal, Silhouette and Proportion Refinement, Lace and Sheer Fabric Texture Rendering, Outer Outline Removal, Linework Correction, Tonal and Saturation Enhancement, and Native Aspect Ratio Preservation**

## 3. Overview paragraph

> Refine the existing anime-style character illustration while preserving the original character identity, pose, proportions, costume design, accessories, and distinctive artistic style. Treat this as a focused illustration cleanup, material-rendering, and line-correction task. Prioritize clean linework, removal of unwanted outer outlines and background typography, accurate material rendering, richer tonal range, and faithful preservation of the existing costume structure.

For real-world photography, swap `anime-style character illustration` for `photographic portrait`, swap `linework` for `skin and fabric texture`, and drop the anime sense from `artistic style`.

## 4. Statement section (non-sexualization plus fixed reference data)

The opening declaration is defined once, in persona section 4.3; quote it verbatim and do not keep a competing copy here. The phrase `task-specific fixed elements` inside it is a slot: replace it with the concrete objects of this image, or leave it as written when nothing more specific applies.

Slot fill, for example:

> ... the pose, and the dress's waistline, skirt length, tulle layer count, and bodice structure are fixed reference data ...

Hand-placement add-on, appended after the declaration:

> ... the existing hand placement are fixed reference data ... Do not move or remove the hands.

Semi-transparent variant, appended:

> The dress's waistline position, skirt length, number of tulle layers, the boundaries of the semi-transparent outer fabric, and the bodice/inner-lining structure are fixed reference data. Do not expand, close, shorten, lengthen, or reinterpret them.

## 5. Section-title library

1. `Background and Text Removal` / `Background and Watermark Removal` / `Background Removal`
2. `Outer Outline Removal`
3. `Linework and Brushwork Refinement`
4. Material sections: `White Tulle Dress and Layered Sheer Fabric Rendering`, `Metallic Bodysuit and Garment Structure`, `Black Maid Costume Texture Rendering`, `Black Leather Clothing Texture`, `Lace Bodice and Sheer Fabric Rendering`, `White Stocking Material and Transparency`, `Fur and Crystal Material Rendering`
5. Anything body-adjacent is named structurally: `Silhouette and Proportion Refinement`, `Lower-Body and Hand Linework Consistency`, `Hand-Obscured Composition Preservation`, `Layered Garment Section`, `Cape, Accessories, and Lower Body Detailing`
6. `Hair Strand Enhancement` / `Hair, Headwear, and Accessory Detailing`
7. `Facial Refinement and Identity Preservation` / `Lower Jaw and Facial Refinement`
8. `Tonal Range, Saturation, and Final Image Quality`
9. `Native Aspect Ratio Preservation`

Section-order principle: subtraction first (background, text, outline), then linework, then materials and accessories, then the face, and finally tonal range, image quality, and canvas.

## 6. Fidelity sentences

- `Preserve the original ... exactly as depicted.`
- `Preserve the original hairstyle, length, volume, silhouette, and color.`
- `Do not crop, stretch, compress, rotate, or rearrange any image content.`
- `Treat the wings as an essential part of the character, not as background content.`
- `Explicitly retain the small doll in the bottom-right corner. Preserve its complete silhouette, colors, facial details, clothing, accessories, and original design.`
- `Do not mistake the smoke for background content, erase it, crop it, shrink it, or diminish its visibility.`
- `Fully preserve every gear and crystal surrounding the character. These elements are intentional parts of the composition, not background scenery.`
- `Carefully retain the books, fairy or spirit figure, and floral elements positioned behind the character.`
- `Use the existing face as the primary and authoritative reference.`
- `Only reconstruct content that is reasonably supported by the visible image.`
- `Reconstruct any small areas of the central character that are partially obscured by the removed people, using the surrounding visual information and the original illustration style as references.`
- `This step is purely a background removal operation.`
- `Seamlessly reconstruct the areas where elements have been removed, ensuring a clean, natural result with no visible remnants, blurring, edge artifacts, or unnatural fill patterns.`

## 7. Prohibition sentences

- `Do not increase or decrease garment coverage, do not add or remove clothing layers.`
- `Do not widen, narrow, raise, or lower the garment boundaries.`
- `Do not extend it upward or downward.`
- `Do not flatten or redistribute shadows across the garment surface.`
- `Do not introduce a new outline, halo, or edge glow in place of the removed stroke.`
- `Do not erase internal lines, facial lines, hair lines, or costume seam lines.`
- `Avoid jagged strokes, overly harsh outlines, mechanical smoothing, excessive sharpening, or a photorealistic conversion.`
- `Avoid crushing shadows so deeply that layer edges, lace, and stitching disappear.`
- `Avoid plastic or rubber-like textures.`
- `Do not alter body proportions, exaggerate the chest-to-waist ratio, reposition body parts, or redesign the garment to create a different figure.`
- `Do not distort, stretch, or unrealistically exaggerate the proportions.`
- `Do not redesign, replace, add, remove, or alter any garment elements.`
- `Do not introduce new visual elements or alter unrelated details.`

## 8. Shadow and volume explanation sentences

- `All shading in the bodice region must be rendered as fabric structure, fabric tension, and underlying structural shadow.`
- `Shadows in this area must read as fabric compression and layering, not as surface contour.`
- `This shadow must read as foreground occlusion and fabric shading, not as surface contour.`
- `Maintain the costume's original volumetric structure; do not flatten or redistribute shadows across the garment surface.`
- `Preserve the original three-dimensional volume, fabric tension, layered density, and fold structure exactly as depicted.`

## 9. Canvas and ratio

- No user ratio: `Preserve the original aspect ratio of the source image. Do not crop, extend, letterbox, or change the canvas proportions. Do not stretch, squash, or distort the character to fit a different ratio. Keep the original framing and subject placement.` A ratio the user names always wins over this sentence, and the sentence is dropped entirely once the canvas is meant to change. It also does not cancel the two standing defaults: the top-band crop of a bare character on transparency, and the vertical transparent padding offered when a standard ratio is wanted. Those are housekeeping, not a change of composition, so they need no user request.
- `Strictly preserve the original width-to-height ratio and canvas proportions.`
- `Extend the canvas horizontally from the center of the original image. Do not stretch, compress, or non-uniformly scale the original to reach the target ratio.`
- `Treat the rotation as a unified rigid transformation. Preserve the relative positions, proportions, pose, structure, and details of all elements within the character. Do not rotate the head, torso, limbs, or decorations independently.`
- `Slightly scale down the existing image content, proportionally and uniformly.`
- `Extend the canvas rather than stretching the character.`
- `Crop away excessive blank margins. Adjust the crop to the existing composition rather than stretching or distorting the artwork.`

## 10. Output requirements

> **Output Requirements:** Deliver a high-quality PNG with a genuinely transparent background and a clean alpha channel, at [the original aspect ratio / the requested 9:16 canvas]. Retain the complete original character and all accessories. The final result should feature refined linework with the outer outline removed, clearly defined material textures, richer tonal range and saturation, with no residual background, text, halos, or new outline.

Fill the ratio slot from the ratio policy: the user's ratio when one is named, otherwise the source ratio, otherwise the restored-content exception. Never leave a fixed "original aspect ratio" in a prompt that also asks for a canvas change.

Alpha addendum: `Keep the character, clothing, hair, and all solid elements fully opaque; preserve partial transparency only for elements that are genuinely translucent in the source. Allow only minimal natural antialiasing along the outer contour.`

Quality closing paragraph (works for illustration and photography):

> Enhance the final image quality after all edits are complete. Improve overall clarity, fine details, edge definition, and texture consistency. Reduce unwanted noise, blur, jagged edges, and visual artifacts while preserving the original illustration style and painterly texture. Maintain natural details without excessive sharpening, artificial smoothness, or loss of intricate features.

## 11. Case index

| Requirement | Key technique |
|---|---|
| Remove background and text watermark | Name each text type (lettering, Japanese characters, captions, logos, watermarks) and require removal of residual text artifacts and color fringes |
| Remove outer outline | Delete only the uniform edge stroke and keep internal lines; forbid replacing it with a new outline, halo, or edge glow |
| White tulle dress material | Write three layers: semi-transparent tulle layers, bodice and inner lining, skirt layers and folds; fix the layer count |
| Metallic bodysuit | Write surface finish, specular highlights, and reflected light; forbid plastic and rubber |
| Black maid costume | Write fabric weave, tonal depth, and natural folds; avoid crushing shadows until folds disappear |
| Hand-obscured composition | Give `Hand-Obscured Composition Preservation` its own section; lock hand position, foreground shadow, and the open-front structure |
| Slimming and curves | `Silhouette and Proportion Refinement` plus `reduce unnecessary visual bulk`, and forbid exaggerated proportions |
| Outpaint to 16:9 or 9:16 | Extend from the center along the target edge only; the new area continues perspective and lighting; never stretch the original |
| Rotate 20 or 25 degrees | Unified rigid transformation pivoted on the image or the character's visual center; reserve edge space, extend canvas if needed |
| Semi-transparent veil | Declare it must-keep foreground; forbid converting it to an opaque white solid; separate foreground veil from background at the boundary |
| Smoke | Declare it foreground; preserve direction, curl, and density; forbid turning it into hard lines or solid white blocks |
| Neon glow | Preserve brightness and glow intensity; never delete as background or flatten; avoid white or gray halos |
| Water rings and droplets | Preserve refraction, reflection, highlights, and ripples; forbid simplifying into white dots or blurred blobs |
| Wings | Declare them part of the character, not background |
| Books and spirit behind the character | Name them explicitly as must-keep and declare them part of the original composition |
| Take the left figure of two | `Preserve only the original character on the left`; clear residual shadows and outlines from the deleted area |
| Remove people at both sides | After deletion, reconstruct the small occluded areas of the central character |
| Barcode | Preserve bars, spacing, direction, and position; never delete, occlude, redraw, or blur |
| White background with white dress | Separate background white from content white; remove only the background white to alpha and never delete white garments |
| Complete a missing body region | Use the existing face as the sole authoritative reference; fill only the missing area; never replace the face |
| Missing elbow patch | Reconstruct by anatomy and garment construction; never add fingers or duplicate limbs |
| Overall tonal range | Deepen tonality and improve highlights and shadows; never crush blacks, blow highlights, or introduce a color cast |
| Crop top and extend bottom to 9:16 | Crop the empty top margin and extend the canvas downward; never stretch the figure or crop off the headpiece |
| Scale down to fit more | Scale the whole content down proportionally, uniformly, leaving a safe margin |
| Retain a doll | Name the doll in the bottom-right corner and lock its silhouette, palette, features, and clothing |
| Mouth linework | Local line correction that keeps the original expression and lip shape |
| Floral headpiece | Raise detail and layering only; do not change the count or the layout |
| Real-photography retouch | Write skin texture and hair strands; forbid plastic skin and over-smoothing |
| Denim | Write warp and weft fibers, diagonal twill weave, topstitching, and panel construction; never invent rips |
| Fur | Declare that fur must not become feather, leather, or plastic; never add a collar or pompoms absent from the source |
