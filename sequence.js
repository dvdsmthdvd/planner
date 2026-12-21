import { orderedTerm } from './planning.js';

// Courses that build toward each capstone, most relevant first.
// These are planning judgments based on prerequisites and course topics, not catalog rules.
export const capstoneSkills = {
  'JRL 487S': ['JRL 386S', 'JRL 335S', 'JRL 235S', 'JRL 237S', 'JRL 380S', 'JRL 238S', 'JRL 325S'],
  'JRL 467S': ['JRL 386S', 'JRL 335S', 'JRL 235S', 'JRL 318S', 'JRL 380S', 'JRL 238S'],
  'JRL 431S': ['MDIA 340S', 'MDIA 320S', 'JRL 420S', 'JRL 426S', 'JRL 341S', 'JRL 321S', 'JRL 318S', 'JRL 319S', 'JRL 335S', 'JRL 235S', 'JRL 237S', 'JRL 240S', 'JRL 230S', 'JRL 458'],
  'JRL 459S': ['JRL 318S', 'JRL 420S', 'JRL 426S', 'JRL 319S', 'JRL 341S', 'JRL 335S', 'JRL 230S'],
  'JRL 440S': ['MDIA 340S', 'MDIA 320S', 'JRL 386S', 'JRL 325S', 'JRL 335S', 'JRL 318S', 'JRL 235S', 'JRL 230S', 'JRL 240S'],
  'JRL 484S': ['JRL 380S', 'JRL 235S', 'JRL 435S', 'MDIA 340S', 'JRL 487S', 'JRL 448S', 'JRL 325S', 'JRL 330S'],
  'ADPR 457S': ['ADPR 421S', 'ADV 315S', 'PR 324S', 'ADV 403', 'ADPR 439', 'ADPR 450', 'ADV 309', 'MDIA 340S', 'PR 410', 'ADPR 319S'],
  'ADPR 459S': ['ADPR 421S', 'ADV 315S', 'PR 324S', 'ADV 403', 'ADPR 439', 'ADPR 450', 'ADV 309', 'MDIA 340S', 'PR 410', 'ADPR 319S'],
  'IMC 459': ['ADPR 421S', 'ADV 403', 'MDIA 438', 'ADPR 439', 'ADPR 450', 'PR 410'],
};

const series = [
  ['JRL 235S', 'JRL 237S'],
  ['PR 436', 'PR 437', 'PR 438'], ['PR 431', 'PR 432', 'PR 433'], ['JRL 432', 'JRL 433', 'JRL 434'],
  ['JRL 450', 'JRL 452', 'JRL 454'], ['ADV 309', 'ADV 409', 'ADV 419'], ['PR 301', 'PR 401', 'PR 410'],
];

// Gateway courses open the rest of the major, so they belong in the first three terms.
const gateways = new Set(['MDIA 215S', 'ADPR 215', 'IMC 215', 'MDIA 225S']);

// Video editing belongs near the video courses that use it, no earlier than sophomore spring in a four-year plan.
const videoSkills = new Set(['JRL 235S', 'JRL 237S']);

const level = code => Math.floor(Number(code.match(/\d{3}/)[0]) / 100) * 100;

export function upperDivisionStart(termCount) {
  return Math.ceil(termCount / 2);
}

// Improve a feasible schedule without breaking it. `valid` must check every hard rule.
export function buildTowardCapstone({ placement, terms, credits, termLimit, valid, capstone, capstoneTerm, skills, minors, dependencies }) {
  const regular = terms.filter(label => !label.startsWith('Summer'));
  const index = new Map(terms.map(label => [label, label.startsWith('Summer') ?
    regular.filter(item => orderedTerm(item) < orderedTerm(label)).length - .5 : regular.indexOf(label)]));
  const upper = upperDivisionStart(regular.length);
  const finish = index.get(capstoneTerm) ?? regular.length - 1;
  const rank = new Map(skills.map((code, position) => [code, position]));
  const at = (plan, code) => index.get(plan.get(code));

  function cost(plan) {
    let total = 0;
    const loads = new Map();
    const minorLoads = new Map();
    let leadIn = false;
    for (const [code, label] of plan) {
      const term = index.get(label);
      loads.set(label, (loads.get(label) || 0) + credits(code));
      if (minors.has(code)) minorLoads.set(label, (minorLoads.get(label) || 0) + 1);
      if (code === capstone) continue;
      if (videoSkills.has(code)) total += Math.max(0, upper - 1 - term) * 15;
      if (level(code) >= 300) total += Math.max(0, upper - term) * 10;
      if (level(code) >= 400) total += Math.max(0, upper + 1 - term) * 3;
      if (rank.has(code)) {
        const weight = rank.get(code) < 4 ? 3 : 1.5;
        const distance = finish - term;
        total += weight * (Math.max(0, distance - 3) * 4 + Math.max(0, distance - 1) * .7) + (distance < 1 ? weight * 5 : 0);
        if (rank.get(code) < 6 && distance === 1) leadIn = true;
      } else if (gateways.has(code)) total += Math.max(0, term - (code === 'MDIA 225S' ? 2 : 1)) * 14 + (code === 'MDIA 225S' ? Math.abs(term - 2) : term);
      else if (level(code) === 100) total += term * 4;
      else if (level(code) === 200) total += term < upper ? Math.abs(term - 1) : 6 * (term - upper + 1);
    }
    if (skills.some(code => plan.has(code)) && !leadIn) total += 25;
    for (const count of minorLoads.values()) total += (count - 1) * 25;
    for (const half of [regular.slice(0, upper), regular.slice(upper)]) {
      const values = half.map(label => loads.get(label) || 0);
      const mean = values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
      total += values.reduce((sum, value) => sum + (value - mean) ** 2, 0) * .15;
    }
    for (const group of series) for (let first = 0; first < group.length; first++) for (let next = first + 1; next < group.length; next++) {
      if (!plan.has(group[first]) || !plan.has(group[next])) continue;
      const gap = at(plan, group[next]) - at(plan, group[first]);
      total += gap === 0 ? 10 : gap < 0 ? 16 : 0;
    }
    for (const [code, needed] of dependencies) if (plan.has(code) && plan.has(needed)) total += Math.max(0, at(plan, code) - at(plan, needed) - 3) * 3;
    return total;
  }

  function fits(plan) {
    const loads = new Map();
    for (const [code, label] of plan) loads.set(label, (loads.get(label) || 0) + credits(code));
    return [...loads].every(([label, amount]) => amount <= termLimit(label)) && valid(plan);
  }

  let current = new Map(placement);
  let best = cost(current);
  // Paired courses move together.
  const units = [];
  const paired = plan => plan.has('JRL 235S') && plan.has('JRL 335S') && plan.get('JRL 235S') === plan.get('JRL 335S');
  for (const code of current.keys()) if (code !== capstone && !(code === 'JRL 235S' && paired(current))) units.push(code === 'JRL 335S' && paired(current) ? [code, 'JRL 235S'] : [code]);
  for (let round = 0; round < 80; round++) {
    const options = [];
    const consider = changes => {
      const plan = new Map(current);
      for (const [codes, label] of changes) for (const code of codes) plan.set(code, label);
      const value = cost(plan);
      if (value < best - .001) options.push([value, plan]);
    };
    for (const [position, unit] of units.entries()) {
      const from = current.get(unit[0]);
      for (const label of terms) if (label !== from) consider([[unit, label]]);
      for (const other of units.slice(position + 1)) if (current.get(other[0]) !== from) consider([[unit, current.get(other[0])], [other, from]]);
    }
    const next = options.sort((a, b) => a[0] - b[0]).find(([, plan]) => fits(plan));
    if (!next) break;
    [best, current] = next;
  }
  return current;
}
