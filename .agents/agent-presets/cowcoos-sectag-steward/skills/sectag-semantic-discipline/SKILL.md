---
name: sectag-semantic-discipline
description: The rules for reading and changing a tag's meaning — the category is a semantic clue, one concept keeps exactly one standard, zero-hit is not evidence of absence, and the three definitions the owner corrected (沃尔玛购物袋, 玛丽珍鞋, 猫耳 vs 猫娘). Load when a tag's meaning is unclear, when changing a definition, or when deciding whether an unused tag should be deleted.
whenToUse: Load before changing any tag's definition, when a tag's meaning is ambiguous, or when deciding whether a zero-hit tag should be removed from the pool.
---

# Semantic Discipline

The pool's correctness is not only about which words exist, but about what each word unambiguously means. Two annotators who read the same definition differently will disagree, and a disagreement on a wide tag becomes a wide collateral ban.

## 1. The category is a semantic clue

Before defining a tag, read the category it sits in. A tag filed under a person-category describes a **person's state or form**, not a prop in the scene. This is how `沃尔玛购物袋` was mis-defined: it was written as "the signature shopping-bag prop", but its placement under `🧜 人物类型` says it describes a **character's form**.

**Rule: the category narrows the meaning before the description does.** If a description and the category disagree, the description is probably wrong.

## 2. One concept, one standard

A tag may have exactly one definition, and every place that uses it must use the same one. Two parallel standards for the same concept (for example, one rubric line saying "headband-form animal ears" while the reviewer applies "ears attached to the head with fur texture") guarantee confusion and mislabels at scale.

**Rule: when a definition changes, find every other place that relies on it and update it in the same pass.** The rubric, the dispatch brief, and any review checklist are one system.

## 3. Zero hit is not evidence of absence

A tag with no hits in a completed round is a **prompt to investigate**, never a verdict to delete. Two reasons:

- The round may predate the tag, or the tag's definition may have been wrong during the round (which is exactly why `玛丽珍鞋` and `沃尔玛购物袋` show zero hits under their old definitions).
- Sampling a few images is not enough to prove the library has no such case; the earlier check on four images did not settle it.

**Rule: do not delete a tag because it scored zero.** Re-stat after the corrected round, and only then decide, with the owner.

## 4. The three owner-corrected definitions

These were wrong in the first rubric. Use these, and keep them unique.

| Tag | Correct meaning | Common misreading |
| :--- | :--- | :--- |
| `沃尔玛购物袋` | The person is drawn **as** a shopping bag / plastic bag, an unrecognisable parody form. Common in parody fan art; never a normal character illustration. | "There is a shopping bag prop in the picture." |
| `玛丽珍鞋` | **Round toe + a strap across the instep** (pigtie shoes). Seen with JK uniforms and with dresses. Any round-toe strapped shoe counts; it need not be a JK outfit. | "Only JK outfits, or only heels." A shoe with a heel is `高跟鞋`. |
| `猫耳` / `兔耳` | **Headband-form** animal ears (a headband or clip worn on the head). | The character's own animal ears, which belong to the person-type dimension. |

And the pair that must stay distinct:

| Tag | Correct meaning |
| :--- | :--- |
| `猫娘` | The character **as a whole** reads as feline or beast-like: beast ears growing from the head, a beast tail, cat pupils, clawed hands and feet. |
| `猫耳` | A headband accessory. |

Therefore: an ordinary human girl wearing a cat-ear headband gets `猫耳` and **not** `猫娘`; a genuine cat-girl character gets both.

`猫娘` is the highest-cost tag in the pool, because `#咕咕牛封禁 猫娘` is a full cascade ban with no batch recovery, and an ordinary human mislabelled into it costs far more than a missed label.

## 5. The 猫娘 exclusion list

None of these make a character a `猫娘`:

- a cat-ear headband, hair clip, or costume accessory, however realistic the ears look;
- clothing with a cat-ear print;
- holding a cat plush, or a cat standing nearby;
- cat-like hair color or a cute demeanor;
- a tail that is a prop, a ribbon, or an apron charm;
- a male character wearing a cat-ear headband.

## 6. QA gate

- Was the category consulted before the description was trusted?
- Does the concept have exactly one standard across rubric, dispatch brief, and checklist?
- Is a zero-hit tag being investigated rather than deleted?
- Are `沃尔玛购物袋`, `玛丽珍鞋`, and `猫耳`/`猫娘` carrying exactly the definitions in section 4?
- Was an ordinary human excluded from `猫娘` rather than swept in by a fallback?
