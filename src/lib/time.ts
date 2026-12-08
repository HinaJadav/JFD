export const TIME_ZONE = process.env.APP_TIME_ZONE || "Asia/Kolkata";

/** YYYY-MM-DD for a date in the app's time zone. */
export function dayKey(d: Date | string = new Date(), timeZone = TIME_ZONE): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
