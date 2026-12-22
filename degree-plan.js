import { applyCompleted } from './completed-credit.js';
import { orderedTerm } from './planning.js';

const BSJ = ['Journalism, B.S.J.', 'Advertising and Public Relations, B.S.J.', 'Sports and Adventure Media, B.S.J.'];
const IMC = 'Integrated Marketing Communications, B.S.';
const MDMS = 'Multidisciplinary Media Studies, B.A.';
const SPORTS = 'Sports and Adventure Media, B.S.J.';

export const upcomingPrerequisites = {
  'MDIA 340S': { code: 'JRL 235S', alternatives: ['JRL 315S'], label: 'JRL 235S or JRL 315S before MDIA 340S', status: 'Planned prerequisite. Effective term pending.' },
  'JRL 318S': { code: 'MDIA 225S', label: 'MDIA 225S before JRL 318S', status: 'Planned prerequisite. Effective term pending.' },
  'JRL 319S': { code: 'MDIA 225S', label: 'MDIA 225S before JRL 319S', status: 'Planned prerequisite. Effective term pending.' },
  'JRL 420S': { code: 'JRL 335S', label: 'JRL 335S (Video and Audio News Writing) before JRL 420S', status: 'Planned prerequisite. Effective term pending.' },
  'JRL 426S': { code: 'JRL 335S', label: 'JRL 335S (Video and Audio News Writing) before JRL 426S', status: 'Planned prerequisite. Effective term pending.' },
};

// Courses whose published rule already names JRL 235S. JRL 315S is a planned alternative.
const plannedAlternatives = {
  'JRL 380S': 'JRL 235S or JRL 315S before or in the same term as JRL 380S (JRL 488 also counts)',
  'JRL 386S': 'JRL 235S or JRL 315S before JRL 386S (JRL 488 also counts)',
};

export const upcomingCodes = code => upcomingPrerequisites[code] ? [upcomingPrerequisites[code].code, ...(upcomingPrerequisites[code].alternatives || [])] : [];

export function plannedPrerequisiteText(code) {
  if (plannedAlternatives[code]) return `${plannedAlternatives[code]}. Planned prerequisite. Effective term pending.`;
  const change = upcomingPrerequisites[code];
  return change ? `${change.label}. ${change.status}` : '';
}

const GEF = [
  ['gef1a', 'GEF 1 · Composition and Rhetoric, first slot (ENGL 101)', 3, 0],
  ['gef1b', 'GEF 1 · Composition and Rhetoric, second slot (ENGL 102)', 3, 2],
  ['gef2a', 'GEF 2 · Science and Technology', 4, 1],
  ['gef3', 'GEF 3 · Mathematics and Quantitative Reasoning', 3, 1],
  ['gef5', 'GEF 5 · Human Inquiry and the Past', 3, 2],
  ['gef6', 'GEF 6 · The Arts and Creativity', 3, 3],
  ['gef7', 'GEF 7 · Global Studies and Diversity', 3, 3],
];

const COMMON_BSJ = [
  ['statistics', 'STAT 111 or STAT 211 · Statistics · also applies to GEF 3', 3, 1, ['STAT 111', 'STAT 211']],
  ['economics', 'ECON 200 · Economics', 3, 2, ['ECON 200']],
  ['marketing', 'BCOR 350 · Principles of Marketing', 3, 4, ['BCOR 350']],
  ['literature', 'English literature or creative writing', 3, 1],
  ['language', 'Foreign language or approved study abroad', 3, 0],
];

const BSJ_CONTEXT = [
  ['government', 'POLS 102 · American government', 3, 2, ['POLS 102']],
  ['history', 'HIST 153 · American history · also applies to GEF 5', 3, 2, ['HIST 153']],
  ['social-intro', 'PSYC 101, SOC 101, or ANTH 105 · Introductory social science', 3, 0, ['PSYC 101', 'SOC 101', 'ANTH 105']],
];

const SPORTS_CONTEXT = [
  ['social-intro', 'PSYC 101 or SOC 101 · Introductory social science', 3, 0, ['PSYC 101', 'SOC 101']],
  ['social-psych', 'PSYC 251 or SOC 320 · Social psychology', 3, 2, ['PSYC 251', 'SOC 320'], 'Finish introductory psychology or sociology first. Confirm the prerequisite for your chosen option.'],
  ['sport-society', 'SEP 371 · Sport in American Society', 3, 3, ['SEP 371']],
];

const FOCUS = [0, 1, 2].map(index => [`gef8-${index + 1}`, `GEF 8 · Focus, slot ${index + 1}`, 3, index + 1]);

export function courseCredits(course) {
  if (course.code === 'MDIA 191' || course.code === 'IMC 191') return 2;
  return Number(String(course.credits).match(/^\d+/)?.[0]) || 1;
}

export function degreeSlots(major, minor, namedCodes) {
  const isBSJ = BSJ.includes(major);
  const isSports = major === SPORTS;
  const focusByMinor = major === MDMS && minor && minor !== 'outside-reed';
  const gen = GEF.filter(([id]) => !(isBSJ && (id === 'gef3' || (!isSports && id === 'gef5'))));
  if (major === IMC) {
    gen.splice(2, 1, ['gef2a', 'GEF 2 · Science and Technology, first slot', 3, 1], ['gef2b', 'GEF 2 · Science and Technology, second slot', 3, 2]);
  }
  if (major === MDMS && !focusByMinor) gen.push(...FOCUS);
  // The four-credit science slot fits best in the first term. Starting it later can push another GEF into junior year.
  for (const [index, slot] of gen.entries()) if (slot[0] === 'gef2a') gen[index] = [slot[0], slot[1], slot[2], 0];
  const context = isBSJ ? [...COMMON_BSJ, ...(isSports ? SPORTS_CONTEXT : BSJ_CONTEXT)] : [];
  const minorSlots = (isBSJ && minor !== 'Sport Communication') || minor === 'outside-reed' ? Array.from({ length: 5 }, (_, index) =>
    [`minor-${index + 1}`, `Outside-Reed minor, slot ${index + 1}`, 3, index + 2]) : [];
  const entries = [['General education', gen], ['Required supporting coursework', context], ['Minor', minorSlots]];
  return entries.flatMap(([category, slots]) => slots.map(([id, title, credits, offset, overlap = [], guidance = '']) => ({
    id, title, credits, offset, category, guidance, overlap, alsoCoveredBy: overlap.find(code => namedCodes.has(code)) || '',
  })));
}

function calendar(start, summer, through) {
  const [season, first] = start.split(' ');
  const required = ['Spring', ...(summer || season === 'Summer' ? ['Summer'] : []), 'Fall'];
  const labels = [];
  const end = Number(through?.split(' ')[1]) || Number(first) + 4;
  for (let year = Number(first); year <= end; year++) {
    for (const term of required) {
      if (!summer && term === 'Summer' && year !== Number(first)) continue;
      const label = `${term} ${year}`;
      if (orderedTerm(label) >= orderedTerm(start) && (!through || orderedTerm(label) <= orderedTerm(through))) labels.push(label);
    }
  }
  return labels;
}

export function fullDegreePlan({ advice, recommendation, courses, completedSlots = {}, earnedElectives = 0 }) {
  const { major, start, target, summer, totalLimit = 15 } = advice;
  const limit = Number(totalLimit);
  const namedEntries = recommendation.schedule.flatMap(term => term.entries);
  const namedCodes = new Set([...namedEntries.map(entry => entry.code), ...recommendation.completed, ...recommendation.review.map(entry => entry.code)]);
  const slots = degreeSlots(major, recommendation.minor, namedCodes);
  const applied = applyCompleted({ completed: advice.completed, slots, courses, credits: courseCredits,
    named: new Set(recommendation.completed), scheduled: new Set([...namedEntries, ...recommendation.review].map(entry => entry.code)) });
  const terms = calendar(start, summer, target).map(label => ({ label, entries: [], slots: [], credits: 0 }));
  const indexed = new Map(terms.map(term => [term.label, term]));
  for (const named of recommendation.schedule) {
    const term = indexed.get(named.label);
    if (!term) throw new Error('A recommended course exceeded the selected graduation deadline.');
    term.entries.push(...named.entries);
    term.credits += named.credits;
  }
  const regular = terms.filter(term => !term.label.startsWith('Summer'));
  const cutoffIndex = terms.findLastIndex(term => orderedTerm(term.label) <= orderedTerm(target));
  const termCap = term => term.label.startsWith('Summer') ? Math.min(9, limit) : limit;
  let earned = recommendation.completed.reduce((sum, code) => sum + courseCredits(courses.get(code)), 0);
  let total = earned + namedEntries.reduce((sum, entry) => sum + entry.credits, 0);
  let reserved = 0;
  const unplaced = [];

  function place(slot, startAt, floor = 0, fallback = true) {
    const preferred = Math.max(floor, Math.min(Math.max(0, startAt), terms.length - 1));
    const forward = terms.slice(preferred);
    const earlier = fallback ? terms.slice(floor, preferred).reverse() : [];
    const available = [...forward, ...earlier].filter(item => item.credits + slot.credits <= termCap(item));
    const term = slot.category === 'Minor' ? available.find(item => !item.slots.some(itemSlot => itemSlot.category === 'Minor')) || available[0] : available[0];
    if (!term) { unplaced.push(slot); return; }
    term.slots.push(slot);
    term.credits += slot.credits;
    return terms.indexOf(term);
  }

  const termsBySlot = new Map();
  const orderedAfter = { gef1b: 'gef1a', gef2b: 'gef2a', 'social-psych': 'social-intro' };
  for (const slot of slots.filter(slot => !slot.alsoCoveredBy).sort((a, b) => a.offset - b.offset)) {
    const already = applied.filled.has(slot.id) ? slot.credits : Math.min(slot.credits, Math.max(0, Number(completedSlots[slot.id]) || 0));
    const remaining = slot.credits - already;
    earned += already;
    total += slot.credits;
    if (!remaining) continue;
    const preferred = slot.id === 'gef1a' ? 0 : terms.indexOf(regular[Math.min(slot.offset, regular.length - 1)]);
    const prerequisite = orderedAfter[slot.id];
    const floor = termsBySlot.has(prerequisite) ? termsBySlot.get(prerequisite) + 1 : 0;
    const index = place({ ...slot, credits: remaining }, preferred, floor);
    if (index !== undefined) termsBySlot.set(slot.id, index);
  }
  for (const [index, item] of recommendation.review.entries()) {
    const credits = courseCredits(courses.get(item.code));
    const ordinaryAnchor = Math.max(0, cutoffIndex - 1);
    const anchor = item.anchorTerm ? terms.findIndex(term => term.label === item.anchorTerm) : -1;
    const holdAnchor = anchor >= 0 ? anchor : ordinaryAnchor;
    place({ id: `review-${index}`, title: `${item.code} · requirement pending verification`, credits, category: 'Advising hold', guidance: item.reason }, holdAnchor, item.anchorTerm ? holdAnchor : 0, !item.anchorTerm);
    reserved += credits;
    total += credits;
  }
  for (const gap of recommendation.gaps) {
    place({ id: gap.id, title: gap.reason, credits: gap.credits, category: 'Advising hold', guidance: 'Ask your advisor for an eligible way to fill this requirement.' }, Math.max(0, cutoffIndex - 2));
    reserved += gap.credits;
    total += gap.credits;
  }
  const degreeCredits = 120;
  const approvedElectives = Math.max(0, Math.min((Number(earnedElectives) || 0) + applied.electives, degreeCredits - total));
  earned += approvedElectives;
  total += approvedElectives;
  let general = Math.max(0, degreeCredits - total);
  for (const term of terms) {
    if (!general) break;
    if (term.label.startsWith('Summer') && !summer) continue;
    const amount = Math.min(general, Math.max(0, termCap(term) - term.credits));
    if (!amount) continue;
    term.slots.push({ id: `general-${term.label}`, title: 'General elective credits', credits: amount, category: 'General elective' });
    term.credits += amount;
    general -= amount;
  }
  // Number repeated slots in the order they appear.
  for (const prefix of ['minor-', 'gef8-']) {
    const repeated = terms.flatMap(term => term.slots.filter(slot => slot.id.startsWith(prefix)));
    const labels = repeated.map(({ id, title, credits }) => ({ id, title, credits })).sort((a, b) => a.id.localeCompare(b.id));
    if (new Set(labels.map(item => item.credits)).size === 1) repeated.forEach((slot, index) => { slot.id = labels[index].id; slot.title = labels[index].title; });
  }
  const filled = terms.filter(term => term.entries.length || term.slots.length);
  const last = filled.at(-1)?.label;
  const unplacedCredits = unplaced.reduce((sum, slot) => sum + slot.credits, 0) + general;
  const blocked = unplacedCredits > 0 || reserved > 0 || recommendation.minorNeedsReview;
  const status = unplacedCredits > 0 || recommendation.gaps.length || recommendation.minorNeedsReview ? 'unresolved' :
    recommendation.review.length ? 'hold' : recommendation.confirmations.length ? 'confirm' : 'fits';
  const notes = [
    'GEF 4 (Society and Connections) is accounted for in the named curriculum. Confirm approved GEF selections in DegreeWorks.',
    ...(BSJ.includes(major) ? ['GEF 8 is accounted for through the required minor in this plan. An outside-Reed minor uses a 15-credit planning baseline. Update the plan with your advisor if it requires more credits or you qualify for a waiver.'] : []),
    ...(major === IMC ? ['The IMC catalog does not list a separate outstanding GEF 8 slot. Verify your focus in DegreeWorks.'] : []),
    ...(major === MDMS && recommendation.minor && recommendation.minor !== 'outside-reed' ? ['The selected minor is used for the GEF 8 estimate. Confirm its distinct credits and focus approval in DegreeWorks.'] : []),
  ];
  if (unplacedCredits) notes.unshift(`${unplacedCredits} credits could not be placed by ${target} within the selected deadline. Review remaining requirements and term capacity.`);
  if (approvedElectives < Number(earnedElectives || 0) + applied.electives) notes.push('Some entered elective credits exceed the remaining general elective space. Confirm which degree requirements those credits fulfill.');
  return { terms: filled, slots, earned, reserved, planned: filled.reduce((sum, term) => sum + term.credits, 0), degreeCredits, last, blocked, status, completedUses: applied.uses, notes, unplaced, unplacedCredits, general };
}
