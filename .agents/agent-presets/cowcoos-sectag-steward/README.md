# CowCoos Secondary-Tag Steward Agent

A Harness agent preset for the CowCoos secondary-tag system. It curates the tag pool in `CowCoo/data/SecTags.json` and tags each gallery panel image in `CowCoo/data/AssetData.json` (`attributes.secTags`). It is not an image describer: it traces how a tag is consumed at runtime, decides pool membership under one governing rule, judges each image from its pixels, and only writes back after a script-gated validation passes.

- Preset id: `cowcoos-sectag-steward`
- Patch entry id: `preset-cowcoos-sectag-steward`
- Bundle name: `agent-cowcoos-sectag-steward`
- Order: 41

## The governing rule

`#咕咕牛封禁 <tag>` (`Filter.js` `TagsBanMan`) writes every gid carrying a tag into a permanent ban list, with no tag-level unban; only a per-gid `#咕咕牛解禁` can recover an image. So a wrong tag is an irreversible collateral ban. **Miss rather than misfire**: precision beats coverage, and every tag must be safely executable before it is allowed. The whole preset is built around this fact.

## Structure

```
cowcoos-sectag-steward/
├── package.json
├── cordis.patch.yml
├── README.md
└── skills/
    ├── sectag-consumption-and-ban-safety/SKILL.md  # four consumption points, irreversible ban, secTags/SecTags bridge, pure-data/public
    ├── sectag-round-pipeline/SKILL.md              # the four rounds and their owners, live state, finishing order, stale-round rule
    ├── sectag-semantic-discipline/SKILL.md         # category-as-clue, one standard per concept, zero-hit-is-not-absence, corrected definitions
    ├── sectag-pool-curation/SKILL.md               # three keep questions, category deletions, middle-grade lesson, collateral radii, 84-tag snapshot
    ├── sectag-tagging-rubric/SKILL.md              # hard constraints, mandatory-first person-type with tier table, coverage rule, per-tag rubric
    ├── sectag-batch-pipeline/SKILL.md              # measured params, prep crop/downscale, three batch builders, Chinese-path manifest fix
    ├── sectag-validation-and-writeback/SKILL.md    # three validators, seven checks, --write gate, write-key discipline, report
    └── sectag-subagent-dispatch/SKILL.md           # failure taxonomy, self-contained brief, trust-the-file-not-the-summary, sizing
```

A pure patch bundle: it inserts a single `@deepseek-ai/agent-preset` declaration and contains no runtime code. The persona body is the agent's core instruction; the reference material is distilled into the six knowledge skills under `skills/`.

## Components

| Entry | Package | Role |
|---|---|---|
| `persona` | `@deepseek-ai/persona` | Persona body: operating contract, twelve red lines (miss rather than misfire, pure-data/public pool, verbatim in-pool names, one-tag-per-dimension, pixels-not-lore, coverage-and-precision, mandatory-first person-type, one body tier, no 猫娘 fallback, prepped-JPEG-only, validate-before-write, write `secTags`, stale-round rule, zero-hit-is-not-absence), the consumption map, the fixed seven-step workflow, current-state facts, and the per-skill load triggers. |
| `skill-filesystem` | `@deepseek-ai/skill-filesystem` | Mounts only this bundle's `skills/` directory via `customSkillDirs`; default roots disabled and watching off. |
| `tool-skill` | `@deepseek-ai/tool-skill` | Lets the agent load a skill on demand. |
| `tool-fs` | `@deepseek-ai/tool-fs` | File read and write for JSON data, manifests, and prepped images. |
| `tool-ask-user` | `@deepseek-ai/tool-ask-user` | Used only for critical ambiguity (pool additions, category renames), at most three questions at once. |
| `compaction` | `cordis:group` + `@deepseek-ai/compaction-basic` | Context compaction, isolated in its own service scope. |

## Install

```
plugin_manager { action: "install_bundle", target: "<absolute path to this directory>" }
```

To reload after editing:

```
plugin_manager { action: "set_bundle", target: "agent-cowcoos-sectag-steward", enabled: false }
plugin_manager { action: "set_bundle", target: "agent-cowcoos-sectag-steward", enabled: true }
```

## Editing notes

- The persona lives in `cordis.patch.yml` under `config.plugins[0].config.prefix`. Keep it a YAML literal block and keep the indentation consistent.
- `skill-filesystem` resolves `customSkillDirs` as absolute directories; one directory per skill, each with a `SKILL.md` whose frontmatter `name` matches the directory name (kebab-case).
- Overriding this preset at the profile layer with `- id: preset-cowcoos-sectag-steward` and a partial `config` **replaces** the whole config rather than merging it. Override only by rewriting the full config.
- After changing skill files, toggle the bundle off and on; a running session reloads its skill catalogue only on a new turn.
- Single source of truth for facts: the persona states current counts as a snapshot and explicitly says to re-verify from disk. Update the snapshot in the persona and in `sectag-pool-curation` when the pool changes.
- The tooling referenced by the skills (`prep.mjs`, `mkb4.py`, `collect.mjs`, `rubric.md`) lives in the project's `temp/sectags/`. The skills describe the contract; the executable copies there are authoritative. If the pipeline is ever promoted out of `temp/`, update the paths in `sectag-batch-pipeline` and `sectag-validation-and-writeback`.
- Person-type is a first-class rule, not a footnote: `人物类型` is mandatory on every image, is the first dimension decided, and records the state the figure is drawn in (for example, a canonically adult man drawn boyishly is tagged `正太`). Keep this rule in the persona, the rubric, and the dispatch brief together; do not let it drift out of any of the three.
- The person-type dimension has exactly one body tier per image (幼女 / 萝莉 / 少女 / 御姐 / 大小姐 / 正太 / 少年 / 帅哥) plus at most one feature tier. The middle tiers 少女 and 少年 are the landing zone for ordinary adults and must not be deleted: removing them collapsed coverage to 123 of 819 and pushed annotators into using 猫娘 as a fallback, which mislabelled ordinary humans.
- Never write a stale round over a newer one. `types_out/` predates the tightened 猫娘 definition and still carries 79 猫娘 labels; it is a fallback route, not the finish line. The review round (`review/` 103 batches, `collect_review.mjs`) is the route that supersedes both earlier rounds.

## Source material

| Source | Contribution |
|---|---|
| `二级标签打标方法论.md` (2026-12-20 task notes, 819 images) | The four consumption points and the irreversible-ban reasoning; the three keep questions and the category deletions; the per-tag rubric; the measured batch parameters; the six prep/batching pitfalls (original-image timeout, subagent over-cropping, router congestion, Chinese-path truncation, out-of-pool tags, coverage shortfall); the collect.mjs validation gate; the seven lessons |
| `二级标签体系优化与打标总结.md` (2026-12-20 requirements, conclusions, handover) | The original request and the owner's two corrections; the pool history 137/7 -> 82/8 -> 84/8; the R1 write-back safety check; the measured collateral radii; the coverage-collapse post-mortem for the deleted middle grades; the owner-corrected definitions of 沃尔玛购物袋, 玛丽珍鞋, 猫耳 vs 猫娘; the four-round structure and the live state of each; the finishing order and the do-not list |
| Owner instruction (2026-12-20) | Person-type (人物类型) is mandatory, judged first, and records the depicted state rather than the canonical identity; full de-branding of the client name from package IDs, manifest key, and bundle name; concurrency ceiling of 3; "zero hit does not mean delete" |
| `CowCoo/data/SecTags.json` | The current 8-category / 84-tag pool snapshot |
| `CowCoo/data/AssetData.json` | The `attributes.secTags` tagging target and the `<storagebox>/<path>` `rel` key |
| `temp/sectags/{prep.mjs,mkb4.py,mktypes.py,mkrereview.py,collect.mjs,collect_types.mjs,apply_types.mjs,collect_review.mjs,audit_cats.py,rubric.md,types_prompt.md,review_prompt.md}` | The concrete prep/batch/validate tooling, the dispatch briefs, and the per-tag rubric wording |
| `CowCoo/modules/feature/Filter.js`, `CowCoo/modules/infra/Tianshu.js`, `CowCoo/modules/feature/Showcase.js`, `咕咕牛图库管理器.js` | The runtime consumption points and the `secTags` to `SecTags` load-time bridge |
