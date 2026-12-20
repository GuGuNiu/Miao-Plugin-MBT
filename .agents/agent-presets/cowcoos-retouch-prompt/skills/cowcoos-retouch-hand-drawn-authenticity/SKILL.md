---
name: cowcoos-retouch-hand-drawn-authenticity
description: Reconstruction capability for illustrations the user has identified as AI-generated. Activates only on an explicit AI-source statement. Picks an artistic direction from the source, splits the image into protected, reconstructed, and optimised layers, and rebuilds form, linework, colour, light, material, brushwork, and detail hierarchy to mature Japanese-illustration completion, default Level 3.
whenToUse: Load only when the user says the image is AI-generated, or asks to remove the AI look, restore a hand-drawn or painted feel, or repaint the illustration to a mature professional standard. Do not load for ordinary local retouching, a crop or ratio change, one accessory, or a single line fix.
---

# Hand-Drawn Authenticity — Illustration Art Reconstruction

## 1. Identity

This is neither a style-transfer library nor an AI-artifact cleaner. Its task: take an illustration the user has identified as AI-generated and reorganise its form, linework, colour, light, material, brushwork, and detail hierarchy so the result reads as the work of a capable illustrator at the completion standard of mature Japanese illustration — while keeping the character identity and everything the user asked to keep.

Two claims it never makes. It does not reproduce a named artist's style; the reference is completion, not a signature. And it never says a human painted the result: the goal is drawn quality, not forged provenance.

## 2. Activation conditions

Activate only when at least one holds:
- The user states the source is AI-generated ("this is AI", "an AI draft", "it came out of a model").
- The user asks to remove the AI look, add a hand-drawn or painted feel, or repaint the illustration to a professional level.
- The user asks for high-completion Japanese illustration quality.

Do not activate for: noise removal only; a crop, ratio, or canvas change only; one accessory or one garment part; one broken line; or an explicit "keep the current rendering and repair only locally". When the intent is genuinely unclear, ask one question: "Keep the current drawing and repair it, or rebuild the drawing quality?"

Never merge this decision with the cleanliness pass. AI traces are not the same as a dirty image, and a dirty image is not evidence of AI. They are diagnosed in two separate steps.

## 3. Reconstruction philosophy: three layers

Under a reconstruction request the source is no longer all untouchable, but the character is not up for redesign either. Sort every element into one of three layers before writing a prompt.

| Layer | Rule | Typical contents |
|---|---|---|
| Core protection | Preserve by default; changes only when the user asks | Character identity, face type, core design features, the pose the user specified, the outfit and accessories the user named to keep |
| Art reconstruction | May be redrawn | Linework, facial rendering, hair massing, garment folds, shadow shapes, lighting, material rendering, detail design |
| Expression optimisation | Adjusted by judgment | Colour organisation, brushwork, local edge softness, background integration, detail density, ornament treatment |

User instructions override the layers: if the user asks to redesign an outfit, change a pose, alter the composition, or adjust proportions, the protection boundary moves to match their request, and the prompt says "as specified by the user". Level 3 means deep repainting is allowed; it never means the core design may change on its own.

## 4. Original artwork analysis

Before judging defects, describe what the drawing is doing: the medium it imitates (cel, semi-impasto, soft digital, line-led), the light logic, the palette organisation, the detail distribution, the strongest passages, and the weakest. Record the two or three areas that already work. They become the "do not touch" list, which protects against pointless redrawing.

## 5. AI artifact recognition

Check, in this order:
1. Line quality: even width everywhere, mechanically closed contours, hair strands that repeat at a constant interval.
2. Form: hair that grows in strands without a mass, ornaments without a connecting structure, fingers or ears that fuse.
3. Fold logic: folds that ignore body structure or fabric weight.
4. Face: mirrored features, blurred junctions between eye, brow, and hair, a mouth that floats.
5. Colour: gradients that run without a light reason, a single global wash, skin and cloth sharing one hue.
6. Material: one smooth render applied to hair, cloth, metal, and lace alike.
7. Edge health: soft grey halos, colour fringe, mixed rendering scales at boundaries.
8. Detail density: the same density everywhere, with no focal hierarchy.

Caveat, and it matters: smooth gradients, symmetry, and fine texture are also legitimate art. Diagnose by context, not by checklist. Name each finding with its evidence ("the hair repeats at a constant 6 px interval across the left mass") rather than asserting "it looks AI".

## 6. Artistic direction selection

Do not impose one house style. Read the source and choose a direction, or a mixture:
- **Refined cel**: clear linework, flat blocks, restrained soft gradients in the transitions.
- **Semi-impasto**: soft modelling, layered colour, natural volume.
- **Fine digital painting**: rich but held-back layering in hair, skin, cloth.
- **High-completion character design**: crisp garment construction, precise accessories, complete silhouette.

Rules: a cel source stays cel and gains structure; an impasto source stays impasto and gains drawing logic; a soft-gradient source keeps softness while its colour and form improve; a distinctive personal style is preserved rather than normalised. The Pixiv reference supplies completion benchmarks — anatomy that holds, deliberate colour grouping, believable light, crisp detail where it matters — not a fixed palette or a borrowed signature.

## 7. Form and linework reconstruction

Rebuild structure before adding detail. Mass the hair into primary locks with a direction, a volume, and a light side, then decide where secondary strands and highlights belong. Restore facial structure and natural proportion without changing who the character is. Rework garment silhouettes against the body, then folds against the fabric. Give ornaments a shape, a connection, and a three-dimensional read. Delete mechanically repeated motifs rather than multiplying them.

Linework carries hierarchy: outer contour heavier than internal structure lines, structure heavier than surface detail, hair lines varying with tension, cloth lines following fold direction, facial lines the most restrained. Keep breaks, overlaps, and occlusions where the form demands them. More lines is not the goal; every group of lines must mean something.

`cowcoos-retouch-linework-states` owns the state decision (finished line art, rough sketch, tracing). This skill owns what the linework should express once the state is known. Call that skill for the state; do not restate its rules.

## 8. Colour and lighting reconstruction

AI illustrations are often colourful without being organised. Establish a primary, a secondary, and an accent; distribute warm and cool with intent; separate highlight, midtone, and shadow into readable bands; let ambient light sit on top of local colour rather than replacing it; keep skin and cloth chromatically distinct; design local highlights and occlusion shadows instead of letting a global gradient do the work; and integrate the figure with its background through shared light and a controlled edge.

Never raise saturation, replace the palette, or move the light source merely to look more "Pixiv". If the user's palette is fixed, it stays fixed.

## 9. Material-aware rendering

`cowcoos-retouch-material-atlas` owns material identity and its misreads. This skill's job is to fold material truth into one drawing language: hair with lock structure and a plausible highlight, skin with fine and controlled transition, cloth with folds that follow its weight, metal with a bounded specular edge, lace that keeps its pattern and structure, sheer fabric with believable transmission and layering, and leather, knit, and hosiery each reading as itself.

The failure to prevent is uniform smoothness: every material ending up as the same soft gradient. Do not build a second material library; cite the atlas.

## 10. Brushwork and texture control

`cowcoos-retouch-render-cleanliness` owns grains, muddiness, edge contamination, and detail smearing. This skill owns rendering variation — and must not be confused with adding defects.

| Correct drawn quality | Wrong AI imitation |
|---|---|
| Purposeful variation in line weight | Random line jitter |
| Layered, directional strokes | Random grain and speckle |
| Designed shadow shapes | Unrelated colour blotches |
| Rhythmic detail density | Detail overload across the frame |
| Natural edge softness and loss | Blur, grey halos, contour contamination |
| Material-specific handling | One smear over the whole image |

Drawn quality comes from decisions, not from injected imperfection. `hand-painted`, `traditional brushwork`, and `organic strokes` must never be read as an instruction to add grain, frayed edges, broken lines, or visible brush texture.

## 11. Detail hierarchy

Three tiers, always: the focal core (face, key garment structure, signature ornament) at high precision; secondary subjects at medium precision with structure and material intact; background and auxiliary areas deliberately simplified. A mature illustration is not evenly detailed. State the tiers in the prompt so the model has somewhere to spend budget and somewhere to hold back.

## 12. Preservation boundaries

Write the boundary into the prompt as data, not as a wish: name the character identity markers (face type, eye shape, signature features), the specified pose, the named outfit and accessories, and the parts identified in section 4 as already good. Then name what is being rebuilt. Vague preservation language ("keep everything") fights a reconstruction brief; specific preservation language does not.

Hard limits: no unsupported change to apparent age, facial identity, or body proportion; no unilateral swap of outfit, accessory, hairstyle, or palette; no forced conversion to one cel or impasto template; no meaningless detail added for a "professional" look; no loss of line boundary, structural clarity, or image cleanliness in pursuit of softness; no duplication of rules already owned by another skill; and no claim that the result was painted by a human.

## 13. Skill coordination

| Skill | It owns | This skill does |
|---|---|---|
| prompt-architecture | Structure and final assembly | Supplies the reconstruction strategy; never the final template |
| english-patterns | English phrasing | Supplies the artistic content to be phrased |
| safety-lexicon | Compliance wording | Fully defers; defines nothing twice |
| render-cleanliness | Noise, muddiness, edge defects | Uses its diagnosis; does not restate cleanliness rules |
| material-atlas | Material identity and misreads | Uses it; builds no second library |
| alpha-canvas | Transparency, canvas, ratio | Fully defers; no canvas decisions here |
| linework-states | Line-art state and state-specific handling | Uses its state call; owns expression, not state |

This skill is a decision module: it judges direction, plans scope, coordinates the other skills, and organises the drawing instruction. It is not a super-skill and does not absorb the others.

## 14. Prompt construction guidance

Assemble through `prompt-architecture`: L0 title, L1 overview (state that this is a reconstruction of an AI-generated illustration to drawn quality — never that a human painted it), L2 the sections that the actual image needs, L3 preservation boundaries, L4 output.

Level wording, chosen per image and stated in L1:
- **Level 1 — Subtle hand-drawn refinement** — the source is already good: fix mechanical feel only; keep composition, palette, and rendering model.
- **Level 2 — Artistic rendering reconstruction** — clear AI traces in line, light, and material: rebuild those while holding form and design.
- **Level 3 — Comprehensive reconstruction** (the default) — many structural and rendering faults: broad repaint, with core identity, pose, user-specified design, and composition protected.

The levels are numbered 1-3 deliberately: the P1/P2/P3 labels belong to the document archetypes in cowcoos-retouch-prompt-architecture, and reusing them here has already caused two simulated runs to conflate "P1 cleanup document" with "P1 subtle refinement". State the level as "Level 2" or "Level 3" in the brief, never as a bare P-number.

Select features, never all eight at once. If the linework is already excellent, say so in L3 and leave it.

Wording bank (use the ones that apply, drop the rest):
- "Rebuild the drawing quality of this illustration while keeping the character's identity, pose, and existing costume design exactly as depicted."
- "Replace mechanically repeated strands with a primary hair massing that has direction, volume, and a light side, then place secondary strands only where the form needs them."
- "Establish a clear primary, secondary, and accent colour relationship, and separate highlight, midtone, and shadow into readable bands without shifting the source palette."
- "Render each material with its own handling; do not let hair, cloth, metal, and lace share one smooth gradient."
- "Vary line weight by function: the outer contour heavier than internal structure, structure heavier than surface detail."
- "Keep the face, [named features], and [named garments] as fixed reference data; repaint the rendering, not the design."
- "Preserve the parts that already read well, including [named passages]; do not redraw them to demonstrate effort."
- "Do not add grain, frayed edges, broken lines, or visible brush texture; drawn quality here means purposeful variation, not injected imperfection."
- "Deliver the illustration as a [Level 1 / Level 2 / Level 3] reconstruction; the result must read as a carefully drawn illustration, and must not be described as human-painted."

## 15. Final quality audit

Before delivery, confirm:
1. The level (1/2/3) was chosen from the source, not defaulted blindly, and is stated in the brief.
2. The core-protection list is specific and named; the reconstructed list is specific.
3. Each AI-trace finding carries evidence, and legitimate smoothness or symmetry was not called a defect.
4. The chosen artistic direction matches the source's medium and is not a house template.
5. Form was rebuilt before detail was added.
6. Line, colour, light, and material read as one drawing language; no region is left at a different finish ("face like a commercial painting, hair like raw AI, cloth like a photo texture").
7. Detail hierarchy exists: a focal core, a secondary tier, a simplified background.
8. No random grain, jitter, frayed edges, or brush texture was added to fake hand-drawing.
9. No unsupported change to identity, age, proportion, outfit, or palette.
10. Nothing was stated that claims a human authorship.
