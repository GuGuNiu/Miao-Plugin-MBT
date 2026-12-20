const Time_Zone = "Asia/Shanghai";

const Local_Parts = (date = new Date(), timeZone = Time_Zone) => {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short", hour12: false });
  const partMap = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(partMap.weekday);
  return {
    dateText: `${partMap.year}-${partMap.month}-${partMap.day}`,
    timeText: `${partMap.hour}:${partMap.minute}`,
    clockText: `${partMap.hour}:${partMap.minute}:${partMap.second}`,
    weekday: weekday < 0 ? 0 : weekday,
    minutes: Number(partMap.hour) * 60 + Number(partMap.minute)
  };
};

const Is_Trading_Day = (date = new Date(), timeZone = Time_Zone) => {
  const parts = Local_Parts(date, timeZone);
  return parts.weekday >= 1 && parts.weekday <= 5;
};

const Is_Trading_Time = (date = new Date(), timeZone = Time_Zone) => {
  if (!Is_Trading_Day(date, timeZone)) return false;
  const minutes = Local_Parts(date, timeZone).minutes;
  return (minutes >= 570 && minutes <= 690) || (minutes >= 780 && minutes <= 900);
};

const Is_Disclosure_Window = (date = new Date(), startText = "20:00", minutes = 240, timeZone = Time_Zone) => {
  if (!Is_Trading_Day(date, timeZone)) return false;
  const parts = Local_Parts(date, timeZone);
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(startText ?? ""));
  const startMinutes = match ? Number(match[1]) * 60 + Number(match[2]) : 1200;
  return parts.minutes >= startMinutes && parts.minutes <= startMinutes + Math.max(0, Number(minutes) || 0);
};

const Day_Shift = (dateText = "", days = 0) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText ?? ""));
  if (!match) return "";
  const base = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  base.setUTCDate(base.getUTCDate() + Number(days) || 0);
  return base.toISOString().slice(0, 10);
};

const Date_Range_Text = (days = 93, now = new Date()) => {
  const today = Local_Parts(now).dateText;
  return { startDate: Day_Shift(today, -Math.max(1, Number(days) || 1)), endDate: today };
};

const Cache_Fresh = (row = null, now = Date.now()) => Boolean(row && Number(row.expires_at ?? 0) > now);

export { Time_Zone, Local_Parts, Is_Trading_Day, Is_Trading_Time, Is_Disclosure_Window, Day_Shift, Date_Range_Text, Cache_Fresh };
export default { Local_Parts, Is_Trading_Time, Is_Disclosure_Window, Date_Range_Text, Cache_Fresh };
