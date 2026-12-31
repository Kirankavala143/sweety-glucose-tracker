export const SLOTS = {
  fasting: "Morning (fasting)",
  breakfast: "After breakfast",
  lunch: "After lunch",
  dinner: "After dinner",
};
export function today(timezone = "Asia/Kolkata") {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}
export function isDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "0001-01-01"
  )
    return false;
  const d = new Date(value + "T00:00:00Z");
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === value;
}
export function validateReading(body = {}, current = today()) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    return "Please provide reading details.";
  const { date, slot, value } = body;
  if (!isDate(date)) return "Please select a valid date.";
  if (date > current) return "Date cannot be in the future.";
  if (typeof slot !== "string" || !Object.hasOwn(SLOTS, slot))
    return "Please select a valid time slot.";
  if (value === undefined || value === null || value === "")
    return "Please enter a glucose value.";
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 40 ||
    value > 600
  )
    return "Value must be a whole number between 40 and 600 mg/dl.";
  return null;
}
export function reportRange(date, period) {
  if (period === "daily") return [date, date];
  if (period === "mtd") return [date.slice(0, 7) + "-01", date];
  if (period === "monthly") {
    const end = new Date(date + "T00:00:00Z");
    end.setUTCDate(0);
    const last = end.toISOString().slice(0, 10);
    return [last.slice(0, 7) + "-01", last];
  }
  throw new Error("Invalid report period");
}
