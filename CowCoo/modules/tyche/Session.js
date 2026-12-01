const Default_Calendar_TTL_Ms = 86400000;
const Weekday_Index_Map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const Phase_Text_Map = { live: "交易中", pre: "盘前", post: "盘后", closed: "已收盘", weekend: "周末休市", holiday: "休市" };
const Formatter_Cache = new Map();

const Formatter_Of = (timeZone) => {
  const cached = Formatter_Cache.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short"
  });
  Formatter_Cache.set(timeZone, formatter);
  return formatter;
};

const Part_Picker = (partList) => (type) => partList.find((part) => part.type === type)?.value ?? "";

export function Local_Parts(timeZone, date = new Date()) {
  const partList = Formatter_Of(timeZone).formatToParts(date);
  const pick = Part_Picker(partList);
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  const hour = Number(pick("hour")) || 0;
  const minute = Number(pick("minute")) || 0;
  const second = Number(pick("second")) || 0;
  return {
    dateText: year + "-" + month + "-" + day,
    minutes: hour * 60 + minute,
    weekday: Weekday_Index_Map[pick("weekday")] ?? 0,
    timeText: String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0"),
    epochMs: date.getTime(),
    second,
    hour,
    minute
  };
}

export function Zone_Offset_Ms(timeZone, epochMs) {
  const partList = Formatter_Of(timeZone).formatToParts(new Date(epochMs));
  const pick = Part_Picker(partList);
  const asUTC = Date.UTC(Number(pick("year")), Number(pick("month")) - 1, Number(pick("day")), Number(pick("hour")), Number(pick("minute")), Number(pick("second")));
  return asUTC - epochMs;
}

export function Zoned_To_Epoch(timeZone, year, month, day, hour = 0, minute = 0, second = 0) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const firstOffset = Zone_Offset_Ms(timeZone, guess);
  const firstEpoch = guess - firstOffset;
  const secondOffset = Zone_Offset_Ms(timeZone, firstEpoch);
  return guess - secondOffset;
}

export function Minutes_Of(text) {
  const [hour, minute] = String(text || "0:0").split(":").map((part) => Number(part) || 0);
  return hour * 60 + minute;
}

export function Phase_Text_Of(phase) {
  return Phase_Text_Map[phase] ?? Phase_Text_Map.closed;
}

const Day_Shift = (dateText, offset) => {
  const base = new Date(dateText + "T00:00:00Z");
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
};

export class Session {
  constructor(options = {}) {
    const { Deck = null, fetchCalendar = null, ttlMs = Default_Calendar_TTL_Ms } = options;
    this._Deck = Deck;
    this._Fetch_Calendar = fetchCalendar;
    this._TTL = ttlMs;
    this._Calendar_Map = new Map();
  }

  async Ensure_Calendar(marketId, profile = {}) {
    const cached = this._Calendar_Map.get(marketId);
    if (cached && Date.now() - cached.fetchedAt < this._TTL) return cached;
    let dayList = [];
    let source = "cache";
    if (typeof this._Fetch_Calendar === "function") {
      const fetched = await this._Fetch_Calendar(marketId, profile);
      if (fetched?.ok && Array.isArray(fetched.dayList) && fetched.dayList.length > 0) {
        dayList = fetched.dayList;
        source = fetched.source ?? "upstream";
      }
    }
    if (dayList.length === 0 && this._Deck?.isReady) {
      const rowList = await this._Deck.Read_Calendar(marketId);
      dayList = rowList.map((row) => ({ tradingDate: row.trading_date, isOpen: !!row.is_open }));
      source = "db";
    }
    if (dayList.length === 0 && cached) return cached;
    const openSet = new Set();
    for (const day of dayList) {
      const tradingDate = day.tradingDate ?? day.trading_date;
      if (!tradingDate) continue;
      if (day.isOpen === false) continue;
      openSet.add(String(tradingDate).slice(0, 10));
    }
    const record = {
      daySet: openSet,
      sortedList: [...openSet].sort(),
      fetchedAt: Date.now(),
      source
    };
    this._Calendar_Map.set(marketId, record);
    if (source === "upstream" && dayList.length > 0 && this._Deck?.isReady) {
      await this._Deck.Upsert_Calendar(marketId, dayList.map((day) => ({ tradingDate: String(day.tradingDate ?? day.trading_date).slice(0, 10), isOpen: day.isOpen !== false })));
    }
    return record;
  }

  Latest_Open_Date(marketId, dateText) {
    const cached = this._Calendar_Map.get(marketId);
    if (cached && cached.sortedList.length > 0) {
      for (let index = cached.sortedList.length - 1; index >= 0; index -= 1) {
        const day = cached.sortedList[index];
        if (day <= dateText) return day;
      }
      return cached.sortedList[0];
    }
    let cursor = dateText;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const weekday = new Date(cursor + "T00:00:00Z").getUTCDay();
      if (weekday !== 0 && weekday !== 6) return cursor;
      cursor = Day_Shift(cursor, -1);
    }
    return cursor;
  }

  async Resolve(marketId, profile = {}, now = new Date()) {
    const timeZone = profile?.timeZone ?? "Asia/Shanghai";
    const local = Local_Parts(timeZone, now);
    await this.Ensure_Calendar(marketId, profile);
    const cached = this._Calendar_Map.get(marketId);
    const hasCalendar = !!cached && cached.sortedList.length > 0;
    const isWeekend = local.weekday === 0 || local.weekday === 6;
    const base = {
      market: marketId,
      dateText: local.dateText,
      timeText: local.timeText,
      hasCalendar,
      tradingDate: local.dateText
    };
    if (isWeekend) {
      return { ...base, phase: "weekend", phaseText: Phase_Text_Map.weekend, isOpen: false, tradingDate: this.Latest_Open_Date(marketId, local.dateText) };
    }
    const covered = hasCalendar && local.dateText <= cached.sortedList[cached.sortedList.length - 1];
    if (covered && !cached.daySet.has(local.dateText)) {
      return { ...base, phase: "holiday", phaseText: Phase_Text_Map.holiday, isOpen: false, tradingDate: this.Latest_Open_Date(marketId, local.dateText) };
    }
    const sessionList = Array.isArray(profile?.sessionList) ? profile.sessionList : [];
    const preList = Array.isArray(profile?.preList) ? profile.preList : [];
    const postList = Array.isArray(profile?.postList) ? profile.postList : [];
    for (const [startText, endText] of sessionList) {
      if (local.minutes >= Minutes_Of(startText) && local.minutes <= Minutes_Of(endText)) {
        return { ...base, phase: "live", phaseText: Phase_Text_Map.live, isOpen: true, tradingDate: local.dateText };
      }
    }
    for (const [startText, endText] of preList) {
      if (local.minutes >= Minutes_Of(startText) && local.minutes < Minutes_Of(endText)) {
        return { ...base, phase: "pre", phaseText: Phase_Text_Map.pre, isOpen: false, tradingDate: this.Latest_Open_Date(marketId, local.dateText) };
      }
    }
    for (const [startText, endText] of postList) {
      if (local.minutes >= Minutes_Of(startText) && local.minutes < Minutes_Of(endText)) {
        return { ...base, phase: "post", phaseText: Phase_Text_Map.post, isOpen: false, tradingDate: local.dateText };
      }
    }
    const firstStart = sessionList.length > 0 ? Minutes_Of(sessionList[0][0]) : 9 * 60 + 30;
    if (local.minutes < firstStart) {
      return { ...base, phase: "pre", phaseText: Phase_Text_Map.pre, isOpen: false, tradingDate: this.Latest_Open_Date(marketId, Day_Shift(local.dateText, -1)) };
    }
    return { ...base, phase: "closed", phaseText: Phase_Text_Map.closed, isOpen: false, tradingDate: local.dateText };
  }

  Reset() {
    this._Calendar_Map.clear();
  }
}

export { Phase_Text_Map, Default_Calendar_TTL_Ms };

export default { Session, Local_Parts, Zoned_To_Epoch, Phase_Text_Of };
