---
name: sectag-tagging-rubric
description: The per-image tagging rules and the per-tag judgment criteria for tagging a panel image with secondary tags. Covers the hard constraints, the mandatory-first person-type rule (人物类型 records the depicted state, not the canonical identity, and is the first dimension judged), the coverage rule, the read method, the per-category rubric, and the per-batch output format. Load when judging what tags a specific image should carry.
whenToUse: Load when you are about to assign tags to specific images, or when deciding whether a visible element matches a particular pool tag.
---

# Tagging Rubric

Tagging is per image, from the pixels. Never from character lore, in-game costume, or artist series.

## 1. Hard constraints

1. **Miss rather than misfire.** Anything unclear or only "maybe" present is **not tagged**. A miss loses one search entry; a misfire means a normal image gets permanently collaterally banned with no batch recovery.
2. **Tag only what is plainly visible in the image.** No inference from the character's official design, game costume, or a series.
3. **Same dimension, one tag.** An image can carry several tags, but within one dimension take only the single most certain one.
4. **Fine over coarse where safe.** A generic uniform tag applies only when a real uniform is discernible; a specific form (女仆装, 警官套装) takes precedence.
5. **In-pool names only, verbatim.** Every tag word must be exactly one of the rubric names below: no synonym, no coined phrase, not one changed character. If an element's proper word is not in the pool, **do not tag it** (propose a pool addition to the owner separately; never invent it during tagging).
6. **One body tier per person-type.** Never stack 幼女 / 萝莉 / 少女 / 御姐 / 大小姐 / 正太 / 少年 / 帅哥. A body tier plus one feature tier is valid.

## 2. Person-type is mandatory and judged first

The `🧜 人物类型` (person-type) category is **required on every image** and is the **first** dimension you decide, before costume, body, or anything else.

- It records the **state the depicted figure is in**, not the character's canonical identity. Judge it from the drawing.
- A figure who is canonically an adult man but drawn in a boyish, adolescent style must be tagged `正太`. A canonically mature woman drawn childlike is judged by the drawing, not the lore.
- Because it is mandatory, every image gets at least one person-type tag when the depicted state is legible. Only when the depicted state itself cannot be read do you leave it untagged (and then say so in the batch note).

### 2a. The tier table (do not skip tiers)

Pick the tier by what the image shows. The middle tiers are the landing zone: an ordinary adult goes to the ordinary tier, never to an extreme one.

| Tier | What the image shows |
| :--- | :--- |
| 幼女 | clearly a child's build |
| 萝莉 | young, but already showing a developing少女 build |
| 少女 | an adolescent girl; **an ordinary adult woman also goes here** |
| 御姐 | a mature, tall adult woman with a mature bearing |
| 大小姐 | an adult woman with a refined, heiress-like bearing |
| 正太 | a male figure with a clearly juvenile build |
| 少年 | an adolescent boy; **an ordinary adult man also goes here** |
| 帅哥 | a mature, tall adult man |

**Only a female figure takes a female tier; a male figure takes a male tier.** The character's sex may be read from the character name or from the image; when the tier genuinely cannot be determined, leave it empty rather than guess.

### 2b. The three rules that make this dimension work

1. **One body tier per image.** Never stack tiers (猫娘 + 御姐 + 萝莉 is invalid). A body tier and a feature tier may co-exist, so up to two tags total.
2. **Never use 猫娘 as a fallback.** If the build cannot be judged, tag only a feature tier, or leave the dimension empty. The first round did exactly this mistake and mislabelled ordinary humans (刻晴, 瓦雷莎, 希诺宁, 琳妮特, 魈, 枫原万叶) as cat-girls; 猫娘 is a full cascade ban with no batch recovery, so an ordinary human caught in it costs far more than a missed label.
3. **Do not mis-tier adults.** An adult woman is 少女 or 御姐, never 萝莉; an adult man is 少年 or 帅哥, never 正太.

### 2c. Feature tiers

- `猫娘`: the character **as a whole** reads as feline or beast-like (beast ears growing from the head, a beast tail, cat pupils, clawed hands and feet). **Not** counted: a cat-ear headband, hair clip, or costume accessory, however realistic; cat-print clothing; a cat plush or a nearby cat; cat-like hair color or a cute demeanor; a tail that is a prop, ribbon, or apron charm; a male character wearing a cat-ear headband. A girl in a cat-ear headband gets `猫耳` (accessory dimension) and **not** `猫娘`.
- `魅魔`: clear demonic features (horns, tail, demonic markings) and female.
- `男娘`: male appearance, female gender presentation.
- `TS`: clear male and clear female appearance features at once.
- `沃尔玛购物袋`: the person is drawn **as** a shopping bag / plastic bag, an unrecognisable parody form, common in parody fan art. **Not** "there is a shopping bag prop in the picture"; a normal character illustration never counts.

See `sectag-semantic-discipline` for why these three definitions were corrected and how to keep one standard per concept.

### 2d. Deciding order

Decide the body tier first (2a), then the feature tier (2c), then move on to the other dimensions below.

## 3. Coverage rule (does not contradict miss-rather-than-misfire)

- **Miss rather than misfire** governs *uncertain* elements: do not judge what you cannot see.
- **Tag every element that is clearly visible** governs *certain* elements: do not only tag the one or two most obvious things. If glasses are clearly present, tag `眼镜`; if short shorts are clearly present, tag `短裤`. After this rule, the per-image tag count typically rises from about 2.5 to 4-6.

The two are complementary: the first prevents ban damage, the second lifts coverage.

## 4. Read method

- Read the **prepped** lightweight image (`temp/sectags/prep/<batch>/<batch>_NN.jpg`, about 1000x727, about 100 KB). **Do not read the original webp** (about 1.2 MB, 4724x2611); it blows the request budget and times out.
- If a part is genuinely unclear on the lightweight image, crop that one region from the original **once** and enlarge it. Do not preemptively crop or fan out into many intermediate PNGs.

## 5. Per-tag judgment criteria

### 🔰 服装主体 (Costume Forms)
- Tag only when the garment itself is identifiable. Ordinary character casual wear (modern clothing, adventure outfits, sleepwear) usually gets **no** costume tag.
- `女仆装`: apron + frilled maid skirt + headdress/headband.
- `护士装`: white coat + nurse cap.
- `警官套装`: police uniform (badge, shoulder boards, baton, handcuffs; clear police elements).
- `军装`: rank insignia, peaked cap, camouflage, or military coat; clear military elements.
- `校服`: sailor collar + neckerchief + pleated uniform skirt; `水手服` alone for a sailor collar + neckerchief without the uniform pleated skirt.
- `西装`: suit jacket + shirt + tie/bowtie (business formal, not a gown).
- `礼服`/`婚纱`/`旗袍`/`和服`/`浴衣`: only when the form is unmistakable.
- `运动服`: track jacket, track pants, or jersey; sportswear other than swimwear.
- `运动内衣`/`瑜伽裤`: fitted athletic single items.
- `泳装`/`比基尼`: swimsuit = one-piece or split swimwear; bikini = triangle bikini.
- `洛丽塔`/`哥特`: lolita has a puffy skirt + tea-party decoration; gothic has gothic lace, a cross, or black-gothic elements.
- `西部牛仔装`: cowboy hat, vest, or fringe; western elements, distinguished from `牛仔` (denim material).
- `背心`/`紧身衣`/`情趣内衣`/`兔女郎`: fitted or revealing underwear-type garments.
- `短裤`/`围裙`/`披风`: clearly identifiable single items.

### 👗 裙装 (Skirts)
- `马面裙`: Chinese horse-face skirt (skirt panel + pleats).
- `欧式裙裤`: corduroy or checkered pleats + European suspender skirt-pants.
- `包臀裙`/`连身裙`/`长裙`/`短裙`: choose one by skirt length and whether it is a dress.

### 🧦 丝袜 (Hosiery)
- `丝袜` is the total class, used only when colour cannot be judged; if colour is readable use `黑丝`/`白丝`.
- `网袜` needs visible mesh; `过膝袜` passes the knee; `小腿袜` is above the ankle but below the knee; `吊带袜` has suspender straps.

### 🎀 配件与发型 (Accessories & Hair)
- `猫耳`/`兔耳`: **headband-form** animal ears (a headband or clip worn on the head). The character's own animal ears belong to the person-type dimension, not here.
- `颈环`/`腿环`: collar-type accessories.
- `蝴蝶结`: a bow on the garment or headwear.
- `奶罩`/`内裤`: identifiable bra or panties.
- `高跟鞋`: a shoe with a clearly high heel and a definite shoe form.
- `玛丽珍鞋`: **round toe plus a strap across the instep** (pigtie shoes). Common with JK uniforms and with dresses; any round-toe strapped shoe counts, it need not be a JK outfit. A shoe with a heel is `高跟鞋`.
- `双马尾`: twin tails tied at both sides.

### 🔥 身体特征 (Body Features)
- `巨乳`/`贫乳`: clearly evident.
- `美腿`: legs are a focal point, bare and long.
- `翘臀`: buttocks are a focal point or clearly emphasized.
- `美背`: the back is a focal point and bare.
- `腹肌`: abs clearly visible.
- `裸足`: barefoot.
- `露肩`: both shoulders bare.

### 💌 情绪状态 (Emotion)
- `害羞`: blush + lowered head, covering the face, or bashful body language.
- `挑逗`: coquettish (lip-lick, tongue-out, bedroom eyes, or suggestive body language).

### ⛓ 束缚与露出 (Bondage & Exposure)
- `捆绑`: rope, bandage, or binding restraining the body or limbs.
- `滴蜡`: visible wax.
- `口球`: a ball-shaped object in the mouth.
- `绝对领域`: uncovered buttocks or crotch under a skirt or shorts.
- `破绽露出`: skin exposed through a garment defect or tear.
- `侧乳露出`/`乳头真空`/`下体真空`: the specific area clearly exposed.

### 🧜 人物类型 (Person-Type) - decided first, mandatory
- Judge by the **depicted** build and bearing, not official settings. This records the state the figure is drawn in.
- Body tiers use the table in section 2a: 幼女 / 萝莉 / 少女 / 御姐 / 大小姐 / 正太 / 少年 / 帅哥. Do not skip tiers; an ordinary adult goes to 少女 or 少年, never to an extreme tier.
- Feature tiers use section 2c: 猫娘 / 魅魔 / 男娘 / TS / 沃尔玛购物袋.
- One body tier plus at most one feature tier. Never use 猫娘 as a fallback.

## 6. Output format (one file per batch)

Write `temp/sectags/tags/<batch>.json`:

```json
[
  {"rel": "Miao-Plugin-MBT/gs-character/xxx/xxxGu1.webp", "tags": ["正太", "猫耳", "黑丝"]},
  {"rel": "Miao-Plugin-MBT/gs-character/xxx/xxxGu2.webp", "tags": []}
]
```

- `rel` must match the batch manifest (`temp/sectags/b4/<batch>.json`) exactly, one line per image, none dropped.
- An image with no definite tag keeps an **empty array `[]`**; do not force tags. (Person-type is mandatory, so an empty array should be rare and, when it happens, explained in the batch note.)
- After writing, Read the file back to self-check: count, every `rel` present in the manifest, every tag word legal.

## 7. QA gate

- Was person-type decided first, with the tier table applied, and present on every image whose depicted state is legible?
- Does any image carry more than one body tier?
- Was an ordinary human kept out of `猫娘`, and was `猫娘` never used as a fallback?
- Is every tag drawn from actual pixels, not lore?
- Within each dimension, at most one tag, and it is the most certain one?
- Are all certain visible elements tagged (coverage rule), not only the one or two most obvious?
- Does every tag word appear verbatim in the pool?
- Was the prepped JPEG read instead of the original webp?
- Does every image in the batch appear exactly once, with `[]` only where nothing applies?
