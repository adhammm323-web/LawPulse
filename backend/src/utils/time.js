/* Time-zone helpers. All instants are stored in UTC; lawyer availability ("Sunday 10:00-16:00")
   and "today" are interpreted in env.APP_TIMEZONE (Africa/Cairo by default, DST-aware). */
"use strict";

const env = require("../config/environment");

const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatters = new Map();

function formatter(tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", weekday: "short",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }));
  }
  return formatters.get(tz);
}

/** Wall-clock parts of an instant in a time zone. */
function zonedParts(date, tz = env.APP_TIMEZONE) {
  const p = Object.fromEntries(formatter(tz).formatToParts(date).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year), month: Number(p.month), day: Number(p.day),
    hour: Number(p.hour), minute: Number(p.minute), second: Number(p.second),
    weekday: WEEKDAYS[p.weekday],
    minutesOfDay: Number(p.hour) * 60 + Number(p.minute),
    dateKey: `${p.year}-${p.month}-${p.day}`,
  };
}

/** Offset (ms) of the zone from UTC at that instant. */
function offsetMs(date, tz) {
  const p = zonedParts(date, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000;
}

/** UTC instant of local midnight of the day that contains `date`, in the zone. */
function startOfZonedDay(date = new Date(), tz = env.APP_TIMEZONE) {
  const p = zonedParts(date, tz);
  const guess = new Date(Date.UTC(p.year, p.month - 1, p.day));
  // Two passes handle the rare case where the offset changes during that day.
  let result = new Date(guess.getTime() - offsetMs(guess, tz));
  result = new Date(guess.getTime() - offsetMs(result, tz));
  return result;
}

/** Local calendar date of an instant, as a value for a DATE column (and "YYYY-MM-DD" for output). */
function zonedDateOnly(date, tz = env.APP_TIMEZONE) {
  const p = zonedParts(date, tz);
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}
const dateOnlyString = (d) => (d ? d.toISOString().slice(0, 10) : null);

const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60000);
const addDays = (date, days) => new Date(date.getTime() + days * 86400000);

/** "HH:MM" <-> minutes since midnight; MySQL TIME columns come back as 1970-01-01THH:MM:00Z. */
const hhmmToMinutes = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const minutesToHhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const timeColumnToMinutes = (d) => d.getUTCHours() * 60 + d.getUTCMinutes();
const minutesToTimeColumn = (m) => new Date(Date.UTC(1970, 0, 1, Math.floor(m / 60), m % 60));

module.exports = {
  zonedParts, startOfZonedDay, zonedDateOnly, dateOnlyString, addMinutes, addDays,
  hhmmToMinutes, minutesToHhmm, timeColumnToMinutes, minutesToTimeColumn,
};
