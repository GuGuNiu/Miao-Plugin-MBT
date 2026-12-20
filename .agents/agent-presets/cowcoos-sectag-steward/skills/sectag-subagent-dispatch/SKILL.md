---
name: sectag-subagent-dispatch
description: How to fan the 819-image tagging job out to subagents without failure. The failure taxonomy (huge-token image-volume timeouts vs small-token router-congestion 504s), the self-contained dispatch brief with its verbatim tag discipline, batch at most 8 / concurrency at most 3, uniform batch sizes, the trust-the-file-not-the-summary rule, and the required return format. Load when dispatching tagging batches to parallel subagents, or when a subagent round failed and you must reclassify the cause.
whenToUse: Load before dispatching tagging batches to subagents, or when diagnosing why a previous subagent round failed.
---

# Subagent Dispatch

Fanning out is optional; you may also tag small batches locally. When you do dispatch, the brief must be self-contained and the failure classes must be separated.

## 1. Classify failures before fixing

The first round of 20 parallel subagents all failed, but they were **two different problems**:

| Symptom | Token | Tool calls before death | Root cause | Fix |
| :--- | :--- | :--- | :--- | :--- |
| `first payload timeout` / 504 after a long run | 1.8M-5.3M | dozens | image payload volume (original webp in context, re-sent) | preprocess to small JPEG |
| `held this request for 30s without routing` (504) | 60k-90k | about a dozen | router congestion / queueing | lower concurrency, smaller batch |

If tokens are in the millions and tool calls are dozens, it is image volume: fix prep. If tokens are tens-of-thousands and it dies after about a dozen tool calls, it is routing congestion: fix concurrency. Do not treat them as one problem.

## 2. Dispatch brief discipline

Each dispatched batch must be self-contained (the subagent has no memory of the main conversation). Include:
- The **pool** (or the rubric) and the absolute paths of the batch manifest and the `prep/` JPEGs.
- The read method: read the prepped JPEG by `id`, never the original webp; read all images of the batch in **one turn, in parallel**.
- The output path and the exact row format.
- The person-type rule: decide `人物类型` first on every image, using the tier table, and never use `猫娘` as a fallback.

Mandatory verbatim lines in every brief:
- **"Only use the tag names listed in the rubric. Do not change a single character and do not coin synonyms. If you are unsure which tag an element should use, do not tag it."**
- **"Tag every element that is clearly visible in the image; do not tag only the one or two most obvious."**
- **"Read the images once, all in parallel in the same turn, and judge directly; do not crop, do not upscale, do not re-read."**
- **"Copy the `rel` value verbatim from the batch manifest."**
- **"Write each tag as a separate array element; never write a joined string such as \"猫耳+少女\"."**
- Explain the ban mechanic (irreversible, per-gid recovery) rather than saying "please be careful"; the mechanism motivates restraint, a vague plea does not.

Each brief must also name the round it belongs to, because a round-specific brief carries a round-specific scope. The person-type round tags only that one dimension and writes `types`; the review round re-judges every dimension and writes `tags`.

## 2b. Trust the file, not the summary

A subagent's closing chat summary is **not** evidence about the data. One summarised its batch as `{温迪Gu2: 3, 五郎Gu1: 3}`, using filenames as tag names. The data is the JSON file the subagent wrote.

Two failure modes follow from this:
- A subagent may write to the wrong output path, which makes the validator report the batch as missing. Always reconcile against the validator's report, item by item, instead of trusting a narrative that says the work is done.
- A subagent may skip a batch and report it as done. The validator's coverage count is the only trustworthy statement of progress.

## 3. Sizing

- **Batch = 8 images read in one parallel turn** (4 for the original full-dimension round), concurrency **3**. A batch of 10 times out; concurrency 20 congests the router.
- **Uniform batch sizes** come from batching in `AssetData.json` order, never grouped by character (1-41 images each), because uneven batches are the primary timeout cause.

## 4. Required return

The subagent writes `temp/sectags/tags/c###.json` in the rubric's row format, then Reads it back to self-check: count vs manifest, every `rel` present, every tag legal. It reports: images tagged, images left `[]`, and any word it was unsure about.

## 5. Out-of-pool tag handling

If a subagent surfaces a real element with no pool word (for example `大腿环`, or a mis-write `破晓露出`), **do not add the word mid-tagging**. Resolve it to the closest existing pool word (`腿环`, `侧乳露出`), because the existing word already covers the meaning and a new word widens the ban surface. Pool additions are a separate curation decision for the owner (see `sectag-pool-curation`).

## 6. QA gate

- Is each brief self-contained (pool/rubric + absolute paths + read method + output format + person-type rule + round scope)?
- Are the verbatim lines present, including the parallel-read and the separate-array-element rules?
- Is the ban mechanic explained, not merely warned?
- Batch at most 8 / concurrency at most 3 / uniform batches?
- On failure, was the cause classified (image volume vs router congestion) before changing parameters?
- Was any out-of-pool word resolved to an existing pool tag, not invented?
- Is progress read from the validator's coverage count, not from a subagent's summary?
