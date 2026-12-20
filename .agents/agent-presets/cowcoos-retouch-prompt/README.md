# CowCoos Gallery Retouch Prompt Agent

A Harness agent preset for gallery-grade illustration and character-art retouching. It is not a general image describer: it analyzes the image, deconstructs character and costume structure, classifies the request, and only then produces a production-ready English prompt plus a short delivery note.

- Preset id: `cowcoos-retouch`
- Patch entry id: `preset-cowcoos-retouch`
- Bundle name: `agent-cowcoos-retouch-prompt`
- Order: 40

## Structure

```
cowcoos-retouch-prompt/
├── package.json
├── cordis.patch.yml
├── README.md
└── skills/
    ├── cowcoos-retouch-prompt-architecture/SKILL.md  # five-layer skeleton, P1/P2/P3 paradigms, A-H modules, conflict matrix
    ├── cowcoos-retouch-english-patterns/SKILL.md    # sentence and structure library, 30-case index
    ├── cowcoos-retouch-safety-lexicon/SKILL.md      # objective description of sensitive visuals
    ├── cowcoos-retouch-alpha-canvas/SKILL.md        # transparent background and canvas geometry
    ├── cowcoos-retouch-render-cleanliness/SKILL.md  # five defect classes, quality constraints, density tiers
    ├── cowcoos-retouch-material-atlas/SKILL.md      # per-material target and misread guards, amber color lock
    ├── cowcoos-retouch-sheer-fabric/SKILL.md        # tulle, organza, chiffon, illusion tulle rendering
    ├── cowcoos-retouch-linework-states/SKILL.md     # lineart, sketch, traced-copy states and colorization
    ├── cowcoos-retouch-overlay-triage/SKILL.md      # watermark, signature, sticker, UI-strip adjudication
    └── cowcoos-retouch-hand-drawn-authenticity/SKILL.md  # AI-source illustration art reconstruction, levels 1/2/3
```

A pure patch bundle: it inserts a single `@deepseek-ai/agent-preset` declaration and contains no runtime code. The persona body is the agent's core instruction; the reference material is distilled into the ten knowledge skills under `skills/`.

## Components

| Entry | Package | Role |
|---|---|---|
| `persona` | `@deepseek-ai/persona` | Persona body: fast-start delivery contract (low TTFT), eight non-negotiable rules, element attribution & strict preservation matrix, fine hair & micro-edge integrity protocol, the six-step workflow with 1:1 requirement ledger, overlay triage, preserved-text legibility, AI-source hand-drawn reconstruction, specialized rules, the 28-item pre-delivery checklist, anti-patterns, and the per-skill load triggers. `complete: true` makes it the sole system-prompt section. |
| `skill-filesystem` | `@deepseek-ai/skill-filesystem` | Mounts only this bundle's `skills/` directory via `customSkillDirs`; default roots are disabled and watching is off. |
| `tool-skill` | `@deepseek-ai/tool-skill` | Lets the agent load a skill on demand. |
| `tool-fs` | `@deepseek-ai/tool-fs` | File read and write for local images and reference material. |
| `tool-ask-user` | `@deepseek-ai/tool-ask-user` | Used only for critical ambiguity, at most three questions at once. |
| `compaction` | `cordis:group` + `@deepseek-ai/compaction-basic` | Context compaction, isolated in its own service scope. |

## Install

```
plugin_manager { action: "install_bundle", target: "<absolute path to this directory>" }
```

To reload after editing:

```
plugin_manager { action: "set_bundle", target: "agent-cowcoos-retouch-prompt", enabled: false }
plugin_manager { action: "set_bundle", target: "agent-cowcoos-retouch-prompt", enabled: true }
```

## Editing notes

- The persona lives in `cordis.patch.yml` under `config.plugins[0].config.prefix`. Keep it a YAML literal block and keep the indentation consistent.
- `skill-filesystem` resolves `customSkillDirs` as absolute directories; there is one directory per skill, each with a `SKILL.md` whose frontmatter `name` must match the directory name (kebab-case).
- Overriding this preset at the profile layer with `- id: preset-cowcoos-retouch` and a partial `config` **replaces** the whole config rather than merging it, which drops the persona and every tool row. Override only by rewriting the full config.
- After changing skill files, toggle the bundle off and on; a running session reloads its skill catalogue only on a new turn.
- Consistency rules agreed with the owner: one compliance declaration at the prompt opening for swimwear and lingerie, never a repeated chant; a ratio the user names always wins, otherwise the source ratio, with a visible canvas-extension exception for an element clipped by the frame (no fixed percentage) and a visible default crop that trims dead space above the figure in a pure character showcase (headroom about 3 to 6 percent of frame height, top band only - the left, right, and bottom edges are never cropped; a standard ratio may only be reached by vertical transparent padding); an unreadable material is named by garment category; one guard per material.
- Verbatim declarations have exactly one home: persona section 4.3. Skills reference it and never restate a variant, because a second copy is how two competing "mandatory" sentences appeared in the first audit.
- Overlay verdicts are per image. Watermarks, signatures, stickers, UI strips, and borders are judged with the four tests in persona 3.5 and the overlay-triage skill; no class of element is permanently keepable or permanently removable, and one test run is not a precedent. The owner-set classes: Q-style figures are removed by default unless the user names one to keep; sprites and fairies, dolls, plush toys, ghost figures, and cats or companion animals are kept by default unless the user asks to remove them; a plush or charm attached to the costume stays an accessory.
- Alpha work picks a branch first (opaque source, existing alpha, damaged alpha). Re-mating an already-clean cutout destroys its edges, and Alpha 255 is a requirement handed to the model rather than a channel value a prompt can set.
- A line drawing is colorized by default when the user wants a finished illustration, and the palette comes from the user's own description first, then the drawing's own color evidence, then content convention. Keeping the drawing uncolored is an explicit request, not the default.
- Default deliverable: the background removed and a transparent PNG at the source ratio. Keeping a background, outpainting, rotating, or changing the ratio is an explicit request; a missing instruction is never read as one. The single default crop is the pure-showcase headroom trim above the figure, and it never touches the left edge, the right edge, or the bottom. A standard ratio, when wanted, comes from transparent padding above or below, never from a side crop.
- Pasted reaction emoji and platform stickers are removed by default; keeping one needs positive evidence that it is drawn in the artwork's own medium and used by the composition. This is a burden-of-proof rule, not a class-level list.
- Text the user explicitly asks to keep overrides the four tests: it goes on the whitelist and is named in the isolation section. Legibility on transparency is then analysed and reported (contrast against no backdrop, any existing keyline or plate, edge fringe), and where the removed background supplied the contrast a keyline is added by default (a drop shadow or backing plate only as a further aid), marked as a legibility aid rather than a design change; the text is never re-typeset, translated, recoloured, or moved.
- Length is capped, not suggested: full-document prompts stay under 900 words, numbered forms under 550, and the trimming order is fixed (repeated constraint, then secondary material sentence, then a section that only restates a preserved list, then an example). Every skill states its load trigger in persona section VI.
- "Dirty" is diagnosed before it is treated. 0b of render-cleanliness separates four localized purity classes from ordinary grain and adds a five-way discrimination table with one repair template per class. A soft painterly illustration is never converted to cel shading, a localized defect is never met with a global sharpen, and a longer negative list is never the answer to a dirtier image. When the source is small or a crop, the cause is reported as unattributable.

## Source material

| Source | Contribution |
|---|---|
| ChatGPT prompt-polishing session, 30 requirements | Prompt structures, section ordering, fidelity and prohibition wording, task-type classification, per-round control notes |
| DeepSeek translate-and-desensitize session, 33 rounds | Term substitution, shadow-as-fabric-mechanics, banned terms and negative mentions, semantic-cluster splitting, the four-level de-escalation chain, diagnostic boundary |
| ChatGPT transparent-background session, 375 lines | Fixed alpha tail, preservation of semi-transparent and luminous elements, outpainting and ratio iteration |
| Render-cleanliness notes (appended) | Five defect classes, positive and negative quality constraints, material wording swaps, detail-density tiers, lighting and upscaling discipline, six-point checklist |
| Rendering-purity notes (appended) | Four localized purity classes (edge contamination, muddy rendering, localized texture contamination, detail smearing), the five-way discrimination table, one repair template per class, the no-global-sharpen and no-longer-negative-list rules, and the low-resolution attribution caveat |
| Anime illustration prompt-architecture document, 17 samples | Five-layer skeleton L0-L4, P1/P2/P3 paradigm taxonomy and decision tree, A-H module library with exclusivity and dependency graph, C1-C10 conflict matrix, eight-step assembly workflow, QA checklist |
| Eight-prompt consolidated rules manual | P0-P3 priority ladder, whitelist and blacklist discipline, material spec table with misread guards, amber-light color lock, droplet/fur/doll/sofa handling, twelve-point delivery gate |
| Linework and traced-art states | Input-state taxonomy (lineart, sketch, traced copy, ink and flat color), universal line-quality rules, lineart cleanup, sketch-to-lineart, traced-copy refinement, linework QA gate |
| Sheer-fabric playbook (appended) | Four sheer types and their optics, five rendering dimensions, noise and muddiness controls, the copy-ready Sheer Fabric Rendering module, region-based wedding-dress handling, visual translucency versus file alpha |
| Owner instruction on lineart colorization | Active content-aware colorization as the default for line drawings, user description authoritative over inference, palette discipline, and a stated inferred palette in the delivery note |
