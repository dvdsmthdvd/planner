import { readFileSync } from 'node:fs';
import { fitGraduation } from '../graduation-fit.js';
import { interestsFor } from '../recommendations.js';

export const data = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
export const requirements = data.requirements.filter(row => row.type.startsWith('Undergraduate'));
const codes = new Set(requirements.map(row => row.code).filter(Boolean));
export const courses = new Map([...data.courses, ...data.companionCourses].filter(row => codes.has(row.code)).map(row => [row.code, row]));
export const history = new Map();
for (const row of data.offerings) history.set(row.code, [...(history.get(row.code) || []), row]);

export const ADPR = 'Advertising and Public Relations, B.S.J.';
export const IMC = 'Integrated Marketing Communications, B.S.';
export const JOURNALISM = 'Journalism, B.S.J.';
export const MDMS = 'Multidisciplinary Media Studies, B.A.';
export const labels = ['Fall 2027', 'Spring 2028', 'Fall 2028', 'Spring 2029', 'Fall 2029', 'Spring 2030', 'Fall 2030', 'Spring 2031'];
export const majors = data.programs.filter(row => row.type === 'Undergraduate major').map(row => row.name);

export const build = (input, slots, electives) => fitGraduation({ ...data, requirements, courses, history,
  start: 'Fall 2027', target: 'Spring 2031', limit: 9, totalLimit: 15, ...input }, slots, electives);
export const named = plan => plan.schedule.flatMap(term => term.entries.map(row => row.code));
export const termOf = (plan, code) => plan.schedule.findIndex(term => term.entries.some(row => row.code === code));
export const picks = plan => Object.fromEntries(plan.electiveOptions.map(choice => [choice.id, choice.code]));
export const all = majors.flatMap(major => interestsFor(major).map(([primary, info]) => ({ major, primary, info,
  name: `${major} · ${info.label}`, plan: build({ major, primary }) })));
