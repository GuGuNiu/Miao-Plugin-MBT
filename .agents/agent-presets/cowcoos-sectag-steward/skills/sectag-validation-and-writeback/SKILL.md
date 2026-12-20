---
name: sectag-validation-and-writeback
description: The collect-and-validate contract before any write to AssetData.json. The three validators (collect.mjs for the full dimension, collect_types.mjs and apply_types.mjs for person-type, collect_review.mjs for the review round), the six checks they all run, the person-type tier-uniqueness rule, and the --write gate that only fires when there are zero problems and zero uncovered images. Load when aggregating batch results or writing tags back.
whenToUse: Load when merging batch tagging results, validating them, or deciding whether it is safe to write attributes.secTags into AssetData.json.
---

# Validation & Writeback

The write is one-way enough that human eyeballing cannot be trusted at this scale. Let the script refuse the write until the data is clean.

## 1. The three validators

| Script | Reads | Writes back | Notes |
| :--- | :--- | :--- | :--- |
| `collect.mjs` | `tags/` vs `b4/` and `batches/` | `attributes.secTags` replaced wholesale | Full-dimension round |
| `collect_types.mjs` | `types_out/` vs `types/` | merges person-type, keeping other dimensions | Tier uniqueness enforced |
| `apply_types.mjs` | `types_out/` + `cat_audit_out*.json` | merges person-type, keeping other dimensions | Also applies the cat-girl audit verdict |
| `collect_review.mjs` | `review_out/` vs `review/` | `attributes.secTags` replaced wholesale | Full review round |

All of them print their full report **before** deciding to write, and all of them refuse to write while any problem exists.

## 2. The six checks every validator runs

1. **Count matches the manifest.** Rows per batch equal the manifest's `rel` count.
2. **Every `rel` is in the manifest.** Catches path typos and relative-path drift.
3. **No duplicate `rel`.** One row per image. (In `apply_types.mjs` this is a hard failure, not a silent merge.)
4. **Every tag is legal.** Each word must be in the flattened pool; anything else is reported as an illegal tag.
5. **Full-library coverage.** Every `AssetData.json` image (`<storagebox>/<path>`) is covered; uncovered ones are listed.
6. **Distribution plus unused.** Per-tag counts and the pool tags that were never used.

The person-type validators add a seventh check: **body-tier uniqueness**. The tier set is `幼女 / 萝莉 / 少女 / 御姐 / 大小姐 / 正太 / 少年 / 帅哥`, and an image carrying more than one is reported as "多体型档位". `collect_types.mjs` also auto-truncates to the first tier found, while `apply_types.mjs` reports it and refuses to write.

## 3. The write gate

`--write` writes **only when `problems.length === 0 && missing.length === 0`**:

```js
if (process.argv[2] === "--write" && problems.length === 0 && missing.length === 0) {
  for (const x of asset) {
    if (!x.attributes) x.attributes = {};
    x.attributes.secTags = merged.get(`${x.storagebox}/${x.path}`) || [];
  }
  fs.writeFileSync(ASSET, JSON.stringify(asset, null, 2), "utf8");
}
```

So: run **without** `--write` first, read the report, fix every problem and cover every missing image, and only then run with `--write`. Never patch `AssetData.json` by hand to "just make it pass".

The two person-type scripts merge rather than replace: they strip the old person-type tags and append the new ones, keeping every other dimension:

```js
x.attributes.secTags = x.attributes.secTags.filter((t) => !legal.has(t)).concat(types);
```

## 4. Write-key discipline

- Write **`attributes.secTags`** (lower-case `s`). This is the storage key, and it is what the scripts write.
- Do **not** write `attributes.SecTags` into the file. The runtime alias `SecTags` is created from `secTags` at load in the main plugin (`咕咕牛图库管理器.js`, about line 9174); adding it to storage creates a second, divergent field. See `sectag-consumption-and-ban-safety`.

## 5. The real lesson: scripts beat human checks

A main agent hand-wrote a first batch, mistyped one image path, and invented an out-of-pool tag `围巾`. Both were caught by the script's "`rel` not in manifest" and "illegal tag" rules. At 819 images a human cannot check paths and tag legality line by line, so writing the rules as script checks that refuse the write is more reliable than "I checked it".

The same applies to a subtler failure: **a subagent's chat summary is not evidence.** One summarised its output as `{温迪Gu2: 3, 五郎Gu1: 3}`, using filenames as tag names. Only the JSON file the subagent wrote is the data. A subagent may also write to the wrong output path, which makes the validator report the batch as missing; always reconcile against the validator's report rather than against a narrative.

## 6. Report to produce

After a clean run, report:
- Batches done / total; entries tagged vs full library size.
- Images that received tags vs images kept `[]`.
- Per-tag distribution (top tags) and the unused tags (candidates to reconsider, not automatic deletions).
- The problem list, which should be empty; if not, name each problem and the batch/file to fix.

## 7. QA gate

- Did you run the validator **without** `--write` first and read the full report?
- Are problems 0 and missing 0 before any `--write`?
- Is the write key `attributes.secTags`, with no hand-edited `SecTags`?
- Did the person-type validator report tier-uniqueness violations (and, for the review round, are the stale person-type labels gone rather than doubled)?
- Does the final report state coverage, distribution, and unused tags?
