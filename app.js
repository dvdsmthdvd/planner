import { evaluatePrerequisite, orderedTerm } from './planning.js';
import { interestsFor, normalizeInterest, JOURNALISM, minorOptions } from './recommendations.js';
import { courseCredits, degreeSlots, plannedPrerequisiteText, upcomingCodes } from './degree-plan.js';
import { fitGraduation } from './graduation-fit.js';
import { OFFERING_LABEL, programSections, usualSeasons } from './program-layout.js';
import { journalismPathways } from './journalism-pathways.js';
import { planningRule } from './catalog-rules.js';
import { normalizeCode, supportingCourses } from './completed-credit.js';
import { csvText, planCsv, planPrintHtml, recommendedPlan } from './plan-export.js';
import { mountCourseMap } from './course-map.js';

const $ = selector => document.querySelector(selector);
const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const safeURL = value => /^https:\/\//.test(value || '') ? html(value) : '#';
const selected = (a, b) => a === b ? ' selected' : '';
const option = (value, label, current) => `<option value="${html(value)}"${selected(value, current)}>${html(label)}</option>`;
const link = (url, label) => `<a href="${safeURL(url)}" target="_blank" rel="noopener">${html(label)} ↗</a>`;
const app = $('#app');
const dialog = $('#details');
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const state = { query: '', subject: '', season: '', format: '', page: 0, program: '', draft: false,
  maps: new Map(), plan: read('reed-student-plan-v1', { completed: [], terms: {} }), data: null, proposal: null, updates: null, faculty: false, formDraft: null };
const seasons = ['Fall', 'Spring', 'Summer', 'Winter', 'Maymester'];
const formats = ['In person', 'Hybrid', 'Online asynchronous', 'Online synchronous', 'Online, timing unspecified', 'Unknown'];
const pageSize = 16;
let courses, history;
let disconnectMap;
const savedChecks = new Map();

const undergraduate = value => value === 'Undergraduate major' || value === 'Undergraduate minor';
const activePrograms = () => state.data.programs.filter(row => state.faculty || undergraduate(row.type));
const planKey = () => state.faculty ? 'reed-faculty-plan-v1' : 'reed-student-plan-v1';

async function json(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || `Request returned ${response.status}`);
  }
  return response.json();
}

function indexData() {
  const allowed = new Set(state.data.requirements.filter(row => undergraduate(row.type) && row.code).map(row => row.code));
  const items = [...state.data.courses, ...(state.data.companionCourses || [])];
  courses = new Map(items.filter(course => state.faculty || allowed.has(course.code)).map(course => [course.code, course]));
  history = new Map();
  for (const row of state.data.offerings) {
    if (!history.has(row.code)) history.set(row.code, []);
    history.get(row.code).push(row);
  }
}

function heading(title, text) {
  return `<div class="intro"><div><h1>${title}</h1><p>${text}</p></div><div class="catalog-stamp">WVU catalog ${html(state.data.catalog)}<small>Data checked ${html(state.data.checkedThrough)}</small></div></div>`;
}

function render() {
  disconnectMap?.();
  disconnectMap = undefined;
  const routes = state.faculty && state.updates ? ['programs', 'course-map', 'planner', 'updates'] : ['programs', 'course-map', 'planner'];
  const view = routes.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'courses';
  for (const tab of document.querySelectorAll('nav a')) {
    if (tab.hash === `#${view === 'course-map' ? 'programs' : view}`) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  ({ courses: renderCourses, programs: renderPrograms, 'course-map': () => renderPrograms(true), planner: renderPlanner, updates: renderUpdates })[view]();
}

function renderCourses() {
  const subjects = [...new Set([...courses.keys()].map(code => code.split(' ')[0]))];
  app.innerHTML = heading('Course explorer', state.faculty ? 'Explore the full Reed catalog and archived sections.' : 'Find classes listed in current Reed undergraduate majors and minors. Check prerequisites and past offerings.') +
    `<section class="panel" aria-label="Course results"><div class="toolbar">
       <label>Find a course<input id="search" type="search" placeholder="Course code or title" value="${html(state.query)}"></label>
       <label>Subject<select id="subject">${option('', 'All subjects', state.subject)}${subjects.map(s => option(s, s, state.subject)).join('')}</select></label>
       <label>${OFFERING_LABEL}<select id="season">${option('', 'All seasons', state.season)}${seasons.map(s => option(s, s, state.season)).join('')}</select></label>
       <label>Delivery format<select id="format">${option('', 'All formats', state.format)}${formats.map(s => option(s, s, state.format)).join('')}</select></label>
     </div><div id="course-results"></div></section>`;
  for (const [selector, key] of [['#search', 'query'], ['#subject', 'subject'], ['#season', 'season'], ['#format', 'format']]) {
    $(selector).addEventListener('input', event => { state[key] = event.target.value; state.page = 0; renderResults(); });
  }
  renderResults();
}

function renderResults() {
  const query = state.query.trim().toLowerCase().replace(/\s+/g, '');
  const filtered = [...courses.values()].filter(course => {
    if (!`${course.code} ${course.title}`.toLowerCase().replace(/\s+/g, '').includes(query)) return false;
    if (state.subject && !course.code.startsWith(`${state.subject} `)) return false;
    if (!state.season && !state.format) return true;
    const offerings = history.get(course.code) || [];
    if (state.season && !usualSeasons(offerings).has(state.season)) return false;
    return offerings.some(row => (!state.season || row.season === state.season) &&
      (!state.format || row.sections.some(section => section.format === state.format)));
  });
  const start = state.page * pageSize;
  const shown = filtered.slice(start, start + pageSize);
  const rows = shown.map(course => {
    const historic = history.get(course.code) || [];
    const last = historic.toSorted((a, b) => b.term.localeCompare(a.term) || sessionOrder(b.season) - sessionOrder(a.season))[0];
    return `<tr><td><span class="code">${html(course.code)}</span></td><td class="offer-title"><button class="link-btn" data-course="${html(course.code)}">${html(course.title)}</button><div class="tiny">${html(course.level)}</div></td><td class="credit">${html(course.credits)}</td><td>${seasonBadges(historic, course.companion)}</td><td class="nowrap">${last ? html(last.label) : '—'}</td></tr>`;
  }).join('');
  $('#course-results').innerHTML = `<div class="subbar"><span role="status">${filtered.length} ${filtered.length === 1 ? 'course' : 'courses'}</span><span>Usual semesters appeared in STAR in at least two years.</span></div>` +
    (shown.length ? `<div class="scroll"><table><thead><tr><th>Code</th><th>Course</th><th class="credit">Credits</th><th class="offering-heading">${OFFERING_LABEL}</th><th>Last listed</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">No courses match these filters.</p>') +
    `<div class="pagination"><span>${shown.length ? `${start + 1}–${start + shown.length} of ${filtered.length}` : '0 results'}</span><div><button class="btn" data-page="-1" ${start === 0 ? 'disabled' : ''}>Previous</button><button class="btn" data-page="1" ${start + pageSize >= filtered.length ? 'disabled' : ''}>Next</button></div></div>`;
}

function sessionOrder(season) {
  return ['Spring', 'Maymester', 'Summer', 'Fall', 'Winter'].indexOf(season);
}

function seasonBadges(records, companion) {
  const recurring = usualSeasons(records);
  const names = seasons.filter(season => recurring.has(season)).map(season => `<span class="season">${season}</span>`).join('');
  const empty = records.length ? 'No recurring semester' : companion ? 'Outside Reed schedule scope' : 'No STAR listing found';
  return `<div class="seasons">${names || `<span class="tiny">${empty}</span>`}</div>`;
}

function showCourse(code) {
  const course = courses.get(code) || (state.faculty ? state.proposal.draftCourses.find(item => item.code === code) : null);
  if (!course) return;
  const rows = (history.get(code) || []).toSorted((a, b) => b.term.localeCompare(a.term) || sessionOrder(b.season) - sessionOrder(a.season));
  const aliases = state.data.aliases.filter(row => row.code === code);
  const entries = rows.map(row => {
    const counts = formats.map(format => [format, row.sections.filter(section => section.format === format).length]).filter(([, count]) => count);
    return `<tr><td>${html(row.label)}</td><td>${counts.map(([format, count]) => `${html(format)} (${count})`).join(', ')}</td><td>${link(row.sections[0].source, 'STAR section')}</td></tr>`;
  }).join('');
  dialog.innerHTML = `<div class="dialog-head"><div><span class="code">${html(code)}</span><h2 id="course-title">${html(course.title)}</h2></div><form method="dialog"><button class="btn" aria-label="Close course details">Close</button></form></div><div class="dialog-body">
    <div class="inline"><span class="tag">${html(course.level)}</span><span class="tag">${html(course.credits)} credits</span>${course.source ? link(course.source, 'Catalog entry') : ''}</div>
    <h3>Prerequisites and restrictions</h3><p>${html(course.prerequisites)}</p>${plannedPrerequisiteText(code) ? `<p class="notice">${html(plannedPrerequisiteText(code))}</p>` : ''}${course.note ? `<p class="notice">${html(course.note)}</p>` : ''}
    <h3>${OFFERING_LABEL}</h3>${seasonBadges(rows, course.companion)}
    ${entries ? `<p class="tiny">Recorded STAR sections show past schedules. Check STAR for upcoming sections.</p><div class="scroll"><table><thead><tr><th>Session</th><th>Delivery formats</th><th>Source</th></tr></thead><tbody>${entries}</tbody></table></div>` : ''}
    ${state.faculty && aliases.length ? `<h3>Earlier course-code evidence</h3>${aliases.map(row => `<p><strong>${html(row.historicalCode)}</strong> <span class="tag review">${html(row.status)}</span><br>${html(row.evidence)} ${row.archiveSource ? link(row.archiveSource, 'Archived catalog') : link(row.source, 'Catalog entry')}<br><small>${html(row.sessions.join(', '))}</small></p>`).join('')}` : ''}</div>`;
  dialog.showModal();
}

function courseButton(code) {
  const exists = courses.has(code) || (state.faculty && state.proposal.draftCourses.some(course => course.code === code));
  return exists ? `<button type="button" class="code" data-course="${html(code)}">${html(code)}</button>` : `<span class="code">${html(code)}</span> <span class="tag review">Verify code</span> `;
}

function programCourseTable(rows) {
  const listed = rows.filter(row => row.code);
  const rules = [...new Set(rows.filter(row => !row.code && row.rule).map(row => row.rule))];
  const items = listed.map(row => {
    const course = courses.get(row.code) || (state.faculty ? state.proposal.draftCourses.find(item => item.code === row.code) : null);
    const prerequisite = course?.prerequisites || row.prerequisites || 'Verify the catalog entry';
    const proposed = plannedPrerequisiteText(row.code);
    const rule = row.rule && !row.hideRule ? `<div class="tiny">${html(row.rule)}</div>` : '';
    return `<tr><td>${courseButton(row.code)}</td><td>${html(course?.title || row.title)}${course?.credits ? `<div class="tiny">${html(course.credits)} credits</div>` : ''}</td><td>${html(row.role)}${rule}</td><td>${html(prerequisite)}${proposed ? `<div class="course-check tiny">${html(proposed)}</div>` : ''}</td></tr>`;
  }).join('');
  return rules.map(rule => `<p class="program-rule">${html(rule)}</p>`).join('') + (items ?
    `<div class="scroll"><table class="program-table"><thead><tr><th>Code</th><th>Course</th><th>Requirement</th><th>Prerequisites and restrictions</th></tr></thead><tbody>${items}</tbody></table></div>` : '');
}

function renderProgramSections(program, requirements) {
  const sections = programSections(program, requirements);
  const slots = program.type === 'Undergraduate major' ? degreeSlots(program.name, '', new Set(requirements.map(row => row.code))) : [];
  return sections.map(section => {
    const groups = section.groups.map(group => `<div class="program-group">${group.title ? `<h4>${html(group.title)}</h4>` : ''}${programCourseTable(group.rows.map(row => ({ ...row, hideRule: row.rule === group.title })))}</div>`).join('');
    const other = section.title === 'Other options and requirements';
    const trackNote = other && program.name === 'Integrated Marketing Communications, B.S.' ? '<p class="tiny">Complete one 9-credit IMC track.</p>' :
      other && program.name === 'Multidisciplinary Media Studies, B.A.' ? '<p class="tiny">Complete three tracks, with nine distinct credits in each.</p>' : '';
    const slotsInfo = other && slots.length ? `<div class="program-group"><h4>General education and remaining credit slots</h4><p class="tiny">Build a plan to place these requirements alongside your Reed courses.</p><ul class="program-slots">${slots.filter(slot => !slot.alsoCoveredBy).map(slot => `<li>${html(slot.title)} (${slot.credits} credits)</li>`).join('')}</ul><a href="#planner">Open My plan</a></div>` : '';
    const empty = !groups && !other ? `<p class="tiny">${section.title === 'Major electives' ? 'The catalog lists choices in the track requirements below.' : 'See the major requirements for the applicable courses.'}</p>` : '';
    return `<section class="program-section"><h3>${html(section.title)}</h3>${trackNote}${groups}${slotsInfo}${empty}</section>`;
  }).join('');
}

function renderPrograms(showMap = false) {
  disconnectMap?.();
  disconnectMap = undefined;
  const proposal = state.proposal;
  const names = activePrograms().filter(program => showMap ? program.type === 'Undergraduate major' :
    !(state.draft && program.type === 'Undergraduate minor' && proposal.removedMinors.includes(program.name)));
  if (state.draft && !showMap) for (const [name, rule] of Object.entries(proposal.programs)) {
    if (rule.type && !names.some(program => program.name === name)) names.push({ name, type: rule.type });
  }
  if (!names.some(program => program.name === state.program)) state.program = names[0].name;
  const current = names.find(program => program.name === state.program);
  const change = state.draft && !showMap ? proposal.programs[state.program] : null;
  const requirements = state.data.requirements.filter(row => row.program === state.program && row.type === current.type);
  const groups = showMap ? '<div id="course-map"></div>' : change?.groups ? change.groups.map(group => `<section class="program-section"><h3>${html(group.label)}</h3><p class="tiny">Choose ${group.pick}${group.alternatives?.length ? '. The last two codes share one slot.' : ''}</p>${programCourseTable(group.codes.map(code => ({ code, role: 'Proposed' })))}</section>`).join('') :
    renderProgramSections(current, requirements);
  app.innerHTML = heading(showMap ? 'How courses fit together' : 'Program requirements', showMap ? 'Explore the current curriculum and trace requirements from the school core to the capstone.' :
    'See the required courses, elective choices, and prerequisites for each program.') +
    `<section class="panel pad"><nav class="program-view" aria-label="Program views"><a class="btn ${showMap ? '' : 'primary'}" href="#programs"${showMap ? '' : ' aria-current="page"'}>Requirements</a>
    <a class="btn ${showMap ? 'primary' : ''}" href="#course-map"${showMap ? ' aria-current="page"' : ''}>Course map</a></nav>
    <div class="inline">${!showMap && state.faculty && Object.keys(proposal.programs).length ? `<label>Curriculum<select id="curriculum">${option('current', 'Current catalog', state.draft ? 'draft' : 'current')}${option('draft', 'Proposed curriculum', state.draft ? 'draft' : 'current')}</select></label>` : ''}
    <label>Program<select id="program">${names.map(item => option(item.name, `${item.name} (${item.type})`, state.program)).join('')}</select></label></div>
    ${state.draft && !showMap ? '<p class="notice">Draft for review. Health Promotion and Entertainment Media are removed in this scenario.</p>' : ''}
    ${change?.notes?.map(note => `<p class="notice">${html(note)}</p>`).join('') || ''}
    <div class="program-sections">${groups}</div><p class="source-row">${current.source ? link(current.source, 'Current catalog requirements') : ''}${link('https://creativeartsandmedia.wvu.edu/reed-school-of-media-and-communications/reed-undergraduate', 'Reed undergraduate programs')}</p></section>`;
  if ($('#curriculum')) $('#curriculum').onchange = event => { state.draft = event.target.value === 'draft'; renderPrograms(); };
  $('#program').onchange = event => { state.program = event.target.value; renderPrograms(showMap); $('#program').focus(); };
  if (showMap) {
    if (!state.maps.has(state.program)) state.maps.set(state.program, {});
    disconnectMap = mountCourseMap($('#course-map'), { program: current, rows: requirements, courses, history,
      selection: state.maps.get(state.program), html, openDetails: showCourse, usePathway: state.faculty ? null : useMapPathway });
  }
}

function useMapPathway(pathway) {
  state.formDraft = null;
  if (state.plan.advice?.major === JOURNALISM) {
    state.plan.advice.journalismPathway = pathway;
    const choices = Object.entries(state.plan.advice.electives || {});
    state.plan.advice.electives = Object.fromEntries(choices.filter(([key]) => !/^pathway-|^skills-/.test(key)));
  } else {
    state.plan.mapPathway = pathway;
  }
  save(planKey(), state.plan);
  location.hash = '#planner';
}

function courseOptions(restrictToPlan = false) {
  let available = state.faculty ? [...courses.values(), ...state.proposal.draftCourses] : [...courses.values()];
  const targets = [state.plan.major, state.plan.minor].filter(Boolean);
  if (restrictToPlan && !state.faculty && targets.length) {
    const eligible = new Set(state.data.requirements.filter(row => targets.includes(row.program)).map(row => row.code));
    available = available.filter(course => eligible.has(course.code));
  }
  return `<option value="">Select a course</option>${available.map(course => option(course.code, `${course.code} · ${course.title}`, '')).join('')}`;
}

function recommendation() {
  if (!state.plan.advice) return null;
  const input = { ...state.plan.advice, completed: state.plan.completed, programs: activePrograms(),
                  requirements: state.data.requirements, courses, history };
  return fitGraduation(input, state.plan.completedSlots, state.plan.earnedElectives);
}

function electiveSelect(choice) {
  const label = code => `${code} · ${courses.get(code).title}${choice.unlisted.includes(code) ? ' (no recent STAR listing)' : ''}`;
  const suggested = choice.options.filter(code => choice.suggested.includes(code));
  const others = choice.options.filter(code => !choice.suggested.includes(code)).sort();
  const group = (title, codes) => codes.length ? `<optgroup label="${title}">${codes.map(code => option(code, label(code), choice.code)).join('')}</optgroup>` : '';
  return `<label>${html(choice.label)}${choice.term ? ` · ${html(choice.term)}` : ''}<select data-elective-choice="${html(choice.id)}">${suggested.length && others.length ?
    group('Suggested for your interest', suggested) + group('Other courses that count', others) : choice.options.map(code => option(code, label(code), choice.code)).join('')}</select></label>`;
}

function journalismPathwayMarkup(result, input) {
  if (!result?.pathwayKey) return '';
  const path = journalismPathways[result.pathwayKey];
  const auto = journalismPathways[result.recommendedPathway];
  const choices = result.electiveOptions.filter(choice => choice.id.startsWith('pathway-'));
  const selectedCodes = new Set(choices.map(choice => choice.code));
  return `<section class="elective-options journalism-pathway" aria-labelledby="journalism-pathway-title">
    <h3 id="journalism-pathway-title">How Journalism pathways work</h3>
    <p>Pathways group electives by the kind of journalism you want to do. The pathway sets your suggestions. You can swap in any other upper-division JRL or MDIA course under “Choose your in-school electives.”</p>
    <label>Journalism pathway<select id="journalism-pathway">${option('', `Recommended for your interest · ${auto.title}`, input.journalismPathway || '')}${Object.entries(journalismPathways).map(([key, item]) => option(key, item.title, input.journalismPathway)).join('')}</select></label>
    <h4>${html(path.title)} courses</h4>
    <ul class="pathway-courses">${path.courses.map(item => {
      const entry = courses.get(item.code);
      if (item.pending) return `<li><span class="code">${html(item.code)}</span> ${html(item.title)} <span class="tag review">Proposed</span><div class="tiny">Available for planning once the course enters the catalog.</div></li>`;
      const planned = plannedPrerequisiteText(item.code);
      return `<li>${courseButton(item.code)} ${html(entry?.title || item.title)}${selectedCodes.has(item.code) ? ' <span class="tag">Selected</span>' : ''}
        ${entry?.prerequisites ? `<div class="tiny"><strong>Published prerequisites</strong> ${html(entry.prerequisites)}</div>` : ''}
        ${planned ? `<div class="tiny course-check">${html(planned)}</div>` : ''}</li>`;
    }).join('')}</ul>
    </section>`;
}

const noMinorLabel = major => /B\.S\.J\.$/.test(major || '') ? 'Undecided (15 credits reserved)' : 'Undecided or no minor';

function readAdvice(form) {
  const fields = Object.fromEntries(new FormData(form));
  return { major: fields.major, minor: fields.minor, primary: fields.primary, secondary: fields.secondary,
    start: `${fields.startSeason} ${fields.startYear}`, target: `${fields.targetSeason} ${fields.targetYear}`,
    limit: Number(fields.limit), totalLimit: Number(fields.totalLimit), summer: fields.summer === 'on' || fields.startSeason === 'Summer',
    allowSummer: fields.allowSummer === 'on', allowLoadAdjustment: fields.allowLoadAdjustment === 'on' };
}

function markOutdated() {
  const output = $('#recommendation-output');
  if (!output) return;
  const outdated = Boolean(state.formDraft) && Object.entries(state.formDraft).some(([key, value]) => value !== state.plan.advice[key]);
  output.classList.toggle('outdated', outdated);
  $('#outdated-notice').hidden = !outdated;
  for (const button of output.querySelectorAll('[data-add-recommendation], [data-export-plan]')) button.toggleAttribute('disabled', outdated);
}

function statusMarkup(degree, result) {
  if (degree.status === 'unresolved') return '<p class="notice">This plan does not meet every requirement by your graduation target. Review the unplaced credits and advising items below.</p>';
  if (degree.status === 'hold') return `<p class="notice">Every credit has a place, but ${html(result.review.map(item => item.code).join(', '))} cannot be cleared yet. See the reason under “Resolve before finalizing your schedule.”</p>`;
  if (degree.status === 'confirm') return '<p class="notice">Every credit has a place by your graduation target. Confirm the items below with your advisor.</p>';
  return '<p class="tiny">All planned credits fit by the selected deadline. Confirm future sections and degree clearance with your advisor.</p>';
}

function recommendationMarkup(currentResult) {
  if (state.faculty) return '';
  const fromMap = state.plan.mapPathway;
  const input = fromMap ? { ...state.plan.advice, major: JOURNALISM, minor: '', secondary: '',
    primary: ({ writing: 'reporting', broadcast: 'video', creative: 'visual' })[fromMap] } : state.plan.advice || {};
  const form = { ...input, ...state.formDraft };
  const result = fromMap ? null : currentResult;
  const degree = result?.degree ?? null;
  const majors = activePrograms().filter(program => program.type === 'Undergraduate major');
  const minorList = minorOptions(activePrograms(), form.major ?? state.plan.major);
  const year = Number(state.data.checkedThrough.slice(0, 4)) + 1;
  const majorsOptions = [option('', 'Choose a major', form.major), ...majors.map(row => option(row.name, row.name, form.major ?? state.plan.major))].join('');
  const minorsOptions = [option('', noMinorLabel(form.major ?? state.plan.major), form.minor), option('outside-reed', 'Minor outside Reed (advisor planning)', form.minor), ...minorList.map(row => option(row.name, row.name, form.minor))].join('');
  const selectedMajor = form.major ?? state.plan.major;
  const interestOptions = interestsFor(selectedMajor);
  const primary = normalizeInterest(selectedMajor, form.primary);
  const secondary = normalizeInterest(selectedMajor, form.secondary);
  const terms = degree?.terms.map(term => `<section class="sequence-term"><header><h3>${html(term.label)}</h3><span>${term.credits} credits total</span></header><ul>${term.entries.map(entry => {
    const course = courses.get(entry.code);
    return `<li><div class="sequence-title">${courseButton(entry.code)} <strong>${html(course.title)}</strong></div><p class="tiny">${entry.credits} ${entry.credits === 1 ? 'credit' : 'credits'} · ${html(entry.reason)}${entry.observed ? '' : entry.companion ? ' · Check the WVU schedule' : ' · Confirm term availability'}</p>${entry.why ? `<p class="sequence-why">${html(entry.why)}</p>` : ''}<p class="sequence-rule"><strong>Published prerequisites</strong> ${html(entry.prerequisites)}</p>${entry.plannedPrerequisites ? `<p class="sequence-prep">${html(entry.plannedPrerequisites)}</p>` : ''}${entry.preparation.length ? `<p class="sequence-prep"><strong>Preparation in this plan</strong> ${entry.preparation.map(item => `${html(item.code)} (${item.concurrent ? 'same term' : html(item.term.toLowerCase() === 'completed' ? 'completed' : item.term)})`).join(', ')}</p>` : ''}${entry.concurrentRule ? `<p class="sequence-prep">${html(entry.concurrentRule)}</p>` : ''}${entry.confirm ? '<p class="sequence-prep course-check">Confirm with your advisor. See the note at the top of this plan.</p>' : ''}${entry.checkCatalog ? '<p class="sequence-prep course-check">Confirm the catalog wording with your advisor.</p>' : ''}</li>`;
  }).join('')}${term.slots.map(slot => `<li class="credit-slot"><div class="sequence-title"><strong>${html(slot.title)}</strong></div><p class="tiny">${slot.credits} credits · ${html(slot.category)} slot</p>${slot.guidance ? `<p class="sequence-prep">${html(slot.guidance)}</p>` : ''}</li>`).join('')}</ul></section>`).join('') || '';
  const earnedForm = degree ? `<details class="credit-completion"${state.plan.creditEditorOpen ? ' open' : ''}><summary>Enter credits already completed outside the named courses</summary><form class="stack" id="earned-credits"><div class="credit-fields">
    <label>Other earned general elective credits<input name="elective-credits" type="number" min="0" max="120" value="${html(state.plan.earnedElectives || 0)}"></label>
    ${degree.slots.filter(slot => !slot.alsoCoveredBy).map(slot => `<label>${html(slot.title)}<input name="slot.${html(slot.id)}" type="number" min="0" max="${slot.credits}" value="${html(state.plan.completedSlots?.[slot.id] || 0)}"></label>`).join('')}</div><div><button class="btn">Apply completed credits</button></div></form></details>` : '';
  const electives = result?.electiveOptions.filter(choice => choice.options.length > 1) || [];
  const electiveMarkup = electives.length ? `<section class="elective-options" aria-label="In-school elective options"><h3>Choose your in-school electives</h3><p class="tiny">Each menu lists every course in this planner that the catalog allows for that requirement. Pick a course another menu is using and the two trade places. Changing one recalculates its prerequisites and term. Use Apply to my plan to save the updated sequence.</p><div class="credit-fields">${electives.map(electiveSelect).join('')}</div></section>` : '';
  return `<section class="panel pad recommendation"><h2>Get a recommended course of study</h2>
    <p class="muted">Choose your programs and interests to see named courses and the other credit slots needed for graduation.</p>
    ${journalismPathways[fromMap] ? `<p class="notice">${html(journalismPathways[fromMap].title)} selected from the course map. Build a recommendation to place it in your plan.</p>` : ''}
    <form id="get-advice" class="stack"><div class="recommend-grid">
      <label>Major<select name="major" id="recommend-major" required>${majorsOptions}</select></label>
      <label>Minor<select name="minor" id="recommend-minor">${minorsOptions}</select></label>
      <label>Primary interest<select name="primary" id="primary-interest" required>${option('', 'Choose an interest', primary)}${interestOptions.map(([key, info]) => option(key, info.label, primary)).join('')}</select></label>
      <label>Second interest<select name="secondary" id="secondary-interest">${option('', 'Optional', secondary)}${interestOptions.map(([key, info]) => option(key, info.label, secondary)).join('')}</select></label>
      <label>Start term<select name="startSeason">${['Spring', 'Summer', 'Fall'].map(season => option(season, season, form.start?.split(' ')[0] || 'Fall')).join('')}</select></label>
      <label>Start year<input name="startYear" type="number" min="2024" max="2050" value="${html(form.start?.split(' ')[1] || year)}" required></label>
      <label>Graduation target<select name="targetSeason">${['Spring', 'Summer', 'Fall'].map(season => option(season, season, form.target?.split(' ')[0] || 'Spring')).join('')}</select></label>
      <label>Graduation year<input name="targetYear" type="number" min="2024" max="2055" value="${html(form.target?.split(' ')[1] || year + 4)}" required></label>
      <label>Preferred named course credits per term<select name="limit">${[6, 9, 12].map(n => option(String(n), `Up to ${n} credits`, String(form.limit || 9))).join('')}</select></label>
      <label>Preferred credits per fall or spring<select name="totalLimit">${[12, 15, 16, 18].map(n => option(String(n), `Up to ${n} credits`, String(form.totalLimit || 15))).join('')}</select></label>
      <label class="check-label"><input type="checkbox" name="summer"${form.summer ? ' checked' : ''}>Include summer terms</label>
      <label class="check-label"><input type="checkbox" name="allowSummer"${form.allowSummer !== false ? ' checked' : ''}>Use summer if needed</label>
      <label class="check-label"><input type="checkbox" name="allowLoadAdjustment"${form.allowLoadAdjustment !== false ? ' checked' : ''}>Raise fall or spring load up to 18 if needed</label>
    </div><p class="tiny" id="recommend-eligibility">${input.major ? 'Minor choices follow current catalog eligibility.' : 'Choose a major to see eligible Reed minors.'}</p><div class="inline"><button class="btn primary">Build recommendation</button><span id="advice-error" role="alert"></span></div></form>
    ${result ? `<div class="separated" id="recommendation-output"><p class="notice" id="outdated-notice" role="status" hidden>Your choices have changed since this plan was built. Select Build recommendation to update it.</p><div class="sequence-heading"><div><h2>Recommended sequence</h2>${result.pathway ? `<p><strong>Journalism pathway:</strong> ${html(result.pathway)} <span class="tiny">Informal advising pathway</span></p>` : ''}${result.tracks.length ? `<p><strong>${result.tracks.length === 1 ? 'Suggested track or emphasis' : 'Suggested tracks'}:</strong> ${html(result.tracks.join(', '))}</p>` : ''}${degree.last ? `<p class="tiny">Graduation deadline ${html(input.target)} · Last planned term ${html(degree.last)}</p>` : ''}</div>${terms ? `<div class="plan-actions"><button class="btn primary" data-add-recommendation="yes">Apply to my plan</button>${exportButtons('recommended')}</div>` : ''}</div>
    ${statusMarkup(degree, result)}
    ${result.confirmations.length ? `<ul class="confirm-list">${result.confirmations.map(item => `<li><strong>${html(item.code)}</strong> ${html(item.message)}</li>`).join('')}</ul>` : ''}
    ${result.changes.length ? `<ul class="tiny">${result.changes.map(change => `<li>${html(change)}</li>`).join('')}</ul>` : ''}
    <div class="credit-summary"><div><strong>${degree.degreeCredits}</strong><span>Minimum degree credits</span></div><div><strong>${degree.earned}</strong><span>Recorded earned credits</span></div><div><strong>${degree.planned}</strong><span>Credits in the timeline</span></div>${degree.reserved ? `<div><strong>${degree.reserved}</strong><span>Credits on advising hold</span></div>` : ''}</div>
    ${earnedForm}
    ${journalismPathwayMarkup(result, input)}
    ${electiveMarkup}
    ${degree.notes.map((note, index) => `<p class="${degree.unplacedCredits && index === 0 ? 'notice' : 'tiny'}">${html(note)}</p>`).join('')}
    ${result.notes.filter(note => !note.startsWith('This sequence extends to ')).map(note => `<p class="tiny">${html(note)}</p>`).join('')}
    ${result.completed.length ? `<p class="tiny">Completed in this sequence: ${html(result.completed.join(', '))}</p>` : ''}
    ${degree.unplaced.length ? `<details class="credit-completion"><summary>Unplaced credit slots</summary><ul>${degree.unplaced.map(slot => `<li>${html(slot.title)} (${slot.credits} credits)</li>`).join('')}${degree.general ? `<li>General electives (${degree.general} credits)</li>` : ''}</ul></details>` : ''}
    <p class="tiny">A credit slot shows where to plan coursework with an advisor. ${link('https://registrar.wvu.edu/gef', 'WVU general education requirements')}</p>
    <div class="sequence-grid">${terms}</div>
    ${result.review.length ? `<div class="separated"><h3>Resolve before finalizing your schedule</h3>${result.review.map(item => `<div class="group">${courseButton(item.code)} <strong>${html(courses.get(item.code)?.title)}</strong><p class="sequence-rule"><strong>Prerequisites:</strong> ${html(item.prerequisites)}</p><p class="sequence-prep course-check">${html(item.reason)}</p></div>`).join('')}</div>` : ''}<p class="status" id="recommendation-status" role="status"></p></div>` : ''}</section>`;
}

function renderPlanner() {
  const result = state.faculty || state.plan.mapPathway ? null : recommendation();
  const uses = result?.degree.completedUses;
  const creditSlots = state.plan.creditSlots || {};
  const terms = [...new Set([...Object.keys(state.plan.terms), ...Object.keys(creditSlots)])].sort((a, b) => orderedTerm(a) - orderedTerm(b));
  const completed = new Map(state.plan.completed.map(row => [row.code, row]));
  const savedCourseTerms = new Map();
  for (const term of terms) for (const row of state.plan.terms[term] || []) if (!savedCourseTerms.has(row.code)) savedCourseTerms.set(row.code, term);
  const blocks = terms.map(term => {
    const rows = state.plan.terms[term] || [];
    const slots = creditSlots[term] || [];
    const planned = rows.map((row, index) => {
      const course = courses.get(row.code) || (state.faculty ? state.proposal.draftCourses.find(item => item.code === row.code) : null);
      const published = evaluatePrerequisite(course?.prerequisites || '', completed);
      const check = !course || state.faculty ? published : evaluatePrerequisite(planningRule(course, { major: state.plan.advice?.major || state.plan.major,
        minor: state.plan.advice?.minor || state.plan.minor, requirements: state.data.requirements }), completed);
      if (check.kind === 'clear' && published.kind !== 'clear') check.message = 'Course prerequisites covered in your plan. Confirm the full catalog rule with an advisor.';
      savedChecks.set(`${term}/${row.code}`, check.kind === 'clear' ? '' : check.message);
      const seen = (history.get(row.code) || []).some(offering => offering.season === term.split(' ')[0]);
      const advisory = !course ? 'This course is no longer listed in a current program.' : course.companion ? 'Check the WVU schedule for this course.' : seen ? 'STAR shows a previous listing in this season.' : 'STAR shows no previous listing in this season.';
      const accepted = upcomingCodes(row.code);
      const upcoming = accepted.join(' or ');
      const earlier = accepted.find(code => savedCourseTerms.has(code) && orderedTerm(savedCourseTerms.get(code)) < orderedTerm(term));
      const recorded = accepted.find(code => state.plan.completed.some(item => item.code === code && /^[ABC]/.test(item.grade)));
      const upcomingMessage = upcoming && (earlier ? `${earlier} precedes this course in ${savedCourseTerms.get(earlier)}.` : recorded ? `${recorded} is recorded as completed.` : `Place ${upcoming} in an earlier term for the planned requirement.`);
      const planned = upcomingMessage ? `${upcomingMessage} Effective term pending.` : plannedPrerequisiteText(row.code);
      return `<div class="plan-row"><div><strong>${html(row.code)}${course ? ` · ${html(course.title)}` : ''}</strong><small class="${check.kind === 'clear' ? 'muted' : 'course-check'}">${html(check.message)} ${advisory}</small>${planned ? `<small class="course-check">${html(planned)}</small>` : ''}</div><button class="btn" data-remove="${index}" data-term="${html(term)}">Remove</button></div>`;
    }).join('');
    for (const row of rows) completed.set(row.code, { code: row.code, grade: 'A' });
    const placeholderRows = slots.map((slot, index) => `<div class="plan-row"><div><strong>${html(slot.title)}</strong><small>${slot.credits} credits · ${html(slot.category)} slot</small></div><button class="btn" data-remove-slot="${index}" data-term="${html(term)}">Remove</button></div>`).join('');
    return `<section class="panel pad"><h2>${html(term)}</h2>${planned}${placeholderRows}${rows.length || slots.length ? '' : '<p class="muted">Choose a course to start this term.</p>'}<form class="inline" data-plan-term="${html(term)}"><label>Add course<select name="code" required>${courseOptions(true)}</select></label><button class="btn primary">Add course</button></form>${rows.length || slots.length ? '' : `<p><button class="btn" data-drop-term="${html(term)}">Remove empty term</button></p>`}</section>`;
  }).join('');
  const saved = state.faculty ? [] : savedPlan().terms;
  const savedCredits = saved.reduce((sum, term) => sum + term.credits, 0);
  const planFilters = state.faculty ? '' : `<div class="inline separated">${['major', 'minor'].map(type => `<label>Filter by ${type}<select data-plan-filter="${type}">${option('', `All ${type}s`, state.plan[type] || '')}${activePrograms().filter(row => row.type === `Undergraduate ${type}`).map(row => option(row.name, row.name, state.plan[type])).join('')}</select></label>`).join('')}</div>`;
  app.innerHTML = heading('My course plan', 'Get a recommended sequence, then adjust it around your completed courses and goals. Your plan is saved in this browser.') + recommendationMarkup(result) +
    `<div class="split"><div><section class="panel pad"><h2>Add a term</h2><form id="add-term" class="inline"><label>Season<select name="season">${['Spring','Maymester','Summer','Fall','Winter'].map(s => option(s,s,'Fall')).join('')}</select></label><label>Year<input name="year" type="number" min="2024" max="2050" value="2027" required></label><button class="btn primary">Add term</button></form>${planFilters}</section>${saved.length ? `<section class="panel pad"><h2>Your saved plan</h2><p class="tiny">${savedCredits} credits across ${saved.length} ${saved.length === 1 ? 'term' : 'terms'}. Downloads include your own changes.</p><div class="plan-actions">${exportButtons('saved')}</div></section>` : ''}${blocks}</div>
    <section class="panel pad"><h2>Completed courses</h2><form id="add-completed" class="inline"><label>Course code<input name="code" placeholder="MDIA 101" pattern=" *[A-Za-z]{2,6} *[0-9]{3}[A-Za-z]? *" title="Use a code such as MDIA 101" required></label><label>Grade<select name="grade">${['','A+','A','A-','B+','B','B-','C+','C','C-','D+','D','D-','F'].map(g => option(g,g || 'Unspecified','')).join('')}</select></label><button class="btn primary">Record course</button></form>
    <div class="separated">${state.plan.completed.map((row, i) => `<div class="plan-row"><span class="code">${html(row.code)}</span><div>${html(row.grade || 'Grade unspecified')}<small>${html(uses?.get(row.code) || (courses.has(row.code) || supportingCourses.has(row.code) || row.code === 'JRL 315S' ? 'Build a recommendation to see how this course counts.' : 'This code is not in the planner. Check it with your advisor.'))}</small></div><button class="btn" data-completed="${i}">Remove</button></div>`).join('') || '<p class="muted">Record prior coursework to check prerequisites.</p>'}</div><p class="tiny">Check section eligibility and program completion with your advisor or DegreeWorks. Future grades remain unverified.</p></section></div>`;
  markOutdated();
}

document.addEventListener('change', event => {
  if (event.target.id === 'journalism-pathway' && state.plan.advice?.major === JOURNALISM) {
    state.plan.advice.journalismPathway = event.target.value;
    const choices = Object.entries(state.plan.advice.electives || {});
    state.plan.advice.electives = Object.fromEntries(choices.filter(([key]) => !key.startsWith('pathway-') && !key.startsWith('skills-')));
    save(planKey(), state.plan);
    renderPlanner();
    $('#journalism-pathway')?.focus();
    return;
  }
  if (event.target.dataset.electiveChoice && state.plan.advice) {
    const id = event.target.dataset.electiveChoice;
    const choices = recommendation().electiveOptions;
    const before = choices.find(choice => choice.id === id).code;
    const other = choices.find(choice => choice.id !== id && choice.code === event.target.value);
    // Keep every current pick, so changing one menu leaves the others alone.
    state.plan.advice.electives = { ...state.plan.advice.electives, ...Object.fromEntries(choices.map(choice => [choice.id, choice.code])), [id]: event.target.value, ...(other ? { [other.id]: before } : {}) };
    save(planKey(), state.plan);
    renderPlanner();
    document.querySelector(`[data-elective-choice="${CSS.escape(id)}"]`)?.focus();
    return;
  }
  if (event.target.id === 'recommend-major') {
    const major = event.target.value;
    const minor = $('#recommend-minor');
    const previous = minor.value;
    const list = minorOptions(activePrograms(), major);
    minor.innerHTML = option('', noMinorLabel(major), previous) + option('outside-reed', 'Minor outside Reed (advisor planning)', previous) + list.map(row => option(row.name, row.name, previous)).join('');
    $('#recommend-eligibility').textContent = !major ? 'Choose a major to see eligible Reed minors.' :
      major === JOURNALISM ? 'Sport Communication is the jointly offered Reed minor option. You can also plan an eligible outside-Reed minor with your advisor.' :
      'Minor choices follow current catalog eligibility.';
    for (const [selector, placeholder] of [['#primary-interest', 'Choose an interest'], ['#secondary-interest', 'Optional']]) {
      const menu = $(selector);
      const previousInterest = normalizeInterest(major, menu.value);
      menu.innerHTML = option('', placeholder, previousInterest) + interestsFor(major).map(([key, info]) => option(key, info.label, previousInterest)).join('');
    }
    return;
  }
  const type = event.target.dataset.planFilter;
  if (!type) return;
  state.plan[type] = event.target.value;
  save(planKey(), state.plan);
  renderPlanner();
});

for (const type of ['input', 'change']) document.addEventListener(type, event => {
  const form = event.target.closest('#get-advice');
  if (!form) return;
  state.formDraft = readAdvice(form);
  $('#advice-error').textContent = '';
  if (state.plan.advice) markOutdated();
});

function renderUpdates() {
  const update = state.updates;
  app.innerHTML = heading('Maintain the tracker', 'Edit catalog records or request a new check against WVU’s official sources.') +
    (update ? `<div class="split"><section class="panel pad"><h2>Manual course edit</h2><form class="stack" id="manual">
    <label>Course code<input name="code" id="manual-code" placeholder="MDIA 101" required></label><label>Title<input name="title" required></label>
    <div class="inline"><label>Credits<input name="credits" placeholder="3 or 1–6" required></label><label>Catalog level<select name="level"><option>Undergraduate</option><option>Graduate</option></select></label></div>
    <label>Prerequisites and restrictions<textarea name="prerequisites" required></textarea></label><label>Enrollment notes<textarea name="note"></textarea></label><label>Source link<input type="url" name="source" placeholder="https://catalog.wvu.edu/…"></label><button class="btn primary">Save course edit</button></form></section>
    <div><section class="panel pad"><h2>Refresh official sources</h2><form class="stack" id="refresh"><label>Source<select name="source"><option value="star">STAR schedule</option><option value="catalog">WVU course catalog</option></select></label><label>Term code for STAR<input name="term" placeholder="202701 for Spring 2027" pattern="20[0-9]{2}(01|05|08)"></label><button class="btn primary">Run refresh</button></form><p class="tiny">STAR refreshes replace a term after validation. Catalog changes enter the review queue. Manual edits are preserved.</p></section>
    <section class="panel pad"><h2>Import manual edits</h2><p class="tiny">Download a template or export the matching tab from Google Sheets as CSV.</p><div class="inline"><a href="./data/course-edits-template.csv" download>Download CSV template</a><form id="import" class="inline"><label>CSV file<input type="file" name="csv" accept=".csv,text/csv" required></label><button class="btn">Import</button></form></div></section></div></div>
    <section class="panel pad"><h2>Edit a program requirement</h2><form class="stack" id="program-edit"><div class="inline"><label>Program<select name="program">${state.data.programs.map(program => option(program.name, program.name, '')).join('')}</select></label><label>Reed course<select name="code" required>${courseOptions()}</select></label><label>Action<select name="role"><option>Required</option><option>Selection option</option><option>Remove</option></select></label></div><div class="inline"><label>Track, if applicable<input name="track"></label><label>Selection rule, if applicable<input name="rule"></label><button class="btn primary">Save requirement</button></div></form></section>
    <section class="panel pad"><h2>Catalog review queue</h2><div class="stack">${(update.review || []).map(change => `<div class="group"><strong>${html(change.code)} · ${html(change.field)}</strong><p>${html(change.before || '—')} → ${html(change.after)}</p>${change.manual ? `<p class="notice">Manual value in use: ${html(change.manual)}</p>` : ''}${change.informational ? '' : `<button class="btn" data-accept="${html(change.id)}">Apply catalog change</button>`}</div>`).join('') || '<p class="muted">No catalog changes awaiting review.</p>'}</div></section>
    <section class="panel pad"><h2>Research exports</h2><div class="inline"><button class="btn" data-export="sections">Download section delivery CSV</button><button class="btn" data-export="aliases">Download earlier course-code CSV</button></div></section>
    <section class="panel pad"><h2>Recent updates</h2>${update.log.length ? `<ul>${update.log.map(row => `<li>${html(row.date)} · ${html(row.message)}</li>`).join('')}</ul>` : '<p class="muted">Updates made here will appear in this log.</p>'}</section>` : '<section class="panel pad"><h2>Local editing</h2><p>Open the planner through the local maintenance server to edit data and run source refreshes.</p></section>') +
    '<p class="status" id="update-status" role="status"></p>';
  if (update) $('#manual-code').onchange = event => {
    const code = event.target.value.trim().toUpperCase().replace(/\s+/g, ' ');
    const course = courses.get(code);
    if (course) for (const name of ['title', 'credits', 'level', 'prerequisites', 'note', 'source']) event.target.form.elements[name].value = course[name] ?? '';
  };
}

function exportResearch(kind) {
  const rows = kind === 'sections' ? [
    ['Course code', 'Session', 'STAR term', 'CRN', 'Section', 'Delivery format', 'STAR type', 'Location', 'Attributes', 'Source'],
    ...state.data.offerings.flatMap(row => row.sections.map(section => [row.code, row.label, row.term, section.crn,
      section.section, section.format, section.type, section.location, section.attributes, section.source])),
  ] : [
    ['Current code', 'Earlier code', 'Status', 'Evidence', 'Historical sessions', 'Catalog source', 'Archive source'],
    ...state.data.aliases.map(row => [row.code, row.historicalCode, row.status, row.evidence, row.sessions.join(', '), row.source, row.archiveSource]),
  ];
  downloadCsv(csvText(rows), kind === 'sections' ? 'reed-section-delivery.csv' : 'reed-earlier-course-codes.csv');
}

function downloadCsv(csv, name) {
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function savedPlan() {
  const slots = state.plan.creditSlots || {};
  const labels = [...new Set([...Object.keys(state.plan.terms), ...Object.keys(slots)])].sort((a, b) => orderedTerm(a) - orderedTerm(b));
  const terms = labels.map(label => {
    const rows = [...(state.plan.terms[label] || []).map(row => {
      const course = courses.get(row.code);
      return { code: row.code, title: course?.title || 'No longer listed', credits: course ? courseCredits(course) : 0, type: row.recommended ? 'Recommended' : 'Added by you', prerequisites: course?.prerequisites, check: savedChecks.get(`${label}/${row.code}`) || '' };
    }), ...(slots[label] || []).map(slot => ({ code: '', title: slot.title, credits: slot.credits, type: slot.category, check: slot.guidance }))];
    return { label, rows, credits: rows.reduce((sum, row) => sum + row.credits, 0) };
  }).filter(term => term.rows.length);
  return { title: 'My course plan', terms, completed: state.plan.completed, catalog: state.data.catalog,
    details: [['Major', state.plan.major || 'Not selected'], ['Minor', state.plan.minor || 'Undecided or outside Reed'], ['Credits planned', terms.reduce((sum, term) => sum + term.credits, 0)]],
    actions: terms.flatMap(term => term.rows.filter(row => /^Missing before/.test(row.check || '')).map(row => `${term.label}, ${row.code}: ${row.check}`)) };
}

function exportPlan(kind, source) {
  let plan;
  if (source === 'saved') plan = savedPlan();
  else {
    const result = recommendation();
    plan = recommendedPlan({ result, advice: state.plan.advice, courses, catalog: state.data.catalog, completed: state.plan.completed,
      interest: interestsFor(state.plan.advice.major).filter(([key]) => [state.plan.advice.primary, state.plan.advice.secondary].includes(key)).map(([, item]) => item.label).join(', ') });
  }
  if (kind === 'csv') {
    const major = (state.plan.major || 'plan').split(',')[0].toLowerCase().replace(/[^a-z]+/g, '-');
    downloadCsv(planCsv(plan), `reed-${source === 'saved' ? 'my' : 'recommended'}-plan-${major}.csv`);
    return;
  }
  $('#print-view').innerHTML = planPrintHtml(plan);
  window.print();
}

const exportButtons = source => `<button type="button" class="btn" data-export-plan="csv" data-source="${source}">Download spreadsheet</button><button type="button" class="btn" data-export-plan="print" data-source="${source}">Print or save PDF</button>`;

async function mutate(action, payload) {
  const status = $('#update-status');
  if (status) status.textContent = 'Working…';
  try {
    const result = await json(`./api/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    [state.data, state.updates] = await Promise.all([json('./api/data'), json('./api/status')]);
    indexData(); renderUpdates();
    $('#update-status').textContent = result.message;
  } catch (error) { if (status) status.textContent = error.message; }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.course) { showCourse(data.course); return; }
  if (data.page) { state.page += Number(data.page); renderResults(); return; }
  if (data.accept) { void mutate('approve', { id: data.accept }); return; }
  if (data.export && state.faculty) { exportResearch(data.export); return; }
  if (data.exportPlan && !state.faculty) { exportPlan(data.exportPlan, data.source); return; }
  if (data.addRecommendation && !state.faculty) {
    const result = recommendation();
    const full = result.degree;
    for (const [term, rows] of Object.entries(state.plan.terms)) {
      if (!rows.some(row => row.recommended)) continue;
      const manual = rows.filter(row => !row.recommended);
      if (manual.length) state.plan.terms[term] = manual;
      else delete state.plan.terms[term];
    }
    state.plan.creditSlots = {};
    const existing = new Set(Object.values(state.plan.terms).flat().map(row => row.code));
    let added = 0;
    for (const term of result.schedule) for (const entry of term.entries) {
      if (existing.has(entry.code)) continue;
      state.plan.terms[term.label] ??= [];
      state.plan.terms[term.label].push({ code: entry.code, recommended: true });
      existing.add(entry.code);
      added++;
    }
    let addedSlots = 0;
    for (const term of full.terms) for (const slot of term.slots) {
      state.plan.creditSlots[term.label] ??= [];
      state.plan.creditSlots[term.label].push(slot);
      addedSlots++;
    }
    save(planKey(), state.plan);
    renderPlanner();
    $('#recommendation-status').textContent = `Updated ${added} recommended courses and ${addedSlots} credit slots. Manually added courses kept their terms.`;
    return;
  }
  if (data.remove !== undefined) state.plan.terms[data.term].splice(Number(data.remove), 1);
  else if (data.removeSlot !== undefined) state.plan.creditSlots[data.term].splice(Number(data.removeSlot), 1);
  else if (data.completed !== undefined) state.plan.completed.splice(Number(data.completed), 1);
  else if (data.dropTerm) { delete state.plan.terms[data.dropTerm]; if (state.plan.creditSlots) delete state.plan.creditSlots[data.dropTerm]; }
  else return;
  save(planKey(), state.plan); renderPlanner();
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.method === 'dialog') return;
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(form));
  if (form.id === 'manual') { await mutate('course', fields); return; }
  if (form.id === 'program-edit') { await mutate('program', fields); return; }
  if (form.id === 'refresh') { await mutate('refresh', fields); return; }
  if (form.id === 'import') { await mutate('import', { csv: await fields.csv.text() }); return; }
  if (form.id === 'get-advice' && !state.faculty) {
    const advice = readAdvice(form);
    const { start, target } = advice;
    if (orderedTerm(target) < orderedTerm(start)) { $('#advice-error').textContent = 'Choose a graduation target at or after your starting term.'; return; }
    state.plan.advice = { ...advice,
                          journalismPathway: fields.major === JOURNALISM ? state.plan.mapPathway || (state.plan.advice?.major === JOURNALISM ? state.plan.advice.journalismPathway : '') : '',
                          electives: state.plan.advice?.major === fields.major && normalizeInterest(fields.major, state.plan.advice?.primary) === fields.primary && normalizeInterest(fields.major, state.plan.advice?.secondary) === fields.secondary ? state.plan.advice.electives : {} };
    state.plan.major = fields.major;
    state.plan.minor = fields.minor === 'outside-reed' ? '' : fields.minor;
    delete state.plan.mapPathway;
    state.formDraft = null;
  } else if (form.id === 'earned-credits' && !state.faculty) {
    state.plan.earnedElectives = Number(fields['elective-credits']) || 0;
    state.plan.completedSlots = Object.fromEntries(Object.entries(fields).filter(([key]) => key.startsWith('slot.')).map(([key, value]) => [key.slice(5), Number(value) || 0]));
    state.plan.creditEditorOpen = true;
  } else if (form.id === 'add-term') state.plan.terms[`${fields.season} ${fields.year}`] ??= [];
  else if (form.id === 'add-completed') {
    const code = normalizeCode(fields.code);
    if (!code) return;
    state.plan.completed = state.plan.completed.filter(row => row.code !== code);
    state.plan.completed.push({ code, grade: fields.grade });
  } else if (form.dataset.planTerm) {
    const term = state.plan.terms[form.dataset.planTerm] ??= [];
    if ((courses.has(fields.code) || (state.faculty && state.proposal.draftCourses.some(course => course.code === fields.code))) && !term.some(row => row.code === fields.code)) term.push({ code: fields.code });
  } else return;
  save(planKey(), state.plan); renderPlanner();
});

try {
  const localMode = document.body.hasAttribute('data-local');
  const [local, proposal, updates] = localMode ? await Promise.all([json('./api/data').catch(() => null), json('./data/proposal.json').catch(() => null), json('./api/status').catch(() => null)]) : [null, null, null];
  state.data = local ?? await json('./data/catalog.json');
  state.proposal = proposal ?? { programs: {}, removedMinors: [], draftCourses: [] };
  state.updates = updates;
  $('#faculty-toggle').hidden = !updates;
  $('#faculty-toggle').onclick = event => {
    state.faculty = !state.faculty;
    state.draft = false;
    state.formDraft = null;
    state.plan = read(planKey(), { completed: [], terms: {} });
    event.currentTarget.textContent = state.faculty ? 'Student view' : 'Faculty preview';
    $('nav a[href="#updates"]').hidden = !state.faculty;
    indexData(); render();
  };
  indexData(); render();
  window.addEventListener('hashchange', () => { if (dialog.open) dialog.close(); render(); });
} catch (error) { app.innerHTML = `<p class="notice">The planner could not load. ${html(error.message)}</p>`; }
