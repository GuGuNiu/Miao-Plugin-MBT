import { Unseal_Text } from "../infra/Calypso.js";

const Avatar_Url_Max = 1024 * 1024;
const Avatar_Data_Reg = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i;
const Avatar_Cdn_Prefix = Unseal_Text(["YcZ4G-L-gN7wKZ", "f8HvwPWvjgtoF7", "KfM1N0J3xbrX5Q"]);
const Avatar_Cdn_Suffix = Unseal_Text(["cdbjAl", "bw3FA"]);

const Text_Of = (value) => String(value ?? "").trim();

const Num_Of = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
};

const Num_Or_Null = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

const Avatar_Url_Of = (value) => {
  const text = Text_Of(value);
  if (!text) return "";
  if (text.startsWith("//")) return "https:" + text;
  if (/^https?:\/\//i.test(text)) return text;
  if (text.length <= Avatar_Url_Max && Avatar_Data_Reg.test(text)) return text;
  return "";
};

const Avatar_Url_From_Id = (value) => {
  const id = Text_Of(value);
  return /^\d+$/.test(id) ? Avatar_Cdn_Prefix + id + Avatar_Cdn_Suffix : "";
};

const Profit_List_Of = (item = {}) => {
  const categories = Array.isArray(item?.profit?.categories) ? item.profit.categories : [];
  const rawList = Array.isArray(item?.profit) ? item.profit : Array.isArray(item?.profit?.series?.[0]?.data) ? item.profit.series[0].data : [];
  return rawList
    .map((row, index) => ({ name: Text_Of(row?.name) || Text_Of(categories[index]), y: Num_Or_Null(row?.y) }))
    .filter((row) => row.name && row.y !== null)
    .slice(0, 3);
};

const Normalize_Manager = (item = {}) => {
  const name = Text_Of(item?.name);
  const id = Text_Of(item?.id);
  if (!name) return null;
  return {
    id,
    name,
    avatarUrl: Avatar_Url_Of(item?.avatarUrl) || Avatar_Url_Of(item?.pic) || Avatar_Url_From_Id(id),
    star: Math.max(0, Math.min(5, Math.round(Number(item?.star) || 0))),
    workTime: Text_Of(item?.workTime),
    fundSize: Text_Of(item?.fundSize),
    profit: Profit_List_Of(item)
  };
};

const Normalize_Manager_List = (list = []) => (Array.isArray(list) ? list : []).map((item) => Normalize_Manager(item)).filter(Boolean).slice(0, 5);

const Last_Value = (list) => (Array.isArray(list) && list.length > 0 ? list[list.length - 1] : null);

const Normalize_Allocation = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  if (Array.isArray(raw.series)) {
    if (raw.series.length === 0) return null;
    const valueMap = Object.fromEntries(raw.series.map((item) => [Text_Of(item?.name), Last_Value(item?.data)]));
    return {
      stockPct: Num_Of(valueMap["股票占净比"]),
      bondPct: Num_Of(valueMap["债券占净比"]),
      cashPct: Num_Of(valueMap["现金占净比"]),
      netAsset: Num_Of(valueMap["净资产"])
    };
  }
  return { stockPct: Num_Of(raw.stockPct), bondPct: Num_Of(raw.bondPct), cashPct: Num_Of(raw.cashPct), netAsset: Num_Of(raw.netAsset) };
};

const Normalize_Performance = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const categories = (Array.isArray(raw.categories) ? raw.categories : []).map((item) => Text_Of(item)).filter(Boolean);
  if (categories.length === 0) return null;
  const data = (Array.isArray(raw.data) ? raw.data : []).map((item) => Num_Of(item));
  return { avr: Text_Of(raw.avr), categories, data: data.slice(0, categories.length) };
};

const Normalize_Scale_Trend = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const series = (Array.isArray(raw.series) ? raw.series : []).map((item) => ({ y: Num_Of(item?.y) }));
  if (series.length === 0) return null;
  const categories = (Array.isArray(raw.categories) ? raw.categories : []).map((item) => Text_Of(item));
  return { categories: categories.slice(0, series.length), series };
};

const Normalize_Ranks = (raw) =>
  (Array.isArray(raw) ? raw : [])
    .map((row) => ({
      title: Text_Of(row?.title),
      pct: Text_Of(row?.pct),
      rank: Num_Or_Null(row?.rank),
      total: Num_Or_Null(row?.total),
      quartile: Text_Of(row?.quartile)
    }))
    .filter((row) => row.title)
    .slice(0, 12);

const Normalize_Profile = (raw = {}, code = "") => {
  const source = raw && typeof raw === "object" ? raw : {};
  const managerList = Normalize_Manager_List(source.manager);
  const managerName = Text_Of(source.managerName) || (managerList[0]?.name ?? "");
  return {
    code: Text_Of(source.code) || Text_Of(code),
    name: Text_Of(source.name),
    type: Text_Of(source.type),
    company: Text_Of(source.company),
    managerName,
    sourceRate: Text_Of(source.sourceRate),
    rate: Text_Of(source.rate),
    return1m: Text_Of(source.return1m),
    return3m: Text_Of(source.return3m),
    return6m: Text_Of(source.return6m),
    return1y: Text_Of(source.return1y),
    sharesPosition: Num_Or_Null(source.sharesPosition),
    manager: managerList,
    performance: Normalize_Performance(source.performance),
    allocation: Normalize_Allocation(source.allocation),
    scaleTrend: Normalize_Scale_Trend(source.scaleTrend),
    ranks: Normalize_Ranks(source.ranks)
  };
};

const Has_Profile_Content = (profile = {}) => {
  const data = profile && typeof profile === "object" ? profile : {};
  return Boolean(Text_Of(data.name) || Text_Of(data.type) || Text_Of(data.company) || (Array.isArray(data.manager) && data.manager.length > 0) || (Array.isArray(data.performance?.categories) && data.performance.categories.length > 0));
};

export { Avatar_Url_Of, Avatar_Url_From_Id, Normalize_Manager_List, Normalize_Profile, Has_Profile_Content };
export default { Avatar_Url_Of, Avatar_Url_From_Id, Normalize_Manager_List, Normalize_Profile, Has_Profile_Content };
