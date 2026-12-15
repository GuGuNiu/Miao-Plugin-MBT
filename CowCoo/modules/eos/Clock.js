const Beijing_Formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
});

const Pick_Part = (parts, type) => {
  for (const part of parts) {
    if (part.type === type) return part.value;
  }
  return "";
};

export function Clock_Parts(moment = new Date()) {
  const date = moment instanceof Date ? moment : new Date(moment);
  const parts = Beijing_Formatter.formatToParts(date);
  return {
    year: Pick_Part(parts, "year"),
    month: Pick_Part(parts, "month"),
    day: Pick_Part(parts, "day"),
    hour: Pick_Part(parts, "hour"),
    minute: Pick_Part(parts, "minute"),
    second: Pick_Part(parts, "second")
  };
}

export function Clock_Date_Key(moment = new Date()) {
  const parts = Clock_Parts(moment);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function Clock_Stamp(moment = new Date()) {
  const parts = Clock_Parts(moment);
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function Clock_Minute_Count(moment = new Date()) {
  const parts = Clock_Parts(moment);
  return Number(parts.hour) * 60 + Number(parts.minute);
}

export function Clock_Date_Key_Before(days = 0, moment = new Date()) {
  const date = moment instanceof Date ? moment : new Date(moment);
  const offset = Math.max(0, Number(days) || 0);
  return Clock_Date_Key(new Date(date.getTime() - offset * 86400000));
}
