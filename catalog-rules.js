// Interpretations layered on top of the published catalog text. Each one is shown to
// students as an item to confirm. Published prerequisite text is never changed.

// Only list a pair here when there is evidence for it. An S suffix alone is not evidence.
export const courseEquivalents = [
  {
    course: 'IMC 459', published: 'ADPR 421', accepts: 'ADPR 421S', status: 'Needs confirmation',
    evidence: 'The IMC major requires ADPR 421S and its suggested plan places it before IMC 459. The IMC 459 entry still names ADPR 421.',
    source: 'https://catalog.wvu.edu/undergraduate/collegeofcreativeartsandmedia/media/integratedmarketingcommunications/',
  },
];

const minorLimit = /\s+and ([A-Z][A-Za-z ]+?) minors only\.?$/;

export function equivalentFor(code) {
  return courseEquivalents.find(row => row.course === code);
}

export function enrollmentLimit(course) {
  return course.prerequisites.match(minorLimit)?.[1] || '';
}

export function planningRule(course, { major, minor = '', requirements = [] } = {}) {
  const byEnrollment = {
    'MDIA 215S': 'None listed', 'MDIA 225S': 'None listed', 'ADPR 215': 'None listed',
    'JRL 238S': 'None listed', 'JRL 240S': 'None listed',
  };
  if (course.code === 'IMC 215' && major === 'Integrated Marketing Communications, B.S.') return 'None listed';
  if (course.code === 'JRL 380S') return '(JRL 330 or JRL 330S or JRL 335 or JRL 335S) with a minimum grade of C-';
  if (course.code === 'JRL 440S') return 'JRL 318S and (JRL 325S or JRL 335S or JRL 380S or JRL 386S or MDIA 320S or MDIA 340S) with a minimum grade of C- in each';
  if (course.code === 'MDIA 485S') return 'JRL 119 or MDIA 119 with a minimum grade of C-';
  if (course.code === 'ADPR 439' && course.prerequisites.startsWith('JRL 101 or MDIA 101 and ')) return course.prerequisites.replace('JRL 101 or MDIA 101 and ', '(JRL 101 or MDIA 101) and ');
  if (byEnrollment[course.code]) return byEnrollment[course.code];
  let rule = course.prerequisites;
  // Planned alternative set by the project owner. Students see it as a planned change.
  if (course.code === 'JRL 386S') rule = rule.replace('JRL 235S or', 'JRL 235S or JRL 315S or');
  const match = equivalentFor(course.code);
  if (match) rule = rule.replace(new RegExp(`\\b${match.published}\\b`), `${match.published} or ${match.accepts}`);
  const limit = enrollmentLimit(course);
  // Plan a "minors only" course when the catalog also names it in the student's major, or the student has that minor.
  if (limit && (minor === limit || requirements.some(row => row.type === 'Undergraduate major' && row.program === major && row.code === course.code))) rule = rule.replace(minorLimit, '');
  return rule;
}
