import type { Estimate } from './types';

export const TRIPS_PER_TRUCK_PER_DAY = 6;
export const TARGET_TRUCKS = 6;
export const STANDBY_CENTS_PER_TRUCK_DAY = 95000;

export interface ForecastDay {
  date: string;
  summary: string;
  rainChance: number;
}

/** Simulated forecast. No live weather service is involved. */
export function forecast(risk: boolean): ForecastDay[] {
  return [
    { date: '2026-12-16', summary: 'Clear', rainChance: 5 },
    {
      date: '2026-12-17',
      summary: risk ? 'Afternoon storms likely' : 'Sunny',
      rainChance: risk ? 70 : 10,
    },
    { date: '2026-12-18', summary: risk ? 'Saturated ground' : 'Partly cloudy', rainChance: risk ? 40 : 15 },
    { date: '2026-12-19', summary: 'Clear and dry', rainChance: 5 },
  ];
}

export interface Recommendation {
  date: string;
  truckCount: number;
  workDays: number;
  avoidedStandbyCents: number;
  reasoning: string;
}

export function recommend(estimate: Estimate, risk: boolean): Recommendation {
  const planned = Math.min(TARGET_TRUCKS, Math.max(1, Math.ceil(estimate.loads / TRIPS_PER_TRUCK_PER_DAY)));
  const truckCount = risk ? Math.max(1, Math.ceil(planned / 2)) : planned;
  const workDays = Math.ceil(estimate.loads / (truckCount * TRIPS_PER_TRUCK_PER_DAY));
  return {
    date: '2026-12-17',
    truckCount,
    workDays,
    avoidedStandbyCents: (planned - truckCount) * STANDBY_CENTS_PER_TRUCK_DAY,
    reasoning: risk
      ? `Storms are likely on the first work day. Start with ${truckCount} of ${planned} trucks and reassess ground conditions at midday, so fewer trucks sit on paid standby.`
      : `Dry conditions. ${truckCount} trucks move ${estimate.loads} loads in about ${workDays} day${workDays === 1 ? '' : 's'}.`,
  };
}
