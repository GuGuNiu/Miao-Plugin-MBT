---
name: sectag-pool-curation
description: How to design, prune, and reshape the secondary-tag pool in SecTags.json. Covers the three keep questions, which whole categories to delete (festival-period, SM-circle sub-terms, raw organ words), the lesson that deleting middle body grades causes coverage collapse, reorganizing the categories by dimension, the 丝袜 total-class rule, the required object format, the measured collateral radii, and a snapshot of the current 8-category / 84-tag pool. Load when adding, removing, renaming, or regrouping tags.
whenToUse: Load when adding, removing, renaming, or regrouping tags in CowCoo/data/SecTags.json, or when judging whether a tag is safe to expose on the public search panel.
---

# Pool Curation

The pool's granularity is set by **ban-collateral cost**, not by descriptive precision. Each extra fine-grained tag adds one more ban surface; a coarse tag has a bounded surface, a fine tag does not.

## 1. Three questions before a tag earns its place

1. **Can it be executed safely by one action?** A ban on it drags in every carrying image at once, so its scope must be containable.
2. **Is the judgment standard unambiguous?** Words such as a generic "uniform", "JK", or "handsome guy" make two annotators disagree, so the pool becomes untrustworthy.
3. **Is it fit to show publicly?** The tag name is printed on the search panel.

A tag that fails any of the three is a candidate for removal.

## 2. Whole categories to delete

- **Festival-period tags.** Delete period buckets built from 万圣 / 圣诞 / 花嫁 and the like *when they encode a time period*. 万圣 is the classic trap: it captures a mass of ordinary festival art, and a mis-ban is irreversible. **However**, style forms (洛丽塔, 哥特, 和服, 浴衣) are kept, but moved into a costume-form category, because a form describes a long-lived silhouette, not a moment.
- **SM-circle sub-terms.** 木马 / 绳艺 / 无套内射 / 强迫交配 / 精液厕所 / 母狗 / 字母圈 and about 24 such words are all deleted. Keep only the most clearly judgeable 捆绑. These words are unfit for a public panel and their judgment boundary is fuzzy.
- **Raw organ / body-part words.** 乳晕 / 乳头 / 生殖器 / 男枪 / 腋下 / 肚脐 / 脚底 and similar words have low search value and overlap with 巨乳 / 贫乳.
- **Subjective body grading, with one hard exception.** Words such as 少女 / 少年 / 帅哥 have no crisp boundary, and deleting them looks defensible. It was tried, and it was wrong: see section 2b. Keep the graded body tiers, and control their ambiguity by the tier table in `sectag-tagging-rubric`, not by deleting them.

## 2b. Never delete the middle body grades (a proven mistake)

The first optimisation deleted 少女 / 少年 as "subjective, no unified standard", keeping only the extremes 幼女 / 萝莉 / 御姐 / 大小姐 / 正太 / 帅哥. The consequence was not a small coverage loss but a **coverage collapse**:

- An annotator faced with an ordinary adult woman could not choose between 萝莉 and 御姐, and since over-tagging was forbidden, it tagged nothing: person-type covered only **123 of 819** images, leaving 95 of 158 characters with no type at all.
- With only extreme tiers left, `猫娘` became the fallback bucket, and ordinary humans were swept into it: 刻晴, 琳妮特, 瓦雷莎, 希诺宁, 魈, 枫原万叶 and others were mislabelled as cat-girls.

**The lesson: a vague tier that is hard to choose is still better than no tier, because it removes the pressure to fall back on a wrong bucket.** The fix is to restore the middle grades (少女, 少年) and to make each tier's boundary observable in the rubric (the tier table keyed to what the image shows, plus "an ordinary adult woman goes to 少女, an ordinary adult man to 少年"), not to delete the tier.

The intermediate tier is the landing zone. Removing it pushes every borderline case into the wrong extreme or into a feature bucket.

## 3. Reorganize by dimension

Each category must hold **one dimension**, so an annotator can honor "same dimension, take only the most certain one". Do not mix costume forms, sexual-action elements, and body features in one table.

## 4. The 丝袜 total-class rule

`丝袜` is a **total class**: use it only when the specific sub-class cannot be judged. If black or white is readable, use 黑丝 / 白丝; fall back to 丝袜 only when the colour cannot be told. This keeps the tag distribution informative and prevents 丝袜 from becoming one giant ban surface.

## 5. Required format

`SecTags.json` must stay an object `{ category: [tag, ...] }`. The CowStudio tag editor reads and writes exactly this shape; an array or any other shape breaks the editor.

## 6. Current pool snapshot (8 categories / 84 tags)

Verify against the live file before editing; treat this as a reference, not the source of truth.

```json
{
  "🔰 服装主体": ["女仆装","护士装","教师装","军装","警官套装","校服","水手服","西装","礼服","婚纱","旗袍","和服","浴衣","运动服","运动内衣","瑜伽裤","泳装","比基尼","洛丽塔","哥特","西部牛仔装","牛仔","背心","紧身衣","情趣内衣","兔女郎","短裤","围裙","披风"],
  "👗 裙装": ["马面裙","欧式裙裤","包臀裙","连身裙","长裙","短裙"],
  "🧦 丝袜": ["丝袜","黑丝","白丝","网袜","过膝袜","小腿袜","吊带袜"],
  "🎀 配件与发型": ["猫耳","兔耳","眼镜","颈环","腿环","蝴蝶结","奶罩","内裤","高跟鞋","玛丽珍鞋","双马尾"],
  "🔥 身体特征": ["巨乳","贫乳","美腿","翘臀","美背","腹肌","裸足","露肩"],
  "💌 情绪状态": ["害羞","挑逗"],
  "⛓ 束缚与露出": ["捆绑","滴蜡","口球","绝对领域","破绽露出","侧乳露出","下体真空","乳头真空"],
  "🧜 人物类型": ["幼女","萝莉","少女","御姐","大小姐","正太","少年","帅哥","猫娘","魅魔","男娘","TS","沃尔玛购物袋"]
}
```

Category counts: 服装主体 29, 裙装 6, 丝袜 7, 配件与发型 11, 身体特征 8, 情绪状态 2, 束缚与露出 8, 人物类型 13 = **84**.

The pool went 137/7 categories -> 82/8 -> **84/8**. The two tags added after the first optimisation are 少女 and 少年, restored for the reason in section 2b.

## 6b. Measured collateral radius

Simulating the full `TagsBanMan` cascade on the current data (a ban on the tag takes every image carrying it):

| Tag | Radius | Tag | Radius | Tag | Radius |
| :--- | ---: | :--- | ---: | :--- | ---: |
| 巨乳 | 359 | 猫耳 | 110 | 泳装 | 53 |
| 蝴蝶结 | 346 | 美腿 | 86 | 猫娘 | 50 |
| 露肩 | 193 | 黑丝 | 86 | 裸足 | 49 |
| 颈环 | 148 | 兔耳 | 74 | 害羞 | 49 |
| 短裙 | 119 | 过膝袜 | 59 | 美腿 | 49 |

Median radius 15 images. The broadest generic word, `制服`, was deleted; what remains are specific styles and part-level tags.

**This is the empirical check behind the three keep questions.** Before adding a tag, estimate its radius by asking how many images in the library would carry it. A tag whose radius is in the hundreds is a cascade trap even if its definition is perfectly clear.

## 7. Curation checklist

- Does every kept tag pass the three questions?
- Are festival-period tags gone, while style forms survive under a costume category?
- Are SM sub-terms and raw organ words pruned, and are the graded body tiers (少女 / 少年) still present?
- Is every category single-dimension, and does every tag's meaning match its category?
- Does 丝袜 survive only as the total-class fallback, with colour-specific sub-tags preferred?
- Is the file still the object `{ category: [tag] }`?
- Did you report the pool delta (old count to new count, categories added or removed, tags added or removed) rather than silently rewriting?
- Is the new tag's estimated collateral radius acceptable, and is it more specific than any existing tag covering the same concept? **Prefer an existing near-synonym in the pool over creating a new word**, because a new word widens the ban surface.

## 8. The zero-hit question (do not answer it with "delete")

After a completed round, some pool tags show no hits. The first round produced 13 zero-hit tags and 6 tags with exactly one hit:

- Zero hit: 少女, 少年, TS,  教师装, 浴衣, 瑜伽裤, 马面裙, 欧式裙裤, 眼镜, 玛丽珍鞋, 滴蜡, 沃尔玛购物袋, 男娘.
- One hit: 护士装, 警官套装, 口球, 破绽露出, 下体真空, 大小姐.

Two of these are **artifacts of the old definitions** rather than evidence of absence: 少女 and 少年 scored zero only because the pool did not contain them during that round, and 玛丽珍鞋 and 沃尔玛购物袋 scored zero because their definitions were wrong at the time. The owner has already rejected the "delete on zero hit" direction.

**Rule: re-stat after the corrected round, then decide with the owner.** See `sectag-round-pipeline` for the finishing order and `sectag-semantic-discipline` for the reasoning.
