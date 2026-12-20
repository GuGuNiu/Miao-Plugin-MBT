---
name: cowcoos-retouch-render-cleanliness
description: Render-cleanliness handbook. Covers the five global defect classes (noise, texture contamination, muddiness, oversharpening, detail clutter) plus four localized rendering-purity classes (edge contamination, muddy rendering, texture contamination, detail smearing) with a five-way discrimination table and one repair template per class, positive and negative constraint sentences, material wording swaps, detail-density tiers, lighting and upscaling discipline, and a cleanliness checklist.
whenToUse: Load when the user says the image looks dirty, noisy, grainy, blurry, muddy, plastic, or cluttered, when the goal mentions quality improvement, refinement, high-definition restoration, despeckling, or purity, or when an edge, hair, or fabric boundary shows contamination that grain reduction would not fix.
---

# Render Cleanliness

Trigger signals: the user says the image looks dirty, noisy, grainy, blurry, muddy, plastic, or cluttered, or the goal mentions quality improvement, refinement, high-definition restoration, despeckling, or purity.

One-line core principle: **what is wanted is clean detail, not more detail.**

## 0. Classify the five defect types first; a wrong diagnosis means a wrong treatment

"Looks dirty" is not a single fault but an umbrella for several quality defects, and it is not the same as photographic noise. Some images have no grain yet still look muddy, busy, and unclean. Classify before prescribing:

| # | Class | Typical signs | What constraint to apply | What not to do |
|---|---|---|---|---|
| 1 | Grain and speckle noise | Fine grain and speckles in smooth areas such as skin, fabric, sky, walls; colored noise or dense dark dots in shadows; normal when shrunk, all speckle when zoomed | Positive: clean smooth surfaces, clean shadow transitions; negative: unwanted grain, random speckles, noisy shadows | Write only `no noise`; treat a quality problem as a composition problem |
| 2 | Texture contamination | Fabric that should be flat is covered in random texture; implausible fine lines on skin; hair, garment, and background textures bleed into each other; smooth materials turn coarse, greasy, or granular; texture density drowns the design features | Change the material wording (see section 3); negative: excessive micro-texture, dirty surface patterns, texture clutter | Keep adding `highly detailed fabric`, which pours fuel on the fire |
| 3 | Muddiness | Colors lack separation and the whole frame looks gray; shadows are dull and flat; edges of different objects merge; highlight, midtone, and shadow blur together; plenty of detail yet it reads blurry and dirty | Color separation plus tonal layering (see section 5); negative: muddy colors, blotchy shading | Try to save muddiness with more sharpening, which only makes it dirtier |
| 4 | Oversharpening and artifacts | White and dark halos on contours; hair and garment edges jagged or fragmented; visible digital sharpening traces; implausible high-frequency texture inside materials; detail that ignores real structure | Negative: excessive sharpening, edge halos, color artifacts; positive: precise and coherent linework | Ask for `sharp` or `crisp 8K detail` again in the prompt |
| 5 | Detail clutter | Every region is stuffed with detail; background density close to subject density; too many folds, strands, and decorations; clean designs ruined by busy texture; no focal point or breathing room | Detail-density tiers (see section 4); negative: texture clutter, inconsistent surface details | Assume "not enough detail" and pile on more, when the real problem is imbalanced distribution |

## 0b. Rendering purity and edge integrity: four localized classes

"Looks dirty" also covers defects that are not grain at all. They sit on the silhouette, the hair, a hat, gloves, or other specific regions rather than spreading evenly across the frame, and they cannot be cleared with a global denoise. Soft brushwork is not a defect by itself; never trade it for hard-edged cel shading to make an image look clean.

| Class | Signs | Goal |
|---|---|---|
| Edge contamination | Gray halos, dirty boundary transitions, fuzzy outlines, a doubled edge trace, color bleeding at the contour | A single continuous clean edge with natural antialiasing |
| Muddy rendering | Blurred tonal separation, contaminated shadow regions, merged shading masses, inconsistent color transitions | Clear highlight / midtone / shadow partitioning in the original lighting direction |
| Texture contamination, localized | Irregular pigment buildup, unintended speckles, excessive micro-texture, overlapping surface artifacts | Keep the intended texture, remove the unintended one |
| Detail smearing | Blurred hair strands, merged garment folds, muddy decorative details, structural elements that fail to separate | Restored boundary and layering between adjacent details |

Standard instruction block, use almost verbatim when the diagnosis hits two or more of the four:

> Evaluate the cleanliness of the illustration beyond conventional grain and noise reduction. Identify and correct edge contamination (unwanted gray halos, dirty boundary transitions, fuzzy outlines, duplicated edge traces, color bleeding), muddy rendering (blurred tonal separation, contaminated shadows, merged shading masses), texture contamination (irregular pigment buildup, unintended speckles, excessive micro-texture, overlapping surface artifacts), and detail smearing (blurred hair strands, merged folds, muddy decorative details, poorly separated structural elements). Prioritize localized correction rather than indiscriminate smoothing or global denoising. Restore clean and coherent boundaries between adjacent visual elements. Maintain distinct tonal separation between highlights, midtones and shadows without changing the original lighting direction or artistic shading design. Preserve intentional painterly softness, delicate gradients, natural brushwork, original line-weight variation and characteristic illustration textures. Keep hair strands, facial features, garment folds, embroidery, metallic ornaments and fabric details visually distinct and structurally coherent. Do not replace the original rendering style with flat cel shading, excessive sharpening, artificial outlines or uniformly smooth surfaces. The objective is a visually clean, refined and coherent illustration with preserved artistic character, not an artificially polished or textureless image.

### Five-way discrimination: five symptoms, five treatments

| Symptom | Evidence to look for | Action | Never |
|---|---|---|---|
| True grain | Fine, roughly uniform speckle in smooth areas, visible at 100 percent | Denoise locally, on the smooth areas only | Denoise the whole frame and lose line detail |
| Unclean edge | Halo, doubled trace, or color fringe along a contour or hair boundary | Rebuild the edge: one clean contour, natural antialiasing | Add a new outline or harden the silhouette |
| Muddy tonal masses | Two adjacent values read as one; a shadow merges into the garment | Re-separate the tonal bands, keep the light direction | Move the light source or brighten globally |
| Legitimate art texture | Consistent with the style: brush texture, paper grain, knit, mesh | Preserve it, do not touch it | Treat style texture as noise and wipe it |
| Detail smearing | Strands, folds, or ornaments merge into a smear | Restore local value breaks and layering | Sharpen globally |

### Repair templates, one per class

- Edge: `Clean the boundary between [the character and the background / adjacent elements]: remove gray halos, duplicated edge traces, and color bleeding along the contour. Restore a single continuous clean edge with natural antialiasing. Do not add a new outline, do not harden the silhouette, and do not erode the fine hair edge.`
- Muddy: `Re-establish clear tonal separation between highlight, midtone, and shadow in [region]. Keep the original lighting direction and shading design. Do not introduce a new light source, do not shift the hue, and do not flatten the gradient into cel shading.`
- Texture: `Remove unintended pigment buildup, speckles, and overlapping surface artifacts in [region] while preserving the intended [weave / knit / brushed] texture. Reduce micro-texture density without erasing the material's real structure.`
- Smearing: `Restore the boundary and layering of [hair strands / folds / embroidery / ornaments] that currently merge into a smear. Separate adjacent strands and folds with a clean local value break; keep the painterly softness and the original line-weight variation; do not sharpen globally.`

Two hard rules:

- Do not answer "dirty" with stronger sharpening: sharpening amplifies gray edges and texture artifacts.
- Do not answer "dirty" with a longer negative list: prefer the targeted positive repair instruction for the diagnosed class, because a long negative list hardens the render and loses detail.

### Resolution caveat, state it when it applies

When the supplied image is small (for example under about 512 px on the long edge) or is a crop, the visible defects are real but their cause cannot be attributed between the original generation, a prior upscale, repeated img2img, or resampling and compression. Say so in the delivery note, name the defects that are visible, and recommend a re-render at higher resolution or a careful restoration pass; never prescribe a global sharpen as the fix.

## 1. Positive quality constraint sentences (ready to use)

Substitute for the empty phrases `high quality, ultra detailed, 8K, masterpiece` that only push toward more detail:

```
Clean and refined rendering,
smooth and consistent color transitions,
controlled texture density,
clean material surfaces,
precise and coherent linework,
well-defined object boundaries,
balanced detail distribution,
natural tonal transitions,
clear separation between foreground and background,
subtle and restrained surface details,
visually clean and polished finish.
```

## 2. Negative quality constraint sentences

```
unwanted grain,
random speckles,
excessive micro-texture,
dirty surface patterns,
muddy colors,
blotchy shading,
noisy shadows,
random scratches,
excessive sharpening,
edge halos,
color artifacts,
texture clutter,
inconsistent surface details,
compression artifacts.
```

**Usage discipline (important)**: negative terms are themselves guidance, and unlimited stacking shifts the prompt, loses detail, and even creates new artifacts. Match the defect actually diagnosed in section 0 and write only 3-6 terms into the current task; never hang a permanent, oversized negative prompt.

## 3. Material wording: trade "more detail" for "clean detail"

| Not recommended | Better |
|---|---|
| Highly detailed fabric | Clean, finely rendered fabric |
| Ultra-detailed skin | Smooth, natural skin shading |
| Extremely detailed hair | Well-defined, coherent hair strands |
| Rich surface texture | Subtle and controlled surface texture |
| Highly detailed shadows | Clean, soft and well-separated shadows |

The reason is that the model reads `highly detailed` as "add more texture, folds, speckles, and surface detail". What is actually wanted is to **keep meaningful detail and suppress meaningless detail**:

- Fabric keeps its real weave, without random grain everywhere.
- Hair keeps its strand structure, without turning into dense broken lines.
- Skin keeps natural light-and-dark, without piling on pores and spots.
- Background keeps environmental depth, without stealing attention from the subject.

## 4. Detail-density tiers (essential for anime illustration)

| Region | Detail requirement |
|---|---|
| Subject core (face, eyes, design focal point, signature accessories) | High precision; preserve design features, structure, and necessary texture |
| Subject secondary areas (large garment areas, limbs, secondary accessories) | Moderate detail; materials clear but not over-rendered |
| Background and non-focal areas | Low detail; reduce busy texture, keep color and spatial layering |

When writing the prompt, state the tiers explicitly in one sentence, for example: `Maintain a clear hierarchy of detail density: high precision on the face and signature design elements, moderate detail on the garments, and restrained, low-detail rendering in the background.` Hair, skin, garment, and background must not share the same texture density: the subject core carries the finest detail, the secondary areas sit one step softer, and the background is clearly softer, with no region rendered as uniformly fine as the focal point.

## 5. Independent control of light and shadow

Much of what looks like a dirty image is really unclean shadow: gray grain inside shadows, large black patches in dark areas, white halos around highlights, color contamination at object boundaries, and shadow bleeding between skin and garment.

Separating merged tonal bands is allowed and often necessary; what stays forbidden is moving the light direction or redistributing the shadow across the garment surface. Fix the band separation, not the lighting.

```
Clean shadow transitions,
smooth tonal gradients,
controlled highlight intensity,
soft and coherent ambient occlusion,
well-separated light and shadow regions,
natural color consistency,
no blotchy shading,
no harsh tonal contamination.
```

The point is to make the model understand that light has a definite source, direction, and intensity, rather than stacking adjectives such as `cinematic lighting` or `dramatic lighting`.

## 6. Upscaling and multi-pass discipline

When the source already has fine noise, an upscaler magnifies the problem and may invent more implausible texture. The order must be:

1. Confirm the original generated image is itself clean.
2. Confirm the subject structure, linework, and color have no obvious fault.
3. Only then upscale.
4. Choose an upscaling method that preserves the original structure.
5. Control the denoise strength of the second pass so it does not regrow a mass of texture.
6. Finally check edges, shadows, skin, and garment surfaces.

For image-to-image editing, always address denoise strength: too high destroys the original design, too low cannot fix existing problems. Repeated repair is not automatically better, because repeated encode-decode accumulates noise and artifacts and loses high-frequency detail. **Keep the original high-quality image as the editing baseline wherever possible, and check detail, color, and edges for regression at every pass.**

## 7. Eight-point cleanliness checklist (run before delivery)

| # | Dimension | What must be checked |
|---|---|---|
| 01 | Noise control | Random grain, colored speckles, or unnecessary high-frequency noise in smooth areas |
| 02 | Material purity | Random texture contamination on skin, garment, hair, or background |
| 03 | Color consistency | Dirty gray, color-block contamination, banding, or implausible saturation jumps |
| 04 | Linework and edges | Edge aliasing, broken contours, white or dark fringes, oversharpening |
| 05 | Detail density | Whether subject, garment, and background densities are reasonable and free of meaningless decoration |
| 06 | Tonal layering | Whether shadows are muddy, dark areas blocked, or highlights blown |
| 07 | Edge integrity | Gray halo, doubled edge trace, color fringe, or a fuzzy contour that a targeted edge repair has not fixed |
| 08 | Detail separation | Whether hair strands, folds, lace, and ornaments read as distinct elements rather than a smear |

## 8. Limits of automated detection metrics

Laplacian and high-frequency energy analysis, FFT spectra, local variance, SSIM, and LPIPS work for batch screening, but **no single metric can judge dirtiness**: anime illustration inherently contains many fine lines and high-frequency detail, so high high-frequency energy does not mean noise. Judgment must combine image region, drawing style, and the original reference. Human visual review remains the final arbiter of texture contamination, muddiness, and aesthetic imbalance.

## 9. Capability boundary (must be stated honestly to the user)

CFG guidance strength, sampling steps and the denoising process, VAE encoding and decoding, and high-definition restoration and second-pass upscaling all belong to the **generation-parameter and sampling layer** (PAG and APG sit here too); natural-language prompts cannot control them directly. The prompt side can only do four things: cleanliness constraints, material wording, detail-density tiers, and lighting description.

Therefore never promise that "changing the prompt will remove noise that already exists". For parameter-side problems, give operational advice (lower CFG, do not over-upscale, avoid repeated redraws), not a magic keyword.

## 10. Six-stage order for a full generation run

1. Subject and composition: fix the figure, costume, pose, background, and composition first, without piling on detail.
2. Materials and lighting: describe skin, hair, garment, and background materials separately, with explicit light source and shadow relations.
3. Cleanliness control: add constraints targeting the diagnosis from section 0.
4. Result inspection: review at 100 percent original size and with local zoom for noise, texture contamination, and abnormal texture.
5. Local repair: fix only the faulty regions, without regenerating the parts that already pass.
6. High-definition output: upscale, sharpen, and grade only at the end, avoiding artifacts reintroduced in post.
