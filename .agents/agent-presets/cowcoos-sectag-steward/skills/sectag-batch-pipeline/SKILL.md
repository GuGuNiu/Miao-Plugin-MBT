---
name: sectag-batch-pipeline
description: The image-prep and batching pipeline that lets the 819-image tagging job survive. Crop the left 24% QR/info band and downscale to a 1000-wide JPEG (about 100 KB), batch every 4 images in AssetData order (never by character), pass file paths through a manifest JSON rather than stdin (the Chinese-path pitfall), and prepare at the filesystem level so the agent cannot fall back to the 1.2 MB originals. Load when preparing images or building batches.
whenToUse: Load when preparing images for tagging, building batch manifests, or choosing batch size, concurrency, and prep parameters.
---

# Batch Pipeline

The tagging job is large (about 819 images). The failures come from payload size and router congestion, not from judgment. Solve them at the filesystem layer, not with prompt wording.

## 1. Effective parameters (measured)

| Parameter | Value | Basis |
| :--- | :--- | :--- |
| Batch size | **4 images** (up to 8 with prepped JPEGs) | 10 times out; 4 is stable, 8 works when the JPEGs are read in one parallel batch |
| Concurrency | **3** (owner-set maximum) | 20 triggers router congestion (504); dropping to 3 cut the per-batch time from 80-130 s to 18-35 s |
| Image | prepped JPEG about 100 KB | originals always time out |
| Per-batch time | 18-35 s at concurrency 3 (75-130 s at concurrency 6-8) | measured |
| Per-batch token | 120k-200k | measured |

**Concurrency ceiling is 3, set by the owner.** Treat it as a hard cap, not a tuning knob.

## 2. Prepare images with `temp/sectags/prep.mjs`

What it does, per image:
- Crop the **left 24%** (`im.crop((int(w*0.24), 0, w, h))`); this removes the QR/info side band that carries no taggable content.
- Downscale so width is at most **1000** px (LANCZOS); the height follows proportion, giving about 1000x727.
- Save as JPEG quality 80, optimize, for about **100 KB**.

Effect: a single image goes from about 1.2 MB to about 100 KB; 819 images go from about 1 GB to about 77 MB (transfer ratio about 1/12).

Why at the filesystem layer: "please do not read the original" is an ineffective prompt, because an agent that decides a body part is unclear will still go back and read the huge original. Replace the originals with small files on disk so there is no way back. The agent then has only the prepped JPEG to read.

## 3. Build batches

Three builders, one per round (see `sectag-round-pipeline`):

| Builder | Round | Batch size | Order | Output |
| :--- | :--- | :--- | :--- | :--- |
| `mkb4.py` | R1 full dimension | 4 | prep manifest order | `b4/c###.json` |
| `mktypes.py` | R2 person-type | 8 | grouped by repo + character, a character is not split | `types/t###.json` |
| `mkrereview.py` | R4 full review | 8 | `AssetData.json` original order | `review/r###.json` |

**Batch in `AssetData.json` order; do not group by character.** Character directories range from 1 to 41 images, so grouping by character produces wildly uneven batches, and uneven batch size is the main cause of timeouts. `mktypes.py` groups by character only because that round judges one dimension per image and must keep a character's images together for consistency; its batches are still capped at 8.

**Never exceed 8 images per batch.** The original 10-image batch was the direct cause of the first total failure.

## 4. The Chinese-path pitfall

When the prep tool passed filesystem paths to Python through **stdin**, Chinese paths were truncated and all 819 images reported `No such file or directory`. Fix: pass a **manifest JSON file** and read it with `io.open(..., encoding="utf-8")`. Never concatenate paths through a shell or stdin pipe. The existing `prep.mjs` already writes a `manifest.json` per batch and hands its path to Python; keep that pattern.

## 5. Do not crop inside a subagent

A subagent that finds a lightweight image unclear may be tempted to write its own PIL script and fan out torso/head/... crops, piling dozens of intermediate PNGs into `work/` and dragging a batch to 45 minutes. Rule for the rubric: **read once and judge directly; do not crop**. If a part is genuinely unclear, crop **one** region once, never a set.

## 6. Pipeline order

1. Read the pool and `AssetData.json` (the `rel` is `<storagebox>/<path>` per image).
2. Run `prep.mjs` (optionally narrowed to specific batches by argument) to produce `prep/<batch>/` plus `prep/<batch>.manifest.json`.
3. Run `mkb4.py` to produce `b4/c###.json`.
4. Hand each `c###.json` plus its `prep/c###/` JPEGs to a tagging step (see `sectag-subagent-dispatch`, or tag locally).

## 7. QA gate

- Is every batch at most 8 images, and at most 4 when the originals are involved?
- Are batches in `AssetData.json` order (except the person-type round, which keeps a character together)?
- Are the read targets the `prep/` JPEGs, never the original webp?
- Do paths reach Python via manifest JSON with `encoding="utf-8"`, never via stdin concatenation?
- Is concurrency at most 3?
- Are all 8 images of a batch read in one turn, in parallel, with no cropping and no re-reading?
