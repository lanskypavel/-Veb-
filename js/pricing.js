import { clampInt } from "./utils.js";

const HOLIDAYS_RU_FIXED = [
  // Формат: "MM-DD"
  "01-01", "01-02", "01-03", "01-04", "01-05", "01-06", "01-07", "01-08",
  "02-23",
  "03-08",
  "05-01",
  "05-09",
  "06-12",
  "11-04"
];

function toMmDd(d) {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}-${dd}`;
}

export function isWeekendOrHoliday(dateObj) {
  const day = dateObj.getDay(); // 0-6
  if (day === 0 || day === 6) return true;
  return HOLIDAYS_RU_FIXED.includes(toMmDd(dateObj));
}

export function parseTimeToMinutes(timeStr) {
  const [h, m] = String(timeStr || "").split(":").map((x) => Number.parseInt(x, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function minutesToTime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function addHoursToTime(timeStr, hours) {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return "";
  return minutesToTime(mins + Math.round(hours * 60));
}

export function computeCourseDurationHours(course) {
  const weeks = Number(course.total_length) || 0;
  const hoursPerWeek = Number(course.week_length) || 0;
  return weeks * hoursPerWeek;
}

export function computeLastLessonDate(startDate, totalWeeks) {
  const d = new Date(startDate);
  if (Number.isNaN(d.getTime())) return null;
  const weeks = Math.max(1, Number(totalWeeks) || 1);
  // Если занятия раз в неделю, то последнее — через (weeks-1) недель
  const last = new Date(d);
  last.setDate(last.getDate() + (weeks - 1) * 7);
  return last;
}

export function computeCoursePrice({ course, dateStart, timeStart, persons, options }) {
  const people = clampInt(persons, 1, 20, 1);
  const durationInHours = computeCourseDurationHours(course);

  const dateObj = new Date(dateStart);
  const weekendMultiplier = isWeekendOrHoliday(dateObj) ? 1.5 : 1;

  const tMin = parseTimeToMinutes(timeStart);
  const morningSurcharge = tMin !== null && tMin >= 9 * 60 && tMin < 12 * 60 ? 400 : 0;
  const eveningSurcharge = tMin !== null && tMin >= 18 * 60 && tMin < 20 * 60 ? 1000 : 0;

  const base =
    (Number(course.course_fee_per_hour) || 0) * durationInHours * weekendMultiplier +
    morningSurcharge +
    eveningSurcharge;

  let price = base * people;

  // Автоматические опции
  const today = new Date();
  const start = new Date(dateStart);
  const daysDiff = Math.floor((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  const earlyRegistration = daysDiff >= 30;
  const groupEnrollment = people >= 5;
  const intensiveCourse = (Number(course.week_length) || 0) >= 5;

  if (earlyRegistration) price *= 0.9;
  if (groupEnrollment) price *= 0.85;
  if (intensiveCourse) price *= 1.2;

  // Пользовательские опции
  const supplementary = Boolean(options?.supplementary);
  const personalized = Boolean(options?.personalized);
  const excursions = Boolean(options?.excursions);
  const assessment = Boolean(options?.assessment);
  const interactive = Boolean(options?.interactive);

  // Добавки
  if (supplementary) price += 2000 * people;
  if (personalized) price += 1500 * (Number(course.total_length) || 0);
  if (assessment) price += 300;

  // Множители
  if (excursions) price *= 1.25;
  if (interactive) price *= 1.5;

  const rounded = Math.round(price);

  return {
    durationInHours,
    weekendMultiplier,
    morningSurcharge,
    eveningSurcharge,
    price: rounded,
    flags: {
      earlyRegistration,
      groupEnrollment,
      intensiveCourse,
      supplementary,
      personalized,
      excursions,
      assessment,
      interactive
    }
  };
}
