/**
 * The simulated request reader. Fixed patterns pull facts out of the email text and keep the
 * exact words each one came from, so a person can check it. No language model is involved.
 */
export interface Finding {
  field: 'length' | 'width' | 'depth' | 'date' | 'instruction';
  label: string;
  value: string;
  quote: string;
}

const AREA = /(\d+)\s*(?:ft|feet|')?\s*(?:by|x)\s*(\d+)\s*(?:ft|feet|')?/i;
const DEPTH =
  /(\d+)\s*(?:ft|feet|foot|')\s*(?:deep|down|of cut)|(?:cut|depth of|down)\s*(?:about\s*)?(\d+)\s*(?:ft|feet|foot|')/i;
const DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\b/;
const INSTRUCTION = /^(please\s+)?(keep|call|coordinate|haul|avoid|do not|protect|stay)\b/i;

export function findings(body: string): Finding[] {
  const found: Finding[] = [];
  const area = AREA.exec(body);
  if (area) {
    found.push({ field: 'length', label: 'Length', value: `${area[1]} ft`, quote: area[0].trim() });
    found.push({ field: 'width', label: 'Width', value: `${area[2]} ft`, quote: area[0].trim() });
  }
  const depth = DEPTH.exec(body);
  if (depth)
    found.push({ field: 'depth', label: 'Depth', value: `${depth[1] ?? depth[2]} ft`, quote: depth[0].trim() });
  const date = DATE.exec(body);
  if (date) found.push({ field: 'date', label: 'Needed by', value: date[0], quote: date[0] });
  for (const sentence of body.split(/(?<=[.!?])\s+/)) {
    const text = sentence.trim();
    if (INSTRUCTION.test(text)) {
      found.push({ field: 'instruction', label: 'Site instruction', value: text, quote: text });
    }
  }
  return found;
}

const GAP_CHECKS: { gap: string; question: string; missing: (body: string) => boolean }[] = [
  {
    gap: 'Soil report',
    question: 'Do you have a soil or geotechnical report for the site?',
    missing: (body) => !/soil|geotech/i.test(body),
  },
  {
    gap: 'Utility locate confirmation',
    question: 'Has a utility locate been requested? If so, what is the ticket number?',
    missing: (body) => !/locate|811/i.test(body),
  },
  {
    gap: 'Gate width at the access point',
    question: 'How wide is the gate or entrance our equipment will use?',
    missing: (body) => /gate|entrance/i.test(body) && !/(gate|entrance)[^.]*\b\d+\s*(ft|feet|')/i.test(body),
  },
  {
    gap: 'Engineering drawings',
    question: 'Can you send the engineering drawings for the excavation?',
    missing: (body) =>
      /civil engineer|outfall|pond|basin|swale/i.test(body) && !/drawings? (are )?attached/i.test(body),
  },
];

export const gapsIn = (body: string): string[] =>
  GAP_CHECKS.filter((check) => check.missing(body)).map((check) => check.gap);

export function draftReply(contact: string, subject: string, gaps: string[]): string {
  const questions = GAP_CHECKS.filter((check) => gaps.includes(check.gap)).map((check) => `- ${check.question}`);
  return [
    `Hi ${contact.split(' ')[0]},`,
    `Thanks for the request (${subject}). Before we price it, could you confirm:`,
    questions.join('\n'),
    'Ridgecrest Grading & Sitework',
  ].join('\n\n');
}
