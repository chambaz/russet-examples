export function seconds(clock: string) {
  const [h, m, s = 0] = clock.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

// Midnight in New York on this service day is 05:00 UTC. GTFS hours can exceed 23.
export function calendar({train,line,depart,arrive}: { train: number; line: string; depart: number; arrive: number }) {
  const stamp = (offset: number) => new Date(Date.UTC(2026, 11, 16, 5, 0, offset))
    .toISOString().replace(/[-:]/g, "").replace(".000", "");
  const start = stamp(depart);
  // Calendar lines fold after at most 75 octets, including the continuation space.
  function fold(line: string) {
    let text = "", size = 0;
    const encoder = new TextEncoder();
    for (const char of line) {
      const bytes = encoder.encode(char).length;
      if (size + bytes > 75) {
        text += "\r\n ";
        size = 1;
      }
      text += char;
      size += bytes;
    }
    return text;
  }
  const event = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dayline//NYC//EN", "BEGIN:VEVENT",
    `UID:${train}-${location.pathname.split("/").slice(-3,-1).join("-")}-${start}@dayline.example`,
    `DTSTAMP:${stamp(0)}`, `DTSTART:${start}`, `DTEND:${stamp(arrive)}`,
    `SUMMARY:Dayline - ${line} train`,
    `DESCRIPTION:${document.title.split(" / Dayline")[0].replace(/([\\;,])/g, "\\$1")}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([event], {type: "text/calendar;charset=utf-8"}));
  link.download = `dayline-${train}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export type Stop = [id: number, name: string, arrival: string, departure: string, lat: number, lon: number]

export function trace(calls: Stop[]) {
  // Adjust longitude for the latitude of New York, then center the line in the map.
  const xs = calls.map(([, , , , , lon]) => lon * Math.cos(40.75 * Math.PI / 180));
  const ys = calls.map(([, , , , lat]) => -lat);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs) - left, height = Math.max(...ys) - top;
  const scale = Math.min(290 / width, 365 / height);
  return xs.map((x, i) => ({
    x: 170 + (x - left - width / 2) * scale,
    y: 210 + (ys[i] - top - height / 2) * scale,
  }));
}
