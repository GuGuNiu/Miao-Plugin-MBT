import path from "node:path";
import { Resolve_Hades } from "../infra/Hades.js";

const Probe_Batch_Size = 8;

const Pic_Size_Max = 2000;
const Img_Size_Map = new Map();

export function MapTile(ctx = {}) {
    const { Tianshu, Cerberus, MBTSignalTrap, Morpheus, Nomos, MiaoPluginMBT, Ananke } = ctx;

    const ProbeImgSize = async (absPath, img = null) => {
        if (img && Number.isFinite(img.size)) return img.size;
        if (img && Number.isFinite(img.file_size)) return img.file_size;
        if (Img_Size_Map.has(absPath)) {
            const cached = Img_Size_Map.get(absPath);
            Img_Size_Map.delete(absPath);
            Img_Size_Map.set(absPath, cached);
            return cached;
        }
        let size = null;
        try {
            const stats = await Ananke.stat(absPath);
            if (stats) size = stats.size;
        } catch (e) {}
        if (Img_Size_Map.size >= Pic_Size_Max) {
            const oldestKey = Img_Size_Map.keys().next().value;
            if (oldestKey !== undefined) Img_Size_Map.delete(oldestKey);
        }
        Img_Size_Map.set(absPath, size);
        return size;
    };

    async function render(gameKey, renderWidth, logger) {
        const Hades = Resolve_Hades(ctx, logger);
        const strategy = Tianshu.GetStrategy(gameKey);
        if (!strategy) return null;
        const cerberus = Cerberus.getInstance();
        const signalTrap = MBTSignalTrap.getInstance();
        const BtnFaceUrl = Morpheus.getStaticImg("null-btn.png");
        const elemGroups = {};
        const unknown_GroupKey = "unknown";
        let imgCount = 0;
        let size = 0;
        const targetSource = Nomos.Universe[gameKey]?.dirName;
        const metaCache = MiaoPluginMBT._MetaCache || [];
        const validImg = targetSource ? metaCache.filter((img) => img.storagebox_type === targetSource) : [];
        if (validImg.length === 0) return null;
        const sizes = new Array(validImg.length).fill(null);
        let probeIndex = 0;
        for (let start = 0; start < validImg.length; start += Probe_Batch_Size) {
            if (signalTrap._isShuttingDown) {
                return null;
            }
            const end = Math.min(start + Probe_Batch_Size, validImg.length);
            await Promise.all(
                validImg.slice(start, end).map(async (img, offset) => {
                    await cerberus.breath(probeIndex++);
                    const absPath = await MiaoPluginMBT.FsQuery(img.path);
                    if (!absPath) return;
                    sizes[start + offset] = await ProbeImgSize(absPath, img);
                })
            );
        }
        let loopIndex = 0;
        for (let i = 0; i < validImg.length; i++) {
            const img = validImg[i];
            if (signalTrap._isShuttingDown) {
                return null;
            }

            await cerberus.breath(loopIndex++);

            const charName = img.CREName;
            const { key: elemKey, label: elemName } = await strategy.resolveElem(charName);
            const key = elemKey !== "unknown" && elemKey !== "multi" ? elemKey : unknown_GroupKey;
            const name = key === unknown_GroupKey ? "未知" : elemName;

            if (!elemGroups[key]) {
                elemGroups[key] = { key: key, name: name, count: 0, size: 0, chars: {}, banner: null };
            }

            const group = elemGroups[key];
            if (!group.chars[charName]) {
                group.chars[charName] = { name: charName, count: 0, size: 0, icon: null };
            }

            group.count++;
            group.chars[charName].count++;

            const s = sizes[i];
            if (s) {
                group.size += s;
                group.chars[charName].size += s;
                size += s;
            }
        }
        imgCount = validImg.length;

        const elemView = [];
        let sortedKeys = [];
        const currentKeys = Object.keys(elemGroups).filter((k) => k !== unknown_GroupKey);
        const sortStrategyKeys = strategy.getSortKeys(currentKeys);

        if (Array.isArray(sortStrategyKeys)) {
            sortedKeys = sortStrategyKeys.filter((k) => elemGroups[k]);
            currentKeys.forEach((k) => {
                if (!sortedKeys.includes(k)) sortedKeys.push(k);
            });
        } else {
            sortedKeys = currentKeys;
        }
        if (elemGroups[unknown_GroupKey]) sortedKeys.push(unknown_GroupKey);

        loopIndex = 0;
        for (const key of sortedKeys) {
            await cerberus.breath(loopIndex++);

            const group = elemGroups[key];
            group.banner = await strategy.resolveBanner(key);
            const charList = Object.values(group.chars).sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));

            const outputCharList = [];
            for (const char of charList) {
                const strategyIcon = await strategy.resolveIcon(char.name);
                let faceUrl = BtnFaceUrl;
                if (strategyIcon) {
                    if (strategyIcon.startsWith("http")) {
                        faceUrl = strategyIcon;
                    } else {
                        const normalized = strategyIcon.replace(/\\/g, "/");
                        faceUrl = normalized.startsWith("file://") ? normalized : `file://${normalized}`;
                    }
                }
                outputCharList.push({
                    name: char.name,
                    faceUrl: faceUrl,
                    imageCount: char.count,
                    sizeFormatted: await Ananke.measure(char.size, true)
                });
            }
            elemView.push({
                name: group.name,
                key: group.key,
                bannerUrl: group.banner,
                characters: outputCharList,
                elemImgCount: group.count,
                displaySize: await Ananke.measure(group.size, true)
            });
        }

        let gsHeaderBgUrl = null;
        if (gameKey === "gs") {
            const p = path.join(MiaoPluginMBT.Paths.Target.Miao_GSAliasDir, "common", "imgs", "banner.webp");
            gsHeaderBgUrl = `file://${p.replace(/\\/g, "/")}`;
        }

        let srBodyBgUrl = null;
        if (gameKey === "sr") {
            const p = path.join(MiaoPluginMBT.Paths.YzPath, "plugins", "miao-plugin", "resources", "common", "bg", "bg-sr.webp");
            srBodyBgUrl = `file://${p.replace(/\\/g, "/")}`;
        }

        const ViewProps = {
            games: [
                {
                    name: strategy.name,
                    key: gameKey,
                    imgCountDisplay: imgCount,
                    assetsSizeFormatted: await Ananke.measure(size, true),
                    haselemGrouping: true,
                    elements: elemView,
                    headerBgUrl: gsHeaderBgUrl,
                    bodyBgUrl: srBodyBgUrl
                }
            ],
            isArray: Array.isArray,
            currentRenderWidth: renderWidth
        };

        try {
            return await Morpheus.shot(`Map-${gameKey}`, {
                tplName: "tools/galleryrmap.html",
                data: ViewProps,
                width: renderWidth,
                logger: Hades,
                pageBoundingRect: { selector: "body" },
                Transparent_Background: true,
                MorpheusSignal: true
            });
        } catch (err) {
            Hades.E(`地图渲染失败 [${gameKey}]:`, err);
            return null;
        }
    }

    return { render };
}

export default { MapTile };