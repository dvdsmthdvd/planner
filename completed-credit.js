// Courses outside Reed that the catalog names in a Reed major's requirements or suggested plan.
export const supportingCourses = new Map([
  ['ENGL 101', 'Introduction to Composition and Rhetoric'], ['ENGL 102', 'Composition, Rhetoric, and Research'],
  ['STAT 111', 'Statistics'], ['STAT 211', 'Elementary Statistical Inference'], ['ECON 200', 'Economics'],
  ['BCOR 350', 'Principles of Marketing'], ['POLS 102', 'American government'], ['HIST 153', 'American history'],
  ['ANTH 105', 'Introductory anthropology'], ['PSYC 251', 'Social psychology'], ['SOC 320', 'Social psychology'],
].map(([code, title]) => [code, { code, title, credits: 3 }]));

// Proposed courses can meet a planned prerequisite, but they are not in the catalog and carry no degree credit here.
const proposedCourses = new Set(['JRL 315S']);

const generalEducation = {
  gef1a: ['ENGL 101'], gef1b: ['ENGL 102'], gef3: ['STAT 111', 'STAT 211'], gef5: ['HIST 153'],
};

export function normalizeCode(value) {
  const match = String(value).trim().toUpperCase().match(/^([A-Z]{2,6})\s*(\d{3}[A-Z]?)$/);
  return match ? `${match[1]} ${match[2]}` : '';
}

// Give each recorded course one use: a named requirement, a credit slot, or general electives.
export function applyCompleted({ completed = [], slots, courses, credits, named, scheduled }) {
  const filled = new Map();
  const uses = new Map();
  let electives = 0;
  for (const { code, grade } of completed) {
    const course = courses.get(code) || supportingCourses.get(code);
    if (named.has(code)) { uses.set(code, 'Meets a named requirement in this plan.'); continue; }
    if (proposedCourses.has(code)) { uses.set(code, 'Accepted as a planned prerequisite. This proposed course is not in the catalog yet, so its credits are not counted.'); continue; }
    if (!course) { uses.set(code, 'Not counted. This code is not in the planner. Check it, or enter the credits by hand under completed credits.'); continue; }
    if (!grade) { uses.set(code, 'Not counted yet. Add a grade.'); continue; }
    if (grade === 'F') { uses.set(code, 'No credit for an F.'); continue; }
    if (scheduled.has(code)) { uses.set(code, 'Below the C- minimum, so the course stays in the plan.'); continue; }
    const slot = slots.find(item => !item.alsoCoveredBy && !filled.has(item.id) &&
      (item.overlap?.includes(code) || generalEducation[item.id]?.includes(code)));
    if (slot) { filled.set(slot.id, code); uses.set(code, `Fills ${slot.title}.`); continue; }
    const amount = supportingCourses.has(code) ? 3 : credits(course);
    electives += amount;
    uses.set(code, `Counts as ${amount} general elective credit${amount === 1 ? '' : 's'}.`);
  }
  return { filled, uses, electives };
}
