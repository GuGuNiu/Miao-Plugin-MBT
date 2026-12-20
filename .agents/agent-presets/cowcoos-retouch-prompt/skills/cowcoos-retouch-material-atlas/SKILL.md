---
name: cowcoos-retouch-material-atlas
description: Per-material and per-object rendering atlas. Gives the physical target and the exact misread to prevent for leather, legwear, tights, bandages, semi-transparent layers, qipao, skirts, droplets, fur, dolls, ghosts, sofas, and outer contours, plus the amber-light color-lock technique and the small-object whitelist discipline.
whenToUse: Load when the image contains a specific material or a small object that must survive isolation, or when a material keeps being rendered as the wrong thing (plastic, chalky, skin, or a bodysuit).
---

# Material and Object Rendering Atlas

A material section that only says "highly detailed" does nothing. The value is in naming the physical target and the wrong reading you are preventing.

## 1. How to use

- One section per material. If a garment combines materials, keep them consistent: same garment, same finish.
- Pair the positive target (weave, sheen, matte, thickness, layer count) with at most one negative guard (not plastic, not metal, not chalky, not skin). One guard per material: a stack of guards competes with itself and produces over-correction in long prompts.
- If the material cannot be identified from the pixels, name the garment category instead: suit, tulle dress, JK uniform, maid costume, qipao, swimwear, knitwear. Give the category plus the finish you can actually see, and let the generation model infer the rest. Never assert a weave, gauge, or fibre you cannot see.
- Refine the surface only. Preserve cut, coverage, layer count, color base, and boundaries.
- A small object that must survive goes on the whitelist and appears twice: once in the isolation section and once in the Output Requirements, plus one dedicated refinement section.

## 2. Spec table

| Object or material | Key requirements | Forbidden misreads |
|---|---|---|
| Black leather | Deep black with layered tonal depth, soft sheen, natural folds, seam edges, controlled reflected highlights | Plastic, rubber, mirror-like metal; crushed blacks that erase folds |
| Pink leather | Keep the pink base color, dimensional leather body, controlled highlights, soft sheen | Shifting to black, brown, wine red, purple, or gray; desaturation; global orange wash |
| White legwear | Ultra-fine single-layer knit, low visual volume, soft light scatter, matte finish, dense fine weave, clean seams | Plastic or metallic sheen, chalky white haze, added thickness, changed coverage |
| Black tights | Ultra-fine lightweight single layer, deep black tonal layering, soft matte, soft edge shading where light grazes the contour | Flat solid black, plastic sheen, changed transparency category |
| Bandage | Gauze weave, readable wrap path, consistent layer count, overlap seams, edge thickness, tension lines | Read as a one-piece bodysuit; changed gap position, width, or count |
| Semi-transparent layer | Independent fabric with its own weave, hem edge, soft folds, light diffusion; upper edge meets the top garment, lower edge meets the lower garment's waistline | Moving either edge; expanding or shrinking coverage; read as skin translucency |
| Qipao | Side placket, open-front construction, curved hem, frog buttons and piping, fabric layering | Changed placket or hem; added or removed cloth; flattened volume |
| Skirt | Crisp pleats, layered tiers, soft highlights, structural tension | Changed design, sleeve construction, or coverage |
| Water droplets | Genuine transparency, refraction, specular highlights, condensation feel, physically plausible | Changed leg pose, proportions, or garment boundaries |
| Cat fur | Soft, dense, realistic, natural strand grouping and tonal depth; keep the sleeping pose, shape, and face. Kept by default; remove only when the user asks | Redesigned cat or changed position |
| Doll or ghost | Preserve completely: silhouette, design, colors, proportions, position, edge treatment, translucency. Kept by default; remove only when the user asks | Cut out as background; reshaped; elements added |
| Sofa | Preserve shape, fabric wrinkles, tufting, blue color | Removed as background |
| Outer contour | Remove the uniform outer stroke, keep internal linework and shading | New stroke, halo, or edge glow |

Scope note: the cat fur, doll, and ghost entries describe how to render them, and they are **kept by default** - remove them only when the user says so ("drop the cat", "remove the little ghost"). Q-style figures are the only class removed by default under the owner-mandated classes in `cowcoos-retouch-overlay-triage` section 2b; sprites and fairies are kept by default, exactly like dolls and ghosts. A plush or charm attached to the costume is a costume accessory and always stays.

## 3. Templates for the materials not covered elsewhere

Black leather and a plain skirt are covered by the rows in section 1. For any material without a row of its own, build the paragraph from the same three moves: name the physical target, name the misread to prevent, then the refinements. Tulle, organza, chiffon, and illusion tulle live in `cowcoos-retouch-sheer-fabric`, because a sheer material needs its own section rather than a line in this table. The rest are below.

**Pink leather**
> Refine the [pink leather jacket] while preserving its pink base color and original construction. Restore a dimensional leather body with soft sheen, natural folds, seam edges, and controlled specular highlights. Do not shift the color toward black, brown, wine red, purple, or gray; do not desaturate or apply a global orange cast; do not darken the garment until the folds disappear.

**White legwear**
> Render the white legwear as ultra-fine, single-layer knit hosiery with low visual volume, soft light scatter, and a matte finish. Refine the dense fine weave and clean seams. Do not introduce plastic or metallic sheen, a chalky white haze, added thickness, or any change to coverage.

**Black tights**
> Render the black tights as an ultra-fine, lightweight single layer with deep black tonal layering and a soft matte finish, and soft edge shading where light grazes the contour. Do not flatten them into solid black, add plastic sheen, or change their transparency category. The edge shading is a lighting effect on an opaque fabric, not transparency.

**Bandage**
> Render the bandage as woven gauze with a readable wrap path, consistent layer count, overlap seams, edge thickness, and tension lines. The gaps between wraps are negative space between fabric layers, defined by fabric edge shadows and tension lines. Do not read the bandage as a one-piece bodysuit, and do not widen, narrow, close, or add gaps.

**Semi-transparent layer**
> Render the semi-transparent layer as an independent fabric with its own weave, hem edge, soft folds, and light diffusion. Its upper edge must meet the top garment and its lower edge must meet the waistline of the lower garment. Do not move either edge, do not expand or shrink its coverage, and do not read the layer as skin translucency.

**Qipao**
> Refine the qipao's side placket and open-front construction, curved hem, frog buttons and piping, and fabric layering. Preserve the original placket line, hem curve, and silhouette. Do not change the placket or hem, add or remove cloth, or flatten the garment's volume.

**Water droplets**
> Render the water droplets with genuine transparency, refraction, specular highlights, and a condensation feel consistent with the surrounding material. Refine their placement and scale as depicted. Do not change the leg pose, body proportions, or garment boundaries.

**Cat fur**
> Refine the cat's fur as soft, dense, and realistic, with natural strand grouping and tonal depth. Preserve the sleeping pose, body shape, and facial features exactly as depicted. Do not redesign the cat or change its position.

**Doll or ghost**
> Preserve the [small doll / twin ghosts] completely, including silhouette, original design, colors, proportions, position, edge treatment, and any translucency. Treat them as part of the composition, not as background. Refine their details without reshaping them or adding elements.

**Sofa**
> Preserve the [blue sofa] entirely, including its shape, fabric wrinkles, tufting, and blue color. It is part of the composition and must not be removed as background; refine its fabric detail without changing its form.

## 4. Amber ambient light: hard-exclude the locked colors

Warm environment light is the most common way a locked color gets contaminated. Grade the atmosphere, never the subject's locked colors.

> Reduce the warm amber cast by rebalancing the color temperature of the environment and atmosphere only, so the scene reads clean and neutral. Keep the character's hair color, complexion, leather base tone, legwear color, and doll colors unaffected. Apply the warm ambient light only to environment lighting, shadow hue, rim light, and overall atmosphere; do not apply a global sepia or orange wash, do not shift the subject's white balance, and do not darken the costume.

## 5. Small-object whitelist discipline

Small objects are the most frequently deleted by mistake, because a background-removal model reads them as scenery.

- Name them explicitly: doll, twin ghosts, black cat, blue sofa, second character to keep, designated accessory.
- Announce them in the isolation section as "part of the composition, not background".
- Repeat them in the Output Requirements.
- Give them a dedicated refinement section so the model spends attention on them.
- If an object is partially occluded by something being removed, reconstruct its occluded contour from the surrounding information and clear the removed element's fragments, shadows, and outlines. Reconstructing a silhouette edge is not the same as adding an outline: restore the edge through color and shading, and never draw a new stroke around the object.
