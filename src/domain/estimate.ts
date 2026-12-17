import type { Difficulty, Equipment, Estimate, EstimateLine, Inspection, ScopeExtra } from './types';

/** Illustrative demonstration rates. None of these are verified production rates. */
export const RATES = {
  swell: 1.25,
  truckCapacityYd3: 12,
  laborSetupHours: 6,
  yd3PerLaborHour: 20,
  laborCentsPerHour: 7800,
  yd3PerMachineHour: 40,
  haulCentsPerLoad: 18500,
  disposalCentsPerLoad: 4500,
  erosionControlCentsPerFt: 210,
  mobilizationCents: 85000,
  contingency: 0.1,
} as const;

/** Which rate sheet a price came from. Change it whenever a rate above changes. */
export const PRICING_VERSION = 'demo-rates-2026-12';

export const DIFFICULTY: Record<Difficulty, { label: string; factor: number }> = {
  standard: { label: 'Standard access', factor: 1 },
  moderate: { label: 'Moderate slope or tight gate', factor: 1.15 },
  steep: { label: 'Steep grade or restricted access', factor: 1.3 },
};

export const LIMITS = { lengthFt: 5000, widthFt: 5000, depthFt: 40 } as const;

const round1 = (value: number) => Math.round(value * 10) / 10;

export function validateDimensions(inspection: Inspection): string | null {
  for (const key of ['lengthFt', 'widthFt', 'depthFt'] as const) {
    const value = inspection[key];
    const label = key.replace('Ft', '');
    if (!Number.isFinite(value) || value <= 0) return `Enter a ${label} greater than zero, in feet.`;
    if (value > LIMITS[key]) return `The ${label} cannot exceed ${LIMITS[key]} ft.`;
  }
  return null;
}

/** Deterministic: identical inputs always produce identical output. Money is in integer cents. */
export function computeEstimate(
  inspection: Inspection,
  equipment: Equipment[],
  extras: ScopeExtra[] = [],
  erosion = true,
): Estimate {
  const invalid = validateDimensions(inspection);
  if (invalid) throw new Error(invalid);

  const { lengthFt, widthFt, depthFt } = inspection;
  const factor = DIFFICULTY[inspection.difficulty].factor;
  const areaSqFt = round1(lengthFt * widthFt);
  const bankRaw = (lengthFt * widthFt * depthFt) / 27;
  const looseRaw = bankRaw * RATES.swell;
  // The small tolerance stops floating-point noise from adding a whole truckload.
  const loads = Math.max(1, Math.ceil(looseRaw / RATES.truckCapacityYd3 - 1e-9));
  const laborHours = round1((RATES.laborSetupHours + bankRaw / RATES.yd3PerLaborHour) * factor);
  const equipmentHours = round1(Math.max(4, (bankRaw / RATES.yd3PerMachineHour) * factor));

  const selected = equipment.filter((item) => inspection.equipmentIds.includes(item.id));
  const equipmentRate = selected.reduce((sum, item) => sum + item.hourlyRateCents, 0);
  const perimeterFt = erosion ? 2 * (lengthFt + widthFt) : 0;

  const direct: EstimateLine[] = [
    {
      key: 'labor',
      label: 'Crew labor',
      detail: `${laborHours} hours`,
      amountCents: Math.round(laborHours * RATES.laborCentsPerHour),
    },
    {
      key: 'equipment',
      label: 'Equipment',
      detail: `${equipmentHours} hours × ${selected.length} machine${selected.length === 1 ? '' : 's'}`,
      amountCents: Math.round(equipmentHours * equipmentRate),
    },
    {
      key: 'haul',
      label: 'Trucking',
      detail: `${loads} loads`,
      amountCents: loads * RATES.haulCentsPerLoad,
    },
    {
      key: 'materials',
      label: erosion ? 'Disposal and erosion control' : 'Disposal',
      detail: erosion ? `${loads} dump fees, ${round1(perimeterFt)} ft of silt fence` : `${loads} dump fees`,
      amountCents: loads * RATES.disposalCentsPerLoad + Math.round(perimeterFt * RATES.erosionControlCentsPerFt),
    },
    {
      key: 'mobilization',
      label: 'Mobilization',
      detail: 'Delivery and setup',
      amountCents: RATES.mobilizationCents,
    },
    ...extras
      .filter((item) => item.amountCents > 0)
      .map<EstimateLine>((item) => ({
        key: 'extra',
        label: 'Added scope',
        detail: item.line,
        amountCents: item.amountCents,
      })),
  ];
  const directCents = direct.reduce((sum, line) => sum + line.amountCents, 0);
  const contingencyCents = Math.round(directCents * RATES.contingency);
  const lines: EstimateLine[] = [
    ...direct,
    {
      key: 'contingency',
      label: 'Contingency',
      detail: `${Math.round(RATES.contingency * 100)}% of direct cost, a demonstration assumption`,
      amountCents: contingencyCents,
    },
  ];

  return {
    areaSqFt,
    bankYd3: round1(bankRaw),
    looseYd3: round1(looseRaw),
    loads,
    truckCapacityYd3: RATES.truckCapacityYd3,
    pricingVersion: PRICING_VERSION,
    laborHours,
    equipmentHours,
    lines,
    totalCents: directCents + contingencyCents,
  };
}
