---
name: sectag-consumption-and-ban-safety
description: How the secondary-tag pool is consumed at runtime (ban, search, display, tagging entry), the exact code paths and field-name contract, and why a wrong tag is an irreversible collateral ban. Load first before any pool edit or tagging round, because it dictates the miss-rather-than-misfire rule and the attributes.secTags write key.
whenToUse: Load before designing or editing the tag pool, before any tagging round, or whenever unsure where a tag is read at runtime or which JSON field to write.
---

# Consumption Map & Ban Safety

The entire design of the tag system follows from one fact: a tag, once used to ban, drags every image that carries it into a permanent ban. Read the consumption chain before touching data.

## 1. Where tags are consumed

| Consumption point | Code location | Behavior |
| :--- | :--- | :--- |
| **Tag ban** | `CowCoo/modules/feature/Filter.js` -> `TagsBanMan` (about line 226) | `#咕咕牛封禁 <tag>` writes **every** gid carrying that tag into the ban list in one shot (permanent). |
| **Tag search** | `CowCoo/modules/infra/Tianshu.js` -> `Search` (about line 716) | `#咕咕牛查看<tag>` lists every image carrying that tag. |
| **Tag display** | `CowCoo/modules/feature/Showcase.js` (about line 703, `Morpheus.shot("Search", ...)`) plus `CowCoo/resources/html/tools/search_helper.html` | The public search panel lists **all** secondary tag names. |
| **Tagging entry** | `CowCoo/data/AssetData.json` -> `attributes.secTags` | One string array per image. |
| **Pool source** | `CowCoo/data/SecTags.json` | The legal tag set, an object `{ category: [tag, ...] }`. |

Load the live file to get exact current line numbers; the ones above are a map, not a contract that never moves. Grep for `SecTags` / `secTags` in `CowCoo/modules/feature/Filter.js`, `CowCoo/modules/infra/Tianshu.js`, and `CowCoo/modules/feature/Showcase.js`.

## 2. The ban is an irreversible collateral event

`TagsBanMan` (`Filter.js`) filters the meta cache by the tag and writes the matched gids into the ban list. There is **no tag-level unban**: the only recovery is `#咕咕牛解禁` gid by gid. So:

> **Miss rather than misfire.** Missing a tag on one image costs a single search entry. Mis-tagging an image pulls it, and every other image sharing that wrong tag, into a permanent ban that can only be undone one gid at a time.

The pool's design target is therefore not "describe everything", but **"every tag corresponds to a concrete action that can be executed safely"**. This single line drives pool curation (see `sectag-pool-curation`) and per-image tagging (see `sectag-tagging-rubric`).

## 3. The `secTags` -> `SecTags` field contract

- **The storage key is `attributes.secTags`** (lower-case `s`). This is what `AssetData.json` holds and what the writeback in `collect.mjs` writes (`x.attributes.secTags = ...`).
- **The runtime reads `attributes.SecTags`** (capital `S`): `Filter.js:228` (`item.attributes?.SecTags?.includes(tagName)`) and `Tianshu.js:716`.
- The bridge lives in the main plugin: `咕咕牛图库管理器.js` (about line 9174) does `if (item.attributes && item.attributes.secTags) item.attributes.SecTags = item.attributes.secTags;` when it loads the meta cache.

Consequences:
- Write **only** `attributes.secTags` into `AssetData.json`. Never hand-write `SecTags` into the file; that is a runtime alias, not a storage key.
- When tracing search or ban behavior, search the capital-`S` alias.

## 4. The pool is pure data, and it is public

- No runtime code hard-codes tag names or category names (the compiled CowStudio output contains no old category names either). Editing the pool cannot break code, so a bad pool is a data problem, not a crash.
- The pool is read and written by the CowStudio tag editor, so the format must stay an object `{ category: [tag] }`, not an array.
- Tag names are printed on the **public** search panel. This rules out words that are reasonable as descriptions but unfit to display in public (detailed terms from the SM circle, crude organ words, and the like).

## 5. QA gate

- Did you identify all four consumption points before editing data?
- Is the write key `attributes.secTags` (lower-case), with no `SecTags` written into the file?
- Does every planned tag survive the ban-safety question: "if this tag is banned, which normal images get dragged in, and can that scope be recovered?" If the scope is broad or unrecoverable, the tag is wrong.
