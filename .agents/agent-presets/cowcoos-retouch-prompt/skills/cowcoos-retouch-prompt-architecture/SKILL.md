---
name: cowcoos-retouch-prompt-architecture
description: Assembly handbook for anime-illustration editing prompts. Gives the five-layer skeleton L0-L4, the P1/P2/P3 paradigm taxonomy with a decision tree, the A-H module library with exclusivity and dependency graph, the ten-pair conflict matrix and its resolutions, the eight-step assembly workflow, and a QA checklist.
whenToUse: Load when deciding which document archetype a request belongs to, which sections to include, whether two instructions conflict, or when assembling a long multi-section prompt.
---

# Prompt Architecture and Assembly

Reverse-engineered from seventeen delivered prompts. Treat this as the operating manual for how a prompt is built, not as a report about prompts.

Three rules:
1. Classify the paradigm before choosing modules. Structure differs sharply between cleanup, reconstruction, and recomposition.
2. Lock the protected objects explicitly. Every high-quality prompt states the non-changeable elements as `fixed reference data`; this is the core mechanism that stops the model from freelancing.
3. Mutually exclusive modules cannot coexist. Real conflicts have appeared in the samples, so detect and resolve them at assembly time.

## 1. Five-layer skeleton (order is fixed)

| Layer | Name | Content | Required |
|---|---|---|---|
| L0 | Title | `Editing Objective: [task summary]`, bold, one line listing the main tasks | Yes |
| L1 | Overview | 1-2 paragraphs: task nature, what to preserve, what to improve, the constraint statement | Yes |
| L2 | Sections | 4-9 numbered sections, each one functional module | Yes |
| L3 | Constraints | `Strict Preservation Requirements` / `Strict Restrictions` | Strongly recommended |
| L4 | Output | `Output Requirements` / `Final Output Requirements` | Yes |

Not every prompt uses all five layers, but the order never changes.

Two registers:
- **Declarative** for P1 cleanup: `Preserve X. Do not Y.`, heavy use of `fixed reference data` and `must not be reinterpreted`.
- **Imperative** for P2 reconstruction: `Reconstruct X using Y as reference. Slightly reduce Z to achieve W.` Emphasis on what to do rather than what not to do.

## 2. Three paradigms

**P1 Cleanup and Refinement.** Keep all original content; only remove background, refine linework, raise material quality, calibrate tone. No change to composition, proportion, pose, or canvas. Required: A1, C1 when an outline exists, C2, F1, G1, G2, H1. Forbidden: B3, B5, B6, E4, E5. B4 is the exception and is in fact the default: the top band above a bare character on transparency is trimmed without waiting for a request, and the optional vertical transparent padding used to reach a standard ratio also runs inside P1. Neither of those promotes a task to P2, because neither changes the composition.

**P2 Reconstruction and Transformation.** Real geometric or anatomical change on top of cleanup: rebuild a missing part, adjust proportion, extend the canvas, rotate the character, rebuild lighting. Subclass P2-a is canvas transformation. Required: A1, C2, F1, at least one dedicated module from E4 / E5 / B3 / B6 / F4, and H2. G1 is optional here: when the body is rebuilt, do not use wording that forbids proportion changes; instead require "rebuild only the missing area and do not redraw intact regions".

**P3 Selection and Recomposition.** Multiple subjects or a complex scene; keep one subject, remove the others, recompose to center. Required: A1, A3, B2, B5, F1, H2. Must state which subject is kept and which removed, and must clear all remnants, shadows, outlines, and overlapping fragments of the deleted content.

Decision tree, asked in order:
- Q1 Is a missing body part to be rebuilt? Yes -> P2.
- Q2 Is the canvas to change at the user's request (extend, crop to a new ratio, rotate)? Yes -> P2, canvas subclass. The housekeeping defaults in section 2 do not count as a canvas request.
- Q3 Are there multiple subjects with some to be removed? Yes -> P3.
- Q4 Is the body proportion to be adjusted (slimming, shortening neck and shoulders)? Yes -> P2, and handle the G1 conflict.
- Q5 None of the above -> P1.

Hybrids are normal: P3 plus P2-a is common (remove a figure and change to 9:16), and P2 may stack P1 material and tonal modules. Allow a primary paradigm with auxiliary modules.

## 3. Module library (A-H)

| ID | Function | Trigger | Mutually exclusive with | Depends on |
|---|---|---|---|---|
| A1 | Background removal | Almost every task | — | H1 or H2 |
| A2 | Retain specific foreground decoration | Books, flowers, gears, crystals, smoke, weapons, pillows, dolls, plush toys, ghost figures, sprites and fairies, cats and companion animals; a chibi figure only when the user names it | Generic "remove all background" wording | A1 |
| A3 | Remove a specific figure | P3 | "Preserve all intended elements" | A1, B2 |
| A4 | Remove environmental structure | Balustrades, platforms, chandeliers overlapping the subject | — | A1, D semi-transparent modules |
| A5 | Transparent alpha requirement | Any transparent-background output | "Keep character fully opaque" alone (needs the translucent exception) | H group |
| B2 | Center the composition | P3, or an explicit centering request | "Keep original framing and subject placement" | A3 |
| B3 | Canvas extension | P2-a | H1, B4 | F4 |
| B4 | Crop blank margins | A tighter framing request | B3, H1 | — |
| B5 | Aspect-ratio change | P2-a, P3 | H1 | B2 or B3 |
| B6 | Character rotation | Explicit rotation request | Generic "preserve pose/composition" | B3 or B5 |
| C1 | Outer outline removal | Uniform edge stroke present | — | A1 |
| C2 | Linework and brushwork refinement | Almost every task | — | — |
| D1 | Metallic and high-sheen material | Metallic bodysuit, gold accessories, revolver | — | G2 |
| D2 | Lace, tulle, semi-transparent fabric | Tulle skirt, veil, lace bodice | — | G2 |
| D3 | Dark and black fabric | Maid costume, pencil skirt, dark coat | — | F1 |
| D4 | Wool and cotton uniform | Blazer, shirt, necktie, pleated skirt | — | G2 |
| D5 | Leather, denim, coarse fabric | Western theme, boots, holster | — | A2 |
| D6 | Accessories | Fan, jewelry, leg bands, shoes, gears, crystals, pillow, headpiece | — | A2 |
| D7 | Hair | Almost every task | — | F3 |
| E1 | Full facial refinement | P1 default | — | — |
| E2 | Makeup naturalization | "Makeup too heavy or unnatural" | — | E1 or E3 |
| E3 | Lower jaw refinement | Jaw-only request, or an E1 sub-item | — | — |
| E4 | Rebuild a missing body area | Head-only or upper-body-only source | "Proportions must not be altered" (must be reworded) | E1 |
| E5 | Proportion adjustment (slim, shorten neck-shoulder) | Explicit proportion request | G1 "proportions must not be altered" | G2 |
| E6 | Preserve hand-occluded composition | Hands occlude the upper body and must stay | Instructions to remove or redraw the hands | G2 |
| F1 | Tonal and saturation calibration | Almost every task | — | — |
| F2 | Color-family enhancement | Strengthen aqua-blue, brown hair, dark dress | "Preserve original palette" (must be softened) | F1 |
| F3 | Hair halo and stray-light correction | Halo, overexposure, background-colored fringe on hair | — | D7 |
| F4 | Lighting and refraction reconstruction | P2 lighting rebuild | — | B3 when the canvas is extended |
| F5 | Image-quality enhancement | Almost every task | — | — |
| G1 | Non-sexualization statement | P1 default; use with care in P2 | E5, E4 (rewrite instead) | — |
| G2 | Protected-object locking (`fixed reference data`) | All P1 and P3; P2 for boundaries outside the rebuilt area | The locked object must not overlap an E4 or E5 region | — |
| G3 | Strict-restriction fallback section | All tasks | — | — |
| H1 | Original-aspect-ratio output | P1, P3 with no ratio change | B3, B4, B5 | — |
| H2 | Specified-aspect-ratio output | P2-a, P3 | H1 | — |
| H3 | Completeness statement | All tasks | — | A1, G2 |

## 4. Template library for the modules not covered by the sentence library

Sentence-level templates for the A, C, F, G, and H groups live in the skill `cowcoos-retouch-english-patterns` (its section-title library and its fidelity, prohibition, shading, canvas, and output sentence banks); the canvas templates for B3, B4, B5, and B6 live in `cowcoos-retouch-alpha-canvas`. The modules below are specific to this handbook.

**[A2] Retain specific foreground decoration**
> Carefully retain the [books, gears, and floral elements] positioned behind the character. These are essential parts of the original composition and must not be mistaken for background content. Preserve their complete silhouettes, intricate details, original positions, colors, and visual relationships with the character.

For smoke or other translucent props, append: `Preserve the smoke's original shape, direction, curling flow, tonal variations, density, and edge details. Maintain its natural spatial relationship with the revolver.`

A2 covers dolls, plush toys, ghost figures, sprites and fairies, cats, and companion animals: by owner rule they are kept by default unless the user asks to remove them. A2 does not cover a chibi figure; those are removed by default unless the user names one to keep (see `cowcoos-retouch-overlay-triage` section 2b), using A3-style removal wording with a bounded rebuild where they covered the main character.

**[A3] Remove a specific figure**
> Completely remove the background and the entire character on the [right/left] side. Preserve only the original character on the [left/center]. Carefully separate the retained character from both the background and the unwanted character. Remove all remnants, overlapping fragments, shadows, outlines, and artifacts associated with the deleted content.

If occluded, append: `Reconstruct any small areas of the central character that are partially obscured by the removed people, using the surrounding visual information and the original illustration style as references.`

**[A4] Remove environmental structure overlapping a translucent element**
> Completely remove the [stone balustrade and all platform and architectural scenery], including [stone railing, balusters, handrail, platform edges]. The stone balustrade overlaps the character's sheer veil in places. Separate the veil from the balustrade cleanly: do not erase, clip, or damage any part of the veil. Remove the balustrade from behind the translucent veil without leaving residual stone color, gray cast, or hard edges inside the sheer fabric. Reconstruct the veil's own fabric appearance, with soft tonal continuity, natural fabric weave, and gentle light diffusion, instead of showing traces of the removed structure.

**[B2] Center the composition**
> Reposition the retained character at the center of a [9:16 vertical] canvas, with balanced margins and a natural composition. Adjust the canvas dimensions and subject placement as necessary, without stretching, distorting, or unnecessarily cropping the character. Preserve the original pose and body proportions.

**[D4] Wool and cotton uniform**
> **Blazer**: Refine the wool-blend fabric weave, lapel and collar structure, button and pocket detailing, seam edges, and controlled highlights. Preserve the original lapel shape, button placement, and silhouette. **Shirt and necktie**: Refine the crisp cotton texture, collar fold behavior, and the necktie's fabric sheen and knot structure. Preserve the original collar shape and tie-knot position. **Pleated skirt**: Refine pleat definition, hem edge, waistband structure, and fold-generated shadow. Preserve the original pleat count, skirt length, and waistband position.

**[D5] Leather, denim, coarse fabric**
> Emphasize the distinct material qualities of leather, denim, coarse fabric, metal equipment, and naturally worn surfaces. Refine the textures and tonal depth of the [cowboy hat, clothing, belt, holster, boots]. Subtly enhance existing leather wear, fabric folds, stitching, metallic edges, and signs of use. Enhance only details supported by the original image; do not invent decorations, damage, or additional equipment.

**[E2] Makeup naturalization**
> Reduce makeup that appears excessively heavy, vivid, harsh, or plastic-like. Pay particular attention to the balance between eye makeup, eyeshadow, blush, lip color, and facial highlights. Create a more refined, natural, and dimensional appearance while preserving the original makeup concept, aesthetic direction, and character identity. Do not arbitrarily alter the character's perceived age, gender presentation, expression, or established facial style.

**[E4] Rebuild a missing body area**
> Reconstruct the missing body area beneath the character's head using the existing facial features, head orientation, neck connection, shoulder contours, visible clothing cues, and overall illustration style as references. Ensure a natural and continuous transition between the head, neck, shoulders, and torso, with anatomically plausible structure and balanced proportions. Avoid disconnected anatomy, floating parts, misalignment, deformities, or implausible body shapes. Match the original character's visual style, color palette, lighting direction, and brushwork. Reconstruct only the missing areas; do not unnecessarily redraw existing body parts, clothing, or other intact details.

**[E5] Shorten neck and shoulders**
> Slightly shorten the vertical distance extending from the neck through the area below the shoulders. Improve the proportional relationship between the head, neck, shoulders, and upper torso to create a more compact, balanced, and natural silhouette. Achieve this through careful local adjustment or reconstruction. Do not simply squash the entire character, stretch the head, distort the facial features, compress the shoulder width, or damage the clothing structure.

**[E5] Slimming**
> Subtly refine the character's overall silhouette to enhance natural body curves and proportions. Smooth the transitions along the waist, abdomen, and leg contours to reduce unnecessary visual bulk and achieve a more graceful, slender, and proportionate silhouette. Preserve the original anatomical structure, pose, and height. The refinement should be a subtle contour adjustment to remove excess visual weight, not a drastic anatomical change.

**[E6] Preserve hand-occluded composition**
> Preserve the character's existing hand placement and the foreground occlusion it creates over the upper costume region, exactly as depicted. **Hand position**: keep both hands in their original position, shape, finger arrangement, and scale; do not move, resize, remove, or redesign the hands. **Foreground shadow**: preserve the shadow structure cast by the hands onto the costume beneath; this shadow must read as foreground occlusion and fabric shading, not as surface contour.

**[F2] Color-family enhancement**
> Moderately strengthen the [aqua-blue, clear water-blue, and blue-green] tonal range to create a more vivid, clean, natural aquatic atmosphere. Refine transitions between pale aqua, midtone blue, and deeper blue. Preserve the relationships between the other original colors. Do not apply a uniform tint to the entire image. Avoid excessive saturation, fluorescent tones, or unnatural cyan-green shifts.

**[F3] Hair halo and stray-light correction**
> Remove the unwanted halo, excessive glow, and stray light effects around the character's hair. Eliminate artificial luminous outlines, overexposed edges, excessive bloom, and background-colored light fringes while preserving the original hair silhouette and individual strands. Maintain natural shading and appropriate highlights within the hair. Do not remove genuine hair strands or flatten the hair's dimensional texture.

To reduce hair highlights, append: `Precisely reduce excessively strong sunlight refraction, glaring highlights, and localized bleaching on the character's hair. Moderately lower overly bright reflective areas so the original hair color, strand texture, and tonal variation remain clearly visible.`

**[F4] Lighting and refraction reconstruction**
> Reassess the direction, refraction, reflection, and tonal distribution of sunlight throughout the image so the lighting appears natural, coherent, and consistent with the scene's spatial structure. Correct overly intense or dense sunspots, streaks of light, localized glare, and unnatural bright patches. Based on the original light-source direction, reconstruct plausible illumination on the character and environment, including shadow transitions and reflected highlights. Preserve the natural sunny atmosphere and reasonable lighting variation. Do not eliminate sunlight entirely or invent additional light sources, beams, or exaggerated lens flares. Ensure the corrected lighting remains consistent across the character, the original background, and the newly expanded canvas areas.

**[G3] Strict restriction fallback**
> **Strict Preservation Requirements:** Preserve the character's recognizable identity, core design, original artistic style, and all details not explicitly designated for modification. Do not add new characters, decorations, text, background elements, or unsupported clothing details. Do not unnecessarily repaint intact areas or arbitrarily alter the character's pose, expression, or overall composition. The entire character must remain complete and fully opaque; only the background should be transparent. Never mistakenly erase valid hair, skin, clothing, or other character details.

**[H2] Specified-aspect-ratio output**
> Deliver a high-quality [9:16 vertical / 10:16 vertical / 16:10 landscape] PNG with a genuinely transparent background and a clean alpha channel. The retained character must remain complete and centered. Ensure the [removed elements] are fully removed, with no residual fragments, edge halos, white fringes, or unintended transparent areas within the character.

## 5. Conflict matrix and resolutions

Naming: the rows below carry the C-prefix for historical continuity, but C1 and C2 are also module ids in section 3. When citing a pair in prose, write "conflict 1" or "the E5/G1 pair", never a bare C-number, so the two tables are not confused.

| # | Conflict | Nature | Resolution |
|---|---|---|---|
| C1 | E5 proportion adjustment vs G1 "proportions must not be altered" | Direct | Rewrite G1: `Except for the specified silhouette or neck-shoulder refinement, body proportions are fixed reference data.` Never let both stand as written. |
| C2 | B3/B4/B5 canvas change vs H1 original ratio | Direct | Pick one. A ratio the user names overrides the source ratio; P2-a and P3 use H2, P1 uses H1. |
| C3 | B3 extension vs B4 crop | Opposite directions | Pick one. "tighter" means B4; "extend" means B3. |
| C4 | B6 rotation vs "preserve original pose/composition" | Partial | Delete the generic preserve-composition phrase; keep "except for the rotation". |
| C5 | A3 remove figure vs "preserve all intended elements" | Partial | A3 states keep X, remove Y; delete the generic preserve-all phrase. |
| C6 | A2 retain decoration vs A1 "remove all background elements" | Partial | A2 declares these are foreground, not background; A1 becomes "remove all unwanted background elements". |
| C7 | E4 rebuild missing vs "do not redraw intact areas" | Partial | Limit to "reconstruct only the missing areas; do not unnecessarily redraw existing body parts". |
| C8 | E6 preserve hands vs "remove or redraw hands" | Direct | E6 wins; delete the remove/redraw instructions. |
| C9 | F2 color enhancement vs "preserve original palette" | Partial | Reword F2 as enhance X without changing the relationships of the other colors. |
| C10 | D2 semi-transparent vs A5 "keep character fully opaque" | Partial | A5 adds "preserve partial transparency only for genuinely translucent elements". |

After assembly, scan this table line by line; if a conflict is unresolved, return to the conflict step.

## 6. Eight-step assembly workflow

1. Image analysis: background type (complex, pure white, solid, multi-subject scene); subject count; completeness (full body, missing lower body, occluded); foreground decoration; material; special elements (hand occlusion, balustrade overlap, hair halo, hair color to lock); whether a uniform outer outline exists.
2. Requirement parsing: proportion change, canvas change, reconstruction, removal of figures or structures, retention of specific decoration, makeup or jaw refinement, color enhancement or lighting rebuild.
3. Paradigm decision, per the section 2 tree.
4. Module selection: required modules by paradigm, triggered modules from steps 1 and 2, excluded modules from the exclusivity column.
5. Conflict detection, per the section 5 matrix.
6. Ordering: L0 title, L1 overview, L2 sections in A, B, C, D, E, F order, L3 constraints, L4 output. Inside L2: background removal, then retain decoration or remove figures, then outline removal, then linework, then material rendering, then face and body, then tone, then image quality.
7. Protected-object locking: extract this image's specific boundaries and write them into L1 and L3.
8. Assembly and QA self-check, per section 7.

## 7. QA checklist before delivery

- Does the L0 title cover every main task (background, material, proportion or canvas, tone)?
- Does L1 declare the task nature (non-sexualized, pure cleanup, reconstruction, recomposition)?
- Are this image's specific `fixed reference data` locked (neckline, lace, hands, hair color, smoke, decorations)?
- Does every module state both what to do and what not to do?
- Are mutually exclusive modules resolved per section 5?
- Does a P2 task say "reconstruct or adjust only the designated area, do not redraw intact areas"?
- Does a P3 task state which subject is kept and which removed, and clear the deleted content's remnants, shadows, and outlines?
- Does A2 state explicitly that the retained decoration is not background?
- Do A5 and the H group require genuine alpha and forbid white-background or checkerboard simulation?
- Do H1 or H2 agree with the B-group canvas modules?
- Does the D group avoid plastic, rubber, or metal misreads (except in genuinely metallic tasks)?
- Does F1 preserve the original palette and separate the materials?
- Does L3 include the fallback: no new elements, no repainting of intact areas, no deleting valid detail?
- Does L4 restate the complete character plus all accessories, with no residue, halo, or new outline?
