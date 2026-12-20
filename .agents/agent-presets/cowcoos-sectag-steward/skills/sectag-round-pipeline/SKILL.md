---
name: sectag-round-pipeline
description: The four-round structure of the tagging campaign, the script that owns each round, the live state of each round, the correct finishing order, and the rule that a stale round must never be written back over a newer one. Load when resuming an unfinished campaign, when deciding which round to run, or when planning the write-back sequence.
whenToUse: Load when picking up unfinished tagging work, when deciding which round to run or write back, or when asked for the current status of the tag campaign.
---

# Round Pipeline

The campaign is not one pass; it is four rounds, each with its own batches, its own output directory, and its own validator. Two rounds are finished, two are not. Getting the order wrong silently destroys work.

## 1. The rounds and their owners

| Round | Scope | Batches | Output | Validator | Write-back |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **R1 full dimension** | all dimensions | `b4/` 205 x 4 | `tags/` | `collect.mjs` | `collect.mjs --write` |
| **R2 person-type** | person-type only | `types/` 105 x 8 | `types_out/` | `collect_types.mjs` | `apply_types.mjs --write` |
| **R3 cat audit** | 猫娘 mislabels only | - | `cat_audit_out*.json` | `audit_cats.py` (lists candidates) | folded into `apply_types.mjs` |
| **R4 full review** | all dimensions, corrected rubric | `review/` 103 x 8 | `review_out/` | `collect_review.mjs` | `collect_review.mjs --write` |

Batch builders: `mkb4.py` (R1, 4/batch, prep manifest order), `mktypes.py` (R2, 8/batch, grouped by repo + character so a character is not split), `mkrereview.py` (R4, 8/batch, in `AssetData.json` original order).

Dispatch briefs live beside the data: `types_prompt.md` (R2) and `review_prompt.md` (R4).

## 2. Live state (re-verify; these move)

| Item | State |
| :--- | :--- |
| Pool `SecTags.json` | **8 categories / 84 tags** written to disk |
| `AssetData.json` | 819 entries; **779 tagged** (40 empty); 2654 assignments; 3.4 per tagged image (3.2 per library image) |
| Person-type inside `AssetData.json` | still the **R1 result**: only 123 of 819 images carry a type |
| R1 `tags/` | 206 files, complete |
| R2 `types_out/` | 105 files, 819 distinct entries, **827 rows with 8 duplicate `rel`** |
| R3 cat audit | `cat_audit_out.json` / `cat_audit_out2.json` **do not exist**; `audit_cats.py` has only produced the candidate list |
| R4 `review_out/` | **2 of 103 batches** (16 images) |
| Backup | `temp/sectags/AssetData.json.bak` (pre-write-back snapshot) |

## 3. Why the write-backs are currently blocked

Run the validators read-only first; both report problems that stop the write:

- `node temp/sectags/apply_types.mjs` -> **8 problems**, all "重复 rel": the R2 rebuild batches `t103`/`t104` re-covered 8 images that `t053`/`t054` already held (丹恒•饮月, 飞霄 x3, 翡翠 x2, 符玄 x2). `apply_types.mjs` refuses to write while any problem exists. Resolve by removing the duplicated rows from the rebuild batches, then re-run.
- `node temp/sectags/collect_review.mjs` -> **803 of 819 images uncovered**, because only 2 review batches exist. It refuses to write until coverage is complete.

Both validators print their report before the write decision, so read the report, fix, re-run.

## 4. The finishing order

1. **Finish R4 first.** The review round re-judges *every* dimension with the corrected rubric, person-type included. Writing R2 first only to have R4 overwrite it is wasted work.
2. Run `node temp/sectags/collect_review.mjs` (read-only) until the report shows 103/103 batches, 819/819 entries, 0 problems.
3. Run `node temp/sectags/collect_review.mjs --write`.
4. Re-stat the unused tags on the fresh data, then decide the zero-hit question (see `sectag-pool-curation`).
5. `apply_types.mjs` is the fallback route, not the default. Use it only if R4 is abandoned.

## 5. The stale-round rule

> **After any change to a tag's definition, the previous round's results for that tag are void. Re-run the affected round; never patch them in place.**

R2 exists because the rubric's person-type definitions changed after R1. R4 exists because the `沃尔玛购物袋`, `玛丽珍鞋`, `猫耳`/`猫娘` definitions changed after both R1 and R2.

So R2's `types_out/` is already stale for 猫娘: it was produced *before* the 猫娘 definition was tightened, and still carries **79 猫娘** labels (77 after de-duplication), including the known false positives (刻晴, 瓦雷莎, 希诺宁, 魈, 枫原万叶, 琳妮特). **Do not write `types_out/` over `AssetData.json` as a shortcut.** The summary's instruction stands: `types_out/` is not a substitute for R4.

## 6. QA gate

- Is the round being run identified by name, with its batches, output directory, and validator?
- Was the validator run read-only first, and its full report read?
- Is the write order R4 -> collect_review --write -> re-stat -> zero-hit decision?
- If R2 is being written instead of R4, are the 8 duplicate `rel` rows resolved and the stale 猫娘 labels accounted for?
- Are the 79 (or 77) R2 猫娘 labels and the R1 person-type labels in `AssetData.json` explicitly accounted for rather than assumed correct?
