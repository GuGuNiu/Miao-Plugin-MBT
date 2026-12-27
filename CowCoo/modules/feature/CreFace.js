import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

let Zzz_Icon_Index = null;

const ZzzNameKey = (name) => String(name || "").toLowerCase().replace(/\s+/g, "");
const Waves_Index_TTL_Ms = 30000;
const Waves_File_Delimiter = "__";
const Waves_Image_Ext_Set = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const WavesNameKey = (name) => String(name || "").trim().replace(/\s+/g, "");

function Parse_Waves_File_Name(fileName) {
    const ext = path.extname(fileName).toLowerCase();
    if (!Waves_Image_Ext_Set.has(ext)) return null;
    const base = fileName.slice(0, -ext.length);
    const first = base.indexOf(Waves_File_Delimiter);
    if (first <= 0) return null;
    const second = base.indexOf(Waves_File_Delimiter, first + Waves_File_Delimiter.length);
    if (second <= first + Waves_File_Delimiter.length) return null;
    const id = base.slice(0, first).trim();
    const elem = base.slice(first + Waves_File_Delimiter.length, second).trim();
    const name = base.slice(second + Waves_File_Delimiter.length).trim();
    if (!id || !elem || !name) return null;
    return { id, elem, name, key: WavesNameKey(name) };
}

export function CreFace(ctx = {}) {
    const { MiaoPluginMBT, Nomos, Ananke, toFileUrl } = ctx;
    const ToFileUrl = typeof toFileUrl === "function" ? toFileUrl : (filePath) => pathToFileURL(filePath).href;
    const Waves_Dir = path.join(MiaoPluginMBT?.Paths?.OpsPath || "", "resources", "picture", "waves");
    const Waves_Avatars_Dir = path.join(Waves_Dir, "avatars");
    const Waves_Null_Btn_Path = path.join(MiaoPluginMBT?.Paths?.OpsPath || "", "resources", "picture", "null-btn.png");
    let Waves_Index = { byName: new Map(), byId: new Map(), mtimeMs: -1, checkedAt: 0 };

    async function ResolveFace(gameKey, CREName) {
        if (gameKey !== "gs" && gameKey !== "sr") return null;
        const baseDir = MiaoPluginMBT.Paths.Target[gameKey === "gs" ? "Miao_GSAliasDir" : "Miao_SRAliasDir"];
        const imgDir = path.join(baseDir, "..", "character", CREName, "imgs");
        const probe = async (p) => (await Ananke.Audit(p, false)) ? p : null;
        const validPath = await probe(path.join(imgDir, "face2.webp"))
            || await probe(path.join(imgDir, "face.webp"));
        return validPath ? ToFileUrl(validPath) : null;
    }

    async function EnsureZZZIconIndex() {
        if (Zzz_Icon_Index) return Zzz_Icon_Index;
        const dataDir = MiaoPluginMBT.Paths?.Target?.ZZZ_DataDir;
        const faceDir = MiaoPluginMBT.Paths?.Target?.ZZZ_FaceDir;
        if (!dataDir || !faceDir) return null;
        const index = new Map();
        try {
            const entries = await Ananke.readDir(dataDir);
            for (const entry of entries) {
                if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
                let data = null;
                try {
                    const raw = await Ananke.readFile(path.join(dataDir, entry.name), "utf-8");
                    data = raw ? JSON.parse(raw) : null;
                } catch {}
                if (!data) continue;
                const iconMatch = String(data.Icon || "").match(/\d+$/);
                if (!iconMatch) continue;
                const iconPath = path.join(faceDir, `IconRoleCircle${iconMatch[0]}.png`);
                const iconUrl = await Ananke.Audit(iconPath, false) ? ToFileUrl(iconPath) : null;
                for (const name of [data.Name, data.CodeName]) {
                    const key = ZzzNameKey(name);
                    if (!key || index.has(key)) continue;
                    index.set(key, iconUrl);
                }
            }
            Zzz_Icon_Index = index;
        } catch {}
        return Zzz_Icon_Index;
    }

    async function FindZZZIcon(charName) {
        const cleanName = String(charName || "").trim();
        if (!cleanName) return null;

        try {
            const context = await Nomos.getContext();
            if (!context.zIn) return null;

            const index = await EnsureZZZIconIndex();
            if (!index) return null;
            return index.get(ZzzNameKey(cleanName)) ?? null;
        } catch {}
        return null;
    }

    function Scan_Waves_Avatars(force = false) {
        const now = Date.now();
        if (!force && Waves_Index.checkedAt > 0 && now - Waves_Index.checkedAt < Waves_Index_TTL_Ms) return Waves_Index;
        Waves_Index.checkedAt = now;
        let dirStat = null;
        try {
            dirStat = fs.statSync(Waves_Avatars_Dir);
        } catch {
            return Waves_Index;
        }
        if (!force && dirStat.mtimeMs === Waves_Index.mtimeMs) return Waves_Index;

        let entries = [];
        try {
            entries = fs.readdirSync(Waves_Avatars_Dir, { withFileTypes: true });
        } catch {
            return Waves_Index;
        }

        const next = { byName: new Map(), byId: new Map(), mtimeMs: dirStat.mtimeMs, checkedAt: now };
        for (const entry of entries) {
            if (!entry.isFile()) continue;
            const parsed = Parse_Waves_File_Name(entry.name);
            if (!parsed) continue;
            const filePath = path.join(Waves_Avatars_Dir, entry.name);
            let fileStat = null;
            try {
                fileStat = fs.statSync(filePath);
            } catch {
                continue;
            }
            const record = { ...parsed, filePath, mtimeMs: fileStat.mtimeMs };
            const prevName = next.byName.get(record.key);
            if (!prevName || record.mtimeMs >= prevName.mtimeMs) next.byName.set(record.key, record);
            const prevId = next.byId.get(record.id);
            if (!prevId || record.mtimeMs >= prevId.mtimeMs) next.byId.set(record.id, record);
        }
        Waves_Index = next;
        return Waves_Index;
    }

    function Find_Waves_Role(charName) {
        const key = WavesNameKey(charName);
        if (!key) return null;
        return Scan_Waves_Avatars().byName.get(key) ?? null;
    }

    function ResolveWavesFace(charName) {
        const role = Find_Waves_Role(charName);
        if (role) return ToFileUrl(role.filePath);
        return fs.existsSync(Waves_Null_Btn_Path) ? ToFileUrl(Waves_Null_Btn_Path) : null;
    }

    function ResolveWavesElement(charName) {
        return Find_Waves_Role(charName)?.elem || null;
    }

    async function ResolveCREFace(gameKey, charName) {
        if (gameKey === "gs" || gameKey === "sr") return ResolveFace(gameKey, charName);
        if (gameKey === "zzz") return FindZZZIcon(charName);
        if (gameKey === "waves") return ResolveWavesFace(charName);
        return null;
    }

    return { ResolveFace, FindZZZIcon, ResolveWavesFace, ResolveWavesElement, ResolveCREFace };
}

export default { CreFace };
