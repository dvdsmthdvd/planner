import { evaluatePrerequisite, orderedTerm } from './planning.js';
import { courseCredits as credits, plannedPrerequisiteText, upcomingPrerequisites } from './degree-plan.js';
import { journalismPathways, recommendedJournalismPathway } from './journalism-pathways.js';

export const JOURNALISM = 'Journalism, B.S.J.';
const MULTIDISCIPLINARY = 'Multidisciplinary Media Studies, B.A.';
const ADPR = 'Advertising and Public Relations, B.S.J.';
const IMC = 'Integrated Marketing Communications, B.S.';
const SPORTS = 'Sports and Adventure Media, B.S.J.';
const SPORT = 'Sport Communication';
const OUTSIDE = 'outside-reed';
const codePattern = /\b[A-Z]{2,6} \d{3}[A-Z]?\b/g;
const passingGrades = new Set(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-']);
const plannedGrade = { grade: 'A' };

export const interests = {
  reporting: { label: 'Reporting and writing', courses: ['JRL 420S', 'JRL 426S', 'JRL 230S', 'JRL 459S', 'JRL 430S', 'MDIA 427'], tracks: ['Journalism'] },
  video: { label: 'Video and audio', courses: ['JRL 335S', 'JRL 325S', 'JRL 235S', 'JRL 237S', 'JRL 380S', 'JRL 386S', 'JRL 487S', 'MDIA 340S'], tracks: ['Journalism', 'Entertainment Media'] },
  television: { label: 'Television', courses: ['JRL 335S', 'JRL 386S', 'JRL 487S', 'JRL 467S', 'JRL 235S', 'JRL 237S', 'JRL 238S', 'JRL 431S'], tracks: ['Journalism'] },
  visual: { label: 'Visual storytelling and photojournalism', courses: ['JRL 321S', 'JRL 431S', 'JRL 448S', 'MDIA 340S', 'JRL 240S', 'ADPR 319S'], tracks: ['Journalism', 'Entertainment Media'] },
  documentary: { label: 'Documentary storytelling', courses: ['JRL 325S', 'MDIA 340S', 'JRL 440S', 'JRL 230S', 'JRL 386S', 'JRL 235S'], tracks: ['Journalism', 'Entertainment Media'] },
  sports: { label: 'Sports and adventure media', courses: ['JRL 412', 'JRL 330S', 'JRL 435S', 'JRL 380S', 'JRL 467S', 'PR 412', 'MDIA 361'], tracks: [SPORT] },
  creative: { label: 'Advertising and creative strategy', courses: ['ADV 315S', 'ADV 403', 'ADPR 319S', 'ADPR 450', 'MDIA 438', 'ADPR 459S'], tracks: ['Advertising'] },
  publicRelations: { label: 'Public relations and campaigns', courses: ['PR 324S', 'PR 410', 'ADPR 457S', 'PR 436', 'ADPR 450', 'MDIA 455'], tracks: ['Public Relations', 'Event Planning', 'Health Promotion'] },
  digital: { label: 'Social media and audience strategy', courses: ['ADPR 439', 'JRL 430S', 'JRL 432', 'JRL 433', 'JRL 434', 'MDIA 401', 'JRL 341S'], tracks: ['Strategic Social Media'] },
  events: { label: 'Event and entertainment promotion', courses: ['PR 436', 'PR 437', 'PR 438', 'PR 431', 'PR 432', 'PR 433', 'JRL 419'], tracks: ['Event Planning', 'Entertainment Media'] },
  liveSports: { label: 'Live sports production and broadcasting', courses: ['JRL 435S', 'JRL 487S', 'MDIA 340S', 'JRL 325S'], tracks: [] },
  sportsTelevision: { label: 'Television', courses: ['JRL 487S', 'JRL 435S', 'MDIA 340S', 'JRL 448S', 'JRL 380S'], tracks: [] },
  adventureVideo: { label: 'Adventure and field video storytelling', courses: ['MDIA 340S', 'JRL 487S', 'JRL 448S', 'JRL 435S'], tracks: [] },
  sportsDigital: { label: 'Social video and digital sports publishing', courses: ['JRL 448S', 'MDIA 340S', 'JRL 435S', 'JRL 325S'], tracks: [] },
  sportsAudio: { label: 'Sports podcasting and audio reporting', courses: ['JRL 325S', 'JRL 435S', 'JRL 487S', 'JRL 448S'], tracks: [] },
  adCreative: { label: 'Creative advertising and brand storytelling', courses: ['ADPR 319S', 'JRL 325S', 'MDIA 340S', 'ADPR 450', 'ADPR 439'], tracks: ['Advertising'] },
  adMedia: { label: 'Media planning and audience strategy', courses: ['ADV 403', 'ADPR 450', 'ADPR 439', 'MDIA 340S'], tracks: ['Advertising'] },
  prCampaigns: { label: 'PR campaigns and strategic communications', courses: ['PR 412', 'ADPR 450', 'ADPR 439', 'JRL 325S', 'MDIA 340S', 'ADPR 457S'], tracks: ['Public Relations'] },
  prDigital: { label: 'Digital PR and social media strategy', courses: ['ADPR 439', 'ADPR 450', 'MDIA 340S', 'JRL 325S', 'PR 412'], tracks: ['Public Relations'] },
  imcEntertainment: { label: 'Entertainment branding and promotion', courses: ['PR 431', 'PR 432', 'PR 433'], tracks: ['Entertainment Media'] },
  imcEvents: { label: 'Event planning and promotion', courses: ['PR 436', 'PR 437', 'PR 438'], tracks: ['Event Planning'] },
  imcHealth: { label: 'Health promotion campaigns', courses: ['JRL 450', 'JRL 452', 'JRL 454'], tracks: ['Health Promotion'] },
  imcSport: { label: 'Sport communications and marketing', courses: ['PR 412', 'MDIA 361', 'JRL 412'], tracks: [SPORT] },
  imcSocial: { label: 'Strategic social media campaigns', courses: ['JRL 432', 'JRL 433', 'JRL 434'], tracks: ['Strategic Social Media'] },
};

const majorInterests = {
  [JOURNALISM]: ['reporting', 'video', 'television', 'visual', 'documentary'],
  [SPORTS]: ['liveSports', 'sportsTelevision', 'adventureVideo', 'sportsDigital', 'sportsAudio'],
  [ADPR]: ['adCreative', 'adMedia', 'prCampaigns', 'prDigital'],
  [IMC]: ['imcSocial', 'imcEvents', 'imcSport', 'imcHealth', 'imcEntertainment'],
  [MULTIDISCIPLINARY]: ['reporting', 'video', 'visual', 'documentary', 'sports', 'creative', 'publicRelations', 'digital', 'events', 'imcHealth'],
};
const replacementInterests = {
  [JOURNALISM]: { sports: 'video', creative: 'visual', publicRelations: 'reporting', digital: 'visual', events: 'reporting' },
  [SPORTS]: { video: 'liveSports', visual: 'adventureVideo', documentary: 'adventureVideo', digital: 'sportsDigital' },
  [ADPR]: { creative: 'adCreative', publicRelations: 'prCampaigns', digital: 'prDigital' },
  [IMC]: { sports: 'imcSport', events: 'imcEvents', digital: 'imcSocial' },
};
export function interestsFor(major) {
  return (majorInterests[major] || []).map(key => [key, interests[key]]);
}

export function normalizeInterest(major, key) {
  const options = majorInterests[major] || [];
  return options.includes(key) ? key : replacementInterests[major]?.[key] || '';
}
const capstones = {
  reporting: ['JRL 459S', 'JRL 431S'], video: ['JRL 487S', 'JRL 467S', 'JRL 431S'],
  television: ['JRL 487S', 'JRL 467S', 'JRL 431S'],
  visual: ['JRL 431S', 'JRL 459S'], documentary: ['JRL 440S', 'JRL 431S'],
};
const WIDER_REQUIREMENTS = new Set([ADPR, JOURNALISM, 'Sports and Adventure Media, B.S.J.']);

export function minorOptions(programs, major) {
  const list = programs.filter(row => row.type === 'Undergraduate minor');
  if (!major) return [];
  return list.filter(row => major === MULTIDISCIPLINARY || row.name === SPORT);
}

function courseNumber(code) {
  return Number(code.match(/\d{3}/)?.[0] || 0);
}

function termsFrom(start, summer, target) {
  const [season, startYear] = start.split(' ');
  const seasons = summer ? ['Spring', 'Summer', 'Fall'] : ['Spring', 'Fall'];
  const labels = [];
  const lastYear = Number(target?.split(' ')[1]) || Number(startYear) + 4;
  for (let year = Number(startYear); year <= lastYear; year++) {
    for (const name of seasons) {
      const label = `${name} ${year}`;
      if (orderedTerm(label) >= orderedTerm(`${season} ${startYear}`) && (!target || orderedTerm(label) <= orderedTerm(target))) labels.push(label);
    }
  }
  return labels;
}

function knownRule(course, major) {
  const byEnrollment = {
    'MDIA 215S': 'None listed', 'MDIA 225S': 'None listed', 'ADPR 215': 'None listed',
    'JRL 238S': 'None listed', 'JRL 240S': 'None listed',
  };
  if (course.code === 'IMC 215' && major === IMC) return 'None listed';
  if (course.code === 'JRL 380S') return '(JRL 330 or JRL 330S or JRL 335 or JRL 335S) with a minimum grade of C-';
  if (course.code === 'JRL 440S') return 'JRL 318S and (JRL 325S or JRL 335S or JRL 380S or JRL 386S or MDIA 320S or MDIA 340S) with a minimum grade of C- in each';
  if (course.code === 'MDIA 485S') return 'JRL 119 or MDIA 119 with a minimum grade of C-';
  if (course.code === 'ADPR 439' && course.prerequisites.startsWith('JRL 101 or MDIA 101 and ')) return course.prerequisites.replace('JRL 101 or MDIA 101 and ', '(JRL 101 or MDIA 101) and ');
  return byEnrollment[course.code] || course.prerequisites;
}

function corequisite(code, major) {
  if (code === 'JRL 235S' && major === JOURNALISM) return ['JRL 335S'];
  if (code === 'JRL 380S') return ['JRL 235S', 'JRL 488'];
  return [];
}

function requirementsByChoice(rows) {
  const groups = new Map();
  for (const row of rows.filter(row => row.code && ['Selection option', 'One of alternatives'].includes(row.role))) {
    const key = `${row.track} / ${row.section} / ${row.rule}`;
    if (!groups.has(key)) groups.set(key, { rule: row.rule, codes: [], track: row.track });
    if (!groups.get(key).codes.includes(row.code)) groups.get(key).codes.push(row.code);
  }
  return [...groups.values()];
}

export function recommendStudy({ major, minor = '', primary, secondary, journalismPathway = '', start, target, capstoneTarget = target, limit = 9,
  summer = false, compact = false, optimize = false, electives = {}, completed = [], programs, requirements, courses, history }) {
  if (!programs.some(row => row.type === 'Undergraduate major' && row.name === major)) return null;
  const focus = normalizeInterest(major, primary) || majorInterests[major]?.[0] || 'reporting';
  const recommendedPathway = major === JOURNALISM ? recommendedJournalismPathway(focus) : '';
  const pathway = recommendedPathway && Object.hasOwn(journalismPathways, journalismPathway) ? journalismPathway : recommendedPathway;
  const pathwayOptions = pathway ? journalismPathways[pathway].courses.filter(item => !item.pending).map(item => item.code) : [];
  const pathwayFocus = pathway === recommendedPathway ? focus : ({ writing: 'reporting', broadcast: 'video', creative: 'visual' })[pathway];
  const first = interests[focus];
  const secondKey = normalizeInterest(major, secondary);
  const second = secondKey === focus ? null : interests[secondKey];
  const notes = [];
  const outsideMinor = minor === OUTSIDE;
  const minorEligible = minorOptions(programs, major).some(row => row.name === minor);
  if (minor && !outsideMinor && !minorEligible) notes.push(`${minor} is unavailable for this Reed major under the current catalog. It was left out of this recommendation.`);
  if (outsideMinor || (WIDER_REQUIREMENTS.has(major) && !minorEligible)) notes.push('Review an eligible minor outside Reed with your advisor if you are not using the jointly offered Sport Communication minor. Outside-Reed minor coursework is outside this planner.');
  const prior = new Map(completed.filter(row => row.grade !== 'F').map(row => [row.code, row]));
  const cleared = code => passingGrades.has(prior.get(code)?.grade);
  const selected = new Map();
  const majorUsed = new Set();
  const minorUsed = new Set();
  const review = new Map();
  const gaps = [];
  let minorNeedsReview = false;
  const electiveChoices = [];
  const calendar = termsFrom(start, summer, target);
  const calendarSeasons = new Set(calendar.map(label => label.split(' ')[0]));
  const relevance = code => {
    const firstIndex = first.courses.indexOf(code);
    const secondIndex = second?.courses.indexOf(code) ?? -1;
    return (firstIndex >= 0 ? 42 - firstIndex : 0) + (secondIndex >= 0 ? 19 - secondIndex : 0);
  };
  const byScore = (a, b) => score(b) - score(a) || courseNumber(a) - courseNumber(b) || a.localeCompare(b);
  function score(code) {
    const known = courses.get(code);
    const available = history.get(code) || [];
    const typical = available.filter(row => ['Fall', 'Spring'].includes(row.season)).length;
    const fit = optimize ? (available.some(row => calendarSeasons.has(row.season)) ? 10 : available.length ? -45 : 0) -
      ([...new Set(known?.prerequisites.match(codePattern) || [])].filter(item => courses.has(item) && !cleared(item)).length) * 3 : 0;
    return relevance(code) + fit + (cleared(code) ? 1000 : 0) + Math.min(typical, 6) * 2 + (available.length ? 9 : 0) -
      (known && evaluatePrerequisite(knownRule(known, major), prior).kind === 'review' ? 10 : 0);
  }
  function viable(code) {
    const course = courses.get(code);
    if (!course) return false;
    const rule = knownRule(course, major);
    const possible = [...new Set(rule.match(codePattern) || [])].filter(item => courses.has(item));
    return evaluatePrerequisite(rule, new Map([...prior, ...possible.map(item => [item, plannedGrade])])).kind === 'clear';
  }
  function add(code, reason, usage) {
    if (!courses.has(code)) return false;
    if (usage) usage.add(code);
    const existing = selected.get(code);
    if (!existing) selected.set(code, { code, reasons: new Set([reason]), completed: cleared(code) });
    else existing.reasons.add(reason);
    return true;
  }
  function choose(codes, used, count, reason, { creditTarget = false, choiceKey = '' } = {}) {
    let filled = 0;
    let slot = 0;
    while (filled < count) {
      const available = codes.filter(code => courses.has(code) && !used.has(code) && (!creditTarget || credits(courses.get(code)) <= count - filled));
      if (!available.length) break;
      const defaultCode = available[0];
      const options = available.filter(code => credits(courses.get(code)) === credits(courses.get(defaultCode)));
      const id = `${choiceKey}-${++slot}`;
      const code = choiceKey && options.includes(electives[id]) ? electives[id] : defaultCode;
      const amount = creditTarget ? credits(courses.get(code)) : 1;
      if (add(code, reason, used)) filled += amount;
      if (choiceKey) electiveChoices.push({ id, label: count > 1 ? `${reason} ${slot}` : reason, code, options });
    }
    if (filled < count) {
      const remainder = (count - filled) * (creditTarget ? 1 : 3);
      gaps.push({ id: `choice-gap-${gaps.length + 1}`, reason: `${reason} · remaining credit slot`, credits: remainder });
      notes.push(`Review remaining choices for ${reason.toLowerCase()} with your advisor.`);
    }
  }
  function trackScore(track, rows) {
    const weight = (first.tracks.includes(track) ? (major === IMC && !optimize ? 500 : 80) - first.tracks.indexOf(track) * 9 : 0) + (second?.tracks.includes(track) ? 30 - second.tracks.indexOf(track) * 3 : 0);
    const trackRows = rows.filter(row => row.track === track && row.code);
    const blockers = trackRows.filter(row => row.role === 'Required' && !cleared(row.code) && !viable(row.code)).length;
    const repeatsMinor = major === MULTIDISCIPLINARY && track === minor && minorEligible;
    return weight + trackRows.reduce((sum, row) => sum + Math.min(score(row.code), 100), 0) / 6 - blockers * 34 - (repeatsMinor ? 130 : 0);
  }
  const rows = requirements.filter(row => row.type === 'Undergraduate major' && row.program === major);
  const availableTracks = [...new Set(rows.map(row => row.track).filter(track => track && track !== '—'))];
  const tracks = availableTracks.sort((a, b) => trackScore(b, rows) - trackScore(a, rows) || a.localeCompare(b)).slice(0, major === MULTIDISCIPLINARY ? 3 : 1);
  if (major === IMC && tracks[0] && !first.tracks.includes(tracks[0])) notes.push(`${tracks[0]} is the alternate IMC track used to improve deadline fit. Confirm the track change with your advisor.`);
  const majorRows = rows.filter(row => !row.track || row.track === '—' || tracks.includes(row.track));
  for (const row of majorRows) if (row.role === 'Required') add(row.code, /capstone/i.test(row.title) || ['JRL 484S', 'IMC 459'].includes(row.code) ? 'Capstone' : row.track && row.track !== '—' ? `${row.track} track` : /Core|University/.test(row.section) ? 'School core' : 'Major requirement', majorUsed);
  const allCodes = [...courses.keys()];
  const capstoneCodes = new Set(requirements.filter(row => /capstone/i.test(row.rule + row.section)).map(row => row.code));
  const choices = requirementsByChoice(majorRows).sort((a, b) => Number(/capstone/i.test(b.rule)) - Number(/capstone/i.test(a.rule)) || Number(/skills/i.test(a.rule)) - Number(/skills/i.test(b.rule)));
  for (const group of choices) {
    const rule = group.rule;
    let options = group.codes.toSorted((a, b) => Number(cleared(b)) - Number(cleared(a)) || Number(viable(b)) - Number(viable(a)) || byScore(a, b));
    let reason = group.codes.every(code => ['MDIA 401', 'MDIA 427', 'MDIA 455'].includes(code)) ? 'School core choice' : 'Major choice';
    if (reason === 'School core choice') {
      const preferred = { writing: 'MDIA 427', creative: 'MDIA 455', broadcast: 'MDIA 401' }[pathway] || 'MDIA 401';
      options = options.toSorted((a, b) => Number(cleared(b)) - Number(cleared(a)) || Number(b === preferred) - Number(a === preferred) || byScore(a, b));
    }
    if (/capstone/i.test(rule)) {
      const order = pathway ? capstones[pathwayFocus] || [] : [];
      const capstoneScore = code => (order.includes(code) ? 26 - order.indexOf(code) * 8 : 0) +
        (history.get(code)?.length ? 16 : 0) + (history.get(code)?.some(row => row.season === capstoneTarget?.split(' ')[0]) ? 7 : 0);
      options = options.toSorted((a, b) => Number(cleared(b)) - Number(cleared(a)) || Number(viable(b)) - Number(viable(a)) || capstoneScore(b) - capstoneScore(a) || byScore(a, b));
      reason = 'Capstone';
    }
    if (/skills/i.test(rule)) {
      const skillsPreference = pathway === 'broadcast' ? ['JRL 235S', 'JRL 237S', 'JRL 238S'] : ['JRL 230S', 'JRL 238S', 'JRL 240S'];
      options = options.toSorted((a, b) => Number(pathwayOptions.includes(a)) - Number(pathwayOptions.includes(b)) ||
        Number(cleared(b)) - Number(cleared(a)) || Number(skillsPreference.includes(b)) - Number(skillsPreference.includes(a)) || byScore(a, b));
      choose(options, majorUsed, 3, 'Journalism skills', { creditTarget: true, choiceKey: 'skills' });
      continue;
    }
    if (major === ADPR && /select two/i.test(rule)) {
      const subjects = group.track === 'Public Relations' ? ['PR', 'ADPR'] : ['ADV', 'ADPR'];
      options = [...new Set([...options, ...allCodes.filter(code => subjects.includes(code.split(' ')[0]) && courseNumber(code) >= 300 && !capstoneCodes.has(code))])].sort((a, b) => Number(viable(b)) - Number(viable(a)) || byScore(a, b));
    }
    const count = /select (?:three|3)/i.test(rule) ? 3 : /select (?:two|2)/i.test(rule) ? 2 : 1;
    const isElective = reason === 'Major choice' && count > 1 && group.track === '—' || major === ADPR && /select two/i.test(rule);
    const imcChoice = major === IMC && (/STCM 315 or PR 324S/.test(rule) || /GEF 4/.test(rule));
    const imcSocial = /GEF 4/.test(rule);
    const label = isElective ? 'Major elective' : imcChoice ? (imcSocial ? 'IMC social science choice' : 'IMC writing choice') : group.track !== '—' ? `${group.track} track choice` : reason;
    choose(options, majorUsed, count, label,
      { choiceKey: reason === 'School core choice' ? 'school' : isElective ? 'major' : imcChoice ? (imcSocial ? 'imc-social' : 'imc-writing') : '' });
  }
  if (majorRows.some(row => /^select two upper-division/i.test(row.rule))) {
    const options = pathwayOptions.filter(code => courses.has(code) && !capstoneCodes.has(code) && credits(courses.get(code)) === 3).sort(byScore);
    if ((pathway === 'broadcast' || pathway === 'writing') && !majorUsed.has('JRL 335S')) options.unshift('JRL 335S');
    choose([...new Set(options)], majorUsed, 2, 'Journalism pathway elective', { choiceKey: 'pathway' });
  }
  if (majorRows.some(row => /^choose 6 credits/i.test(row.rule))) {
    choose(allCodes.filter(code => !capstoneCodes.has(code) && !courses.get(code).companion && credits(courses.get(code)) === 3).sort(byScore), majorUsed, 2, 'Reed elective', { choiceKey: 'reed' });
  }
  if (minorEligible) {
    const minorRows = requirements.filter(row => row.type === 'Undergraduate minor' && row.program === minor);
    for (const row of minorRows) if (row.role === 'Required') add(row.code, 'Minor requirement', minorUsed);
    for (const group of requirementsByChoice(minorRows)) {
      const count = /select two/i.test(group.rule) ? 2 : 1;
      choose(group.codes.toSorted((a, b) => Number(majorUsed.has(a)) - Number(majorUsed.has(b)) || byScore(a, b)), minorUsed, count, 'Minor choice');
    }
    const shared = [...minorUsed].filter(code => majorUsed.has(code));
    const distinct = [...minorUsed].filter(code => !majorUsed.has(code)).reduce((sum, code) => sum + credits(courses.get(code)), 0);
    if (shared.length && (major === MULTIDISCIPLINARY || distinct < 9)) {
      minorNeedsReview = true;
      notes.push(`Check minor credit overlap with your advisor. ${shared.join(', ')} also appear in the major recommendation. The catalog requires ${major === MULTIDISCIPLINARY ? 'all minor credits to be distinct for Multidisciplinary Media Studies students' : 'at least nine distinct minor credits'}.`);
    }
  }
  function assumptionSet(codes) {
    return new Map([...prior, ...codes.filter(code => !prior.has(code) || selected.has(code)).map(code => [code, plannedGrade])]);
  }
  const visited = new Set();
  function prepare(code) {
    if (visited.has(code)) return;
    visited.add(code);
    const course = courses.get(code);
    if (cleared(code)) return;
    const upcoming = upcomingPrerequisites[code]?.code;
    if (upcoming && !cleared(upcoming) && add(upcoming, `Preparation for ${code}`)) prepare(upcoming);
    const rule = knownRule(course, major);
    const fixed = [...selected.keys()].filter(item => item !== code);
    const candidates = [...new Set(rule.match(codePattern) || [])].filter(item => courses.has(item) && item !== code && !fixed.includes(item)).sort(byScore);
    if (evaluatePrerequisite(rule, assumptionSet([...fixed, ...candidates])).kind === 'clear') {
      for (let index = candidates.length - 1; index >= 0; index--) {
        const trial = candidates.filter((_, item) => item !== index);
        if (evaluatePrerequisite(rule, assumptionSet([...fixed, ...trial])).kind === 'clear') candidates.splice(index, 1);
      }
      for (const item of candidates) if (!cleared(item)) { add(item, `Preparation for ${code}`); prepare(item); }
    }
    const concurrent = corequisite(code, major);
    if (concurrent.length && !concurrent.some(item => selected.has(item) || cleared(item))) {
      const alternate = concurrent.find(item => courses.has(item));
      if (alternate) { add(alternate, `Preparation for ${code}`); prepare(alternate); }
    }
  }
  for (const code of selected.keys()) prepare(code);
  const pending = new Set([...selected.keys()].filter(code => !cleared(code)));
  const done = new Map(prior);
  const schedule = [];
  const scheduleByCode = new Map();
  const byTarget = calendar.filter(label => !capstoneTarget || orderedTerm(label) <= orderedTerm(capstoneTarget));
  const secondLastRegular = byTarget.filter(label => !label.startsWith('Summer')).at(-2);
  const finalYear = secondLastRegular ? byTarget.slice(byTarget.indexOf(secondLastRegular)) : byTarget;
  const minorCodes = [...minorUsed].filter(code => !majorUsed.has(code) && pending.has(code));
  const dependencyCodes = new Set([...pending].flatMap(code => [
    ...(knownRule(courses.get(code), major).match(codePattern) || []),
    ...corequisite(code, major),
    ...(upcomingPrerequisites[code] ? [upcomingPrerequisites[code].code] : []),
  ]));
  const spreadMinor = minorCodes.filter(code => !dependencyCodes.has(code)).sort((a, b) => courseNumber(a) - courseNumber(b) || byScore(a, b));
  const teachingTerms = calendar.filter(label => !label.startsWith('Summer') && (!target || orderedTerm(label) <= orderedTerm(target)));
  const priorProgress = [...majorUsed].filter(cleared).length;
  const advancedStart = teachingTerms[Math.max(0, Math.min(4, teachingTerms.length - 3) - Math.floor(priorProgress / 4))];
  const minorFinish = Math.max(0, teachingTerms.length - (teachingTerms.length > spreadMinor.length ? 2 : 1));
  const minorStart = Math.min(2, Math.max(0, minorFinish - spreadMinor.length + 1));
  const minorPace = new Map(spreadMinor.map((code, index) => {
    const spread = Math.max(0, minorFinish - minorStart);
    const position = minorStart + Math.floor(index * spread / Math.max(1, spreadMinor.length - 1));
    return [code, teachingTerms[position]];
  }));
  const advancedElectives = electiveChoices.filter(choice => /elective/i.test(choice.label) && pending.has(choice.code) && !dependencyCodes.has(choice.code));
  const electiveStart = Math.max(0, Math.min(4, teachingTerms.length - advancedElectives.length - 1));
  const electivePace = new Map(advancedElectives.map((choice, index) => [choice.code, teachingTerms[electiveStart + index]]));
  function timing(code, label) {
    const season = label.split(' ')[0];
    const sections = history.get(code) || [];
    return !sections.length || sections.some(row => row.season === season);
  }
  const selectedCapstones = [...pending].filter(code => selected.get(code).reasons.has('Capstone'));
  const capstoneTerm = new Map(selectedCapstones.map(code => [code, finalYear.findLast(label => timing(code, label)) || byTarget.at(-1)]));
  for (const label of calendar) {
    if (!pending.size) break;
    const season = label.split(' ')[0];
    const batch = [];
    let usedCredits = 0;
    const priority = code => capstoneTerm.get(code) === label ? 2 : minorPace.get(code) && orderedTerm(minorPace.get(code)) <= orderedTerm(label) ? 1 : 0;
    const candidates = [...pending].sort((a, b) => priority(b) - priority(a) || courseNumber(a) - courseNumber(b) || byScore(a, b));
    function ready(code, termCodes) {
      const course = courses.get(code);
      const rule = evaluatePrerequisite(knownRule(course, major), done);
      if (rule.kind !== 'clear') return false;
      const upcoming = upcomingPrerequisites[code]?.code;
      if (upcoming && !passingGrades.has(done.get(upcoming)?.grade)) return false;
      const concurrent = corequisite(code, major);
      if (code === 'JRL 235S' && major === JOURNALISM && !termCodes.includes('JRL 335S')) return false;
      if (concurrent.length && !concurrent.some(item => done.has(item) && passingGrades.has(done.get(item)?.grade) || termCodes.includes(item))) return false;
      if (selected.get(code).reasons.has('Capstone') && [...pending].some(item => item !== code && majorUsed.has(item) && !selected.get(item).reasons.has('Capstone') && courseNumber(item) < 400 && !termCodes.includes(item))) return false;
      return true;
    }
    for (const code of candidates) {
      if (batch.includes(code) || !timing(code, label)) continue;
      if (capstoneTerm.get(code) && orderedTerm(label) < orderedTerm(capstoneTerm.get(code))) continue;
      if (!compact && minorPace.get(code) && orderedTerm(label) < orderedTerm(minorPace.get(code))) continue;
      if (!compact && electivePace.get(code) && orderedTerm(label) < orderedTerm(electivePace.get(code))) continue;
      if (minorCodes.includes(code) && batch.some(item => minorCodes.includes(item))) continue;
      if (!compact && advancedStart && !minorUsed.has(code) && !capstoneTerm.has(code) && courseNumber(code) >= 400 && orderedTerm(label) < orderedTerm(advancedStart)) continue;
      const concurrent = corequisite(code, major);
      const bundle = code === 'JRL 235S' && major === JOURNALISM && pending.has('JRL 335S') && !batch.includes('JRL 335S') ? [code, 'JRL 335S'] : [code];
      if (code === 'JRL 335S' && major === JOURNALISM && pending.has('JRL 235S') && !batch.includes('JRL 235S')) continue;
      const amount = bundle.reduce((sum, item) => sum + credits(courses.get(item)), 0);
      const termLimit = season === 'Summer' ? Math.min(9, Number(limit)) : Number(limit);
      if (usedCredits + amount > termLimit || !bundle.every(item => timing(item, label) && ready(item, [...batch, ...bundle]))) continue;
      if (concurrent.length && !concurrent.some(item => batch.includes(item) || bundle.includes(item) || done.has(item))) continue;
      usedCredits += amount;
      batch.push(...bundle);
    }
    if (!batch.length) continue;
    const entries = batch.map(code => ({ code, reason: [...selected.get(code).reasons].join(' + '), credits: credits(courses.get(code)), observed: (history.get(code) || []).some(row => row.season === season), companion: !!courses.get(code).companion }));
    schedule.push({ label, credits: usedCredits, entries });
    for (const code of batch) { pending.delete(code); done.set(code, plannedGrade); scheduleByCode.set(code, label); }
  }
  for (const code of pending) {
    const course = courses.get(code);
    const rule = evaluatePrerequisite(knownRule(course, major), done);
    let reason = rule.kind === 'clear' ? `No available placement by ${target}. Check section timing or available credits.` : `Check prerequisite or enrollment rule: ${course.prerequisites}`;
    if (code === 'JRL 235S' && major === JOURNALISM) reason = 'Plan JRL 235S and JRL 335S in the same term. If JRL 335S is already completed, ask your advisor about the concurrent requirement.';
    if (code === 'MDIA 485S') reason = 'Confirm MDIA 119 or JRL 119 and departmental approval with your advisor. Those prerequisite courses are outside the named-course list.';
    review.set(code, { code, reason, prerequisites: course.prerequisites });
  }
  for (const term of schedule) for (const entry of term.entries) {
    const course = courses.get(entry.code);
    entry.prerequisites = course.prerequisites;
    const base = knownRule(course, major);
    const concurrent = corequisite(entry.code, major);
    const upcoming = upcomingPrerequisites[entry.code]?.code;
    const linked = [...new Set([...(base.match(codePattern) || []), ...concurrent, ...(upcoming ? [upcoming] : [])])];
    const earlier = linked.filter(code => cleared(code) || (prior.has(code) && !scheduleByCode.has(code)) || (scheduleByCode.has(code) && (orderedTerm(scheduleByCode.get(code)) < orderedTerm(term.label) || concurrent.includes(code))));
    entry.preparation = earlier.map(code => ({ code, term: scheduleByCode.get(code) || 'Completed', concurrent: scheduleByCode.get(code) === term.label }));
    entry.plannedPrerequisites = plannedPrerequisiteText(entry.code);
    if (entry.code === 'JRL 235S' && major === JOURNALISM) entry.concurrentRule = 'The Journalism major pairs JRL 235S with JRL 335S in the same term.';
    if (entry.code === 'JRL 440S' || entry.code === 'ADPR 439') entry.checkCatalog = true;
  }
  const last = schedule.at(-1)?.label;
  for (const [code, plannedTerm] of capstoneTerm) {
    const actual = scheduleByCode.get(code);
    if (actual && capstoneTarget && actual !== capstoneTarget) {
      const reason = timing(code, capstoneTarget) ? 'Check prerequisites and section availability with your advisor.' : 'The archive lists this capstone in a different season.';
      notes.push(`${code} is placed in ${actual}. ${reason}`);
    } else if (!actual && plannedTerm) {
      const item = review.get(code);
      if (item) {
        item.anchorTerm = plannedTerm;
        item.reason += ` Reserve a capstone slot near ${plannedTerm}.`;
      }
    }
  }
  if (review.size) notes.push('Resolve the courses listed for review before relying on this sequence for graduation timing.');
  if (selected.has('JRL 440S')) notes.push('Verify the Documentary Storytelling prerequisite with an advisor. Its catalog entry contains an unmatched parenthesis, and the example sequence uses the preparation courses named in the entry.');
  notes.push('Scheduled courses assume successful completion of earlier terms and any required minimum grades. Verify credit overlap and graduation clearance in DegreeWorks.');
  const electiveOptions = electiveChoices.map(choice => ({ ...choice, term: scheduleByCode.get(choice.code),
    options: choice.options.filter(code => code === choice.code || !majorUsed.has(code) && !minorUsed.has(code) && viable(code)),
  }));
  return { pathway: pathway ? journalismPathways[pathway].title : '', pathwayKey: pathway, recommendedPathway, tracks, schedule, notes, review: [...review.values()], gaps,
    electiveOptions, minor: minorEligible ? minor : outsideMinor ? OUTSIDE : '', minorNeedsReview, last,
    completed: [...selected.values()].filter(row => row.completed).map(row => row.code) };
}
