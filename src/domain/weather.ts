import type { Estimate } from './types';

export const TRIPS_PER_TRUCK_PER_DAY = 6;
export const TARGET_TRUCKS = 6;
export const STANDBY_CENTS_PER_TRUCK_DAY = 95000;
/** The utility locate and dispatch need a day, so work cannot start before this. */
export const EARLIEST_START = '2026-12-17';
const STORM_RAIN_CHANCE = 50;
const DRY_RAIN_CHANCE = 30;

export interface ForecastDay {
  date: string;
  summary: string;
  rainChance: number;
}

/** Simulated forecast. No live weather service is involved. */
export function forecast(risk: boolean): ForecastDay[] {
  return [
    { date: '2026-12-16', summary: 'Clear', rainChance: 5 },
    { date: '2026-12-17', summary: risk ? 'Storms' : 'Sunny', rainChance: risk ? 70 : 10 },
    { date: '2026-12-18', summary: risk ? 'Clearing' : 'Partly cloudy', rainChance: risk ? 20 : 15 },
    { date: '2026-12-19', summary: 'Clear and dry', rainChance: 5 },
  ];
}

export const isStormDay = (date: string, risk: boolean): boolean =>
  forecast(risk).some((day) => day.date === date && day.rainChance >= STORM_RAIN_CHANCE);

export const workDaysFor = (loads: number, truckCount: number): number =>
  Math.max(1, Math.ceil(loads / (truckCount * TRIPS_PER_TRUCK_PER_DAY)));

/** The work days starting on `start`, skipping weekends after the first day. */
export function workDates(start: string, days: number): string[] {
  const dates = [start];
  const cursor = new Date(`${start}T12:00:00.000Z`);
  while (dates.length < days) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (cursor.getUTCDay() !== 0 && cursor.getUTCDay() !== 6) dates.push(cursor.toISOString().slice(0, 10));
  }
  return dates;
}

export const finishDate = (start: string, loads: number, truckCount: number): string =>
  workDates(start, workDaysFor(loads, truckCount)).at(-1)!;

/** The customer's "December 22" as a date in the demonstration's winter. */
export function dueDate(requestedBy: string): string {
  const year = requestedBy.startsWith('January') ? 2027 : 2026;
  return new Date(`${requestedBy}, ${year} 12:00:00 UTC`).toISOString().slice(0, 10);
}

export interface Recommendation {
  date: string;
  truckCount: number;
  workDays: number;
  finish: string;
  /** Workdays lost by waiting for dry ground. */
  delayDays: number;
  avoidedStandbyCents: number;
}

export function recommend(estimate: Estimate, risk: boolean): Recommendation {
  const truckCount = Math.min(TARGET_TRUCKS, workDaysFor(estimate.loads, 1));
  const open = forecast(risk).filter((day) => day.date >= EARLIEST_START);
  const date = (open.find((day) => day.rainChance < DRY_RAIN_CHANCE) ?? open.at(-1)!).date;
  const workDays = workDaysFor(estimate.loads, truckCount);
  const delayDays = open.findIndex((day) => day.date === date);
  return {
    date,
    truckCount,
    workDays,
    finish: workDates(date, workDays).at(-1)!,
    delayDays,
    avoidedStandbyCents: delayDays > 0 ? truckCount * STANDBY_CENTS_PER_TRUCK_DAY : 0,
  };
}
