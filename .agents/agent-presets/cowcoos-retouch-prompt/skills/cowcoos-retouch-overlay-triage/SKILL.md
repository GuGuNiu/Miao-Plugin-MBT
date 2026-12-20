---
name: cowcoos-retouch-overlay-triage
description: Per-image procedure for deciding whether an element is artwork, decoration, or a pasted overlay such as a watermark, signature, UI strip, or reaction sticker. Gives four evidence tests, three outcomes, one owner-mandated default-remove class and three default-keep classes, prompt wording for each, a fourteen-case decision test set, and the preserved-text keyline rule.
whenToUse: Load when the image contains text, a logo, a signature, a sticker, a border, a UI bar, or any element whose removal is not obviously required by the user's request.
---

# Overlay Triage

Watermarks, signatures, platform stickers, UI strips, and reaction emoji appear constantly in gallery art. Removing them can destroy a legitimate design element; keeping them can leave a mark on a deliverable. Neither a permanent keep list nor a permanent remove list is correct, because the same class of element can be art in one image and contamination in the next.

The decision is made per image, from evidence, and is written down with the test that decided it.

## 1. Four tests

Answer all four for each candidate element. Each answer is a short line in the analysis brief, not a paragraph.

| Test | Question | Signals |
|---|---|---|
| T1 Layer | Does it sit on top of the artwork, or inside it? | Overlay: uniform shape, flat fill, hard vector edge, no perspective, no cast shadow the scene explains, abrupt value jump against the surroundings. Artwork: follows the light direction, shares the rendering medium, participates in occlusion. |
| T2 Rendering | Is it drawn in the same medium? | Overlay: flat color, no brush texture, no line integration, crisp geometric boundary. Artwork: shares the brush, the line quality, the shading model. |
| T3 Provenance | What is it? | Signature or handle, publisher mark, platform watermark, UI strip or status bar, frame or border, reaction sticker, in-world prop, character doodle. |
| T4 Occlusion | Does it cover artwork? | No coverage: removal needs nothing but cleanup. Coverage: removal requires rebuilding the covered area from surrounding evidence. |

## 2. Three outcomes

**Artwork or composition.** Belongs to the character, the costume, the scene, or the composition's own decoration. Whitelist it, preserve it exactly, and name it in the fidelity list so the model does not mistake it for background.

**Non-art overlay.** A mark, sticker, strip, or bar that is not part of the artwork. Blacklist it by default, name it explicitly in the removal section instead of hiding it behind "remove all unwanted elements", clear its fragments, edge residue, and any shadow it cast, and where it covered artwork rebuild only the covered area from the surrounding evidence with nothing invented.

Pasted reaction emoji and platform stickers are the commonest instance and carry the burden of proof the other way round: the default is removal, and keeping one requires positive evidence from T2 and T3 that it is drawn in the artwork's own medium and used by the composition. "I cannot tell" is not evidence for keeping; it is the undecidable bucket below, and even then the follow-up offer is removal.

**Undecidable.** Keep it, and say in the delivery note that it is a judgment call with the reason, offering removal as a separate follow-up edit. Ask the user only when the decision changes what they asked for.

## 2b. Owner-mandated classes

This is an owner instruction, not a verdict derived from the four tests. It was revised twice on 2026-11-03: dolls, plush toys, ghost figures, and cats or companion animals belong to the artwork's composition and are kept by default; and in the second revision sprites and fairies moved to the same side, leaving only a Q-style figure as a default removal.

| Class | Examples | Default |
|---|---|---|
| Q-style / chibi figure | A second character in super-deformed proportions standing beside the main figure | Remove, unless the user names it to keep |
| Sprite or fairy | A small floating companion, a wisp, a miniature fairy figure | **Keep**, unless the user asks to remove it |
| Doll, plush, or ghost figure | A small doll, a plush toy, a ghost or spirit figure drawn beside the character | **Keep**, unless the user asks to remove it |
| Cat fur, pet cat, companion animal | The cat or other pet drawn beside the character | **Keep**, unless the user asks to remove it |

The override runs both ways. To keep a default-remove element the user must name it ("keep the little chibi on the left"); then whitelist it and preserve it exactly. To remove a default-keep element the user must say so ("drop the cat", "remove the little ghost", "take out the fairy"); then remove it cleanly, clear its residue and the shadow it casts, and rebuild only what it covered from surrounding evidence, inventing nothing. The rule does not reach an animal ear, a tail, or a bonded familiar that is part of the main character's own design, nor a plush or charm attached to the costume, which stays a costume accessory.

## 3. Prompt wording

Removal, no coverage:

> Completely remove the [two yellow reaction stickers] on the right edge and the [black vertical strip] along the left edge. These are not part of the artwork. Clear all residue, edge fragments, and any shadow they cast, and leave the artwork's own edge intact.

Removal, with coverage:

> Completely remove the [reaction sticker] that overlaps the character's hair. These are not part of the artwork. Rebuild only the covered strands using the surrounding hair flow, color, and highlight structure as reference, and invent no new hair, ornaments, or background content.

Retention:

> The [sticker / doodle / border] is an intentional part of the composition. Preserve it exactly: its shape, colors, position, and scale. Do not mistake it for a watermark, do not remove it, and do not redraw it.

## 4. Decision test set

Run these as regression cases. Each case lists the expected outcome and the deciding test; a new image is judged the same way, not by copying a verdict from this table.

| # | Case | Expected | Deciding evidence |
|---|---|---|---|
| 1 | Two reaction emoji pasted on empty background beside the subject | Remove | T1 flat pasted layer, T2 wrong medium, T3 platform sticker, T4 no coverage |
| 2 | The same emoji overlapping the character's hair | Remove, then rebuild the covered strands | Same four tests; T4 now requires a bounded rebuild |
| 3 | Emoji drawn in the artwork's own style as the character's reaction, inside the composition | Keep | T2 same medium, T3 in-world, T1 integrated |
| 4 | Artist handle or signature in a corner | Remove by default; keep on request | T3 provenance is a mark; ask only if the user wants credit preserved |
| 5 | Tiled platform watermark across the whole image | Remove | T3 platform mark, T1 repeated flat layer |
| 6 | Black UI strip or status bar along one edge | Remove, no rebuild | T3 UI element, T4 no coverage |
| 7 | Decorative border or frame drawn in the artwork's medium | Keep | T2 same medium, T3 design element |
| 8 | Unreadable small object on the costume (charm, plush attached to the garment, or accessory) | Keep, named by category | Not an overlay question at all; this is the unreadable-material rule |
| 9 | A chibi / Q-style figure standing beside the main character | Remove unless the user names it | Owner rule 2b; it is a second subject, not the costume |
| 10 | A small fairy or wisp floating near the character | Keep unless the user asks to remove it | Owner rule 2b, revised: a fairy is a companion, not a second subject |
| 11 | A cat or other pet beside the character | Keep unless the user asks to remove it | Owner rule 2b; pets belong to the composition |
| 12 | A doll, plush, or ghost figure beside the character | Keep unless the user asks to remove it | Owner rule 2b |
| 13 | User says "drop the cat" or "remove the little ghost" | Remove, clear residue, rebuild only what it covered | An explicit user instruction beats the default-keep |
| 14 | User says "keep the little chibi on the left" | Keep, whitelisted and named | An explicit user instruction beats the default-remove |

Case 8 and case 12 differ only in attachment: a plush pinned to the costume is an accessory, a plush sitting beside the character is a composition element under 2b.

Cases 1 and 2 are deliberately the same element class with different outcomes. That is the point: the verdict comes from the four tests, never from the element's name.

## 5. Rules

- No standing lists, with one exception the owner set explicitly and revised twice on 2026-11-03: the one default-remove class (Q-style figure) and the three default-keep classes (sprite or fairy; doll, plush or ghost figure; cat or companion animal) in 2b. Apart from those, neither the persona nor any skill may declare a whole class (emoji, stickers, borders, bars) permanently keepable or permanently removable. Only the four tests and the recorded evidence decide.
- One test run is not a precedent. A verdict from one image does not carry to the next; a repeated pattern across many images may justify a new *test*, not a new fixed verdict.
- Every verdict is visible. The brief states the decision and the deciding test; the delivery note states it again when the element is undecidable or when removal could be contentious.
- Removing an overlay never licenses repainting intact artwork, and keeping one never licenses adding decoration elsewhere.
- When the user explicitly names the element ("remove the sticker", "keep my signature"), the user wins and the four tests are only used to fill in the wording.

## 6. Preserved text on transparency

An explicit request to keep text wins over the four tests. Honour it, then treat legibility as a rendering question, because a transparent canvas provides no backdrop and lettering loses the contrast it was designed against.

1. **Contrast against transparency.** Light or white lettering disappears on a white viewer; dark lettering disappears on a dark one. Report which way it fails, if it fails.
2. **Original treatment.** Does the lettering already carry a keyline, drop shadow, glow, or a designed plate behind it? Keep exactly what exists and invent nothing.
3. **Edge quality.** Old background often leaves a white or dark fringe on glyph edges. Clean the fringe, keep the glyph edge, never re-antialias into a blur.
4. **Legibility treatment.** When the lettering depended on the removed background for contrast, add an appropriate keyline or outline by default so it stays legible on a transparent canvas; keep an existing keyline or plate if the source already carries one. A drop shadow or a small backing plate is a further aid only when a keyline is not enough, and a backed copy can be delivered alongside the transparent one. Label it a legibility aid, not a design change — and never let it change the typeface, spacing, colour, or layout.
5. **Never re-typeset.** No re-typing, re-translating, re-kerning, re-colouring, or moving the text unless the user asks. Glyph shapes, weight, and position are design data.

Prompt wording, keep as is:

> Preserve the [title text / artist credit] exactly as depicted: its typography, glyph shapes, weight, colour, and position. Do not erase, re-typeset, translate, recolor, or move it. Completely remove the background behind and around it, but keep the text fully opaque with clean anti-aliased edges and no white fringe or halo.

Prompt wording, keep with the default keyline when the background carried the contrast:

> Preserve the [title text] exactly as depicted. Keep its original typography, glyph shapes, weight, and position. Because the removed background supplied its contrast, add a subtle [keyline / outline] of an appropriate colour and width so the lettering stays legible on a transparent canvas; this is a legibility aid only and must not change the typeface, spacing, colour, or layout of the text.

## 7. QA gate

- Was every non-art candidate element listed with T1 to T4 answered?
- Is each element in exactly one bucket: preserve, remove, undecidable?
- Is every removal named explicitly rather than hidden inside "all unwanted elements"?
- Does every removal that covered artwork include a bounded rebuild instruction with "invent nothing"?
- Does every preserved decoration say it is not background?
- Is any class-level verdict written into the persona or a skill, other than the owner-mandated classes in 2b (one default-remove, three default-keep)? If yes, delete it and keep the test instead.
- Was a Q-style figure kept, or a sprite, fairy, doll, plush, ghost, or pet removed, without an explicit user request? And whenever a removed element covered the character, was the area rebuilt?
- If the user asked to keep text, was it whitelisted and named in the isolation section; was the legibility finding (contrast against transparency, existing keyline or plate, edge fringe) reported; and where the background supplied the contrast, was a keyline added by default?
