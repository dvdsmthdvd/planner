import assert from 'node:assert/strict';
import { test } from 'node:test';
import { all, build, courses, JOURNALISM, named, picks } from './helpers.js';
import { plannedPrerequisiteText } from '../degree-plan.js';
import { interestsFor } from '../recommendations.js';

const journalism = interestsFor(JOURNALISM).map(([key]) => key);

for (const { name, major, primary, plan } of all) test(`${name} accepts every listed elective`, () => {
  for (const choice of plan.electiveOptions) for (const code of choice.options) {
    const electives = { ...picks(plan), [choice.id]: code };
    const other = plan.electiveOptions.find(item => item.id !== choice.id && item.code === code);
    if (other) electives[other.id] = choice.code;
    const changed = build({ major, primary, electives });
    assert.equal(picks(changed)[choice.id], code, `${choice.id} keeps ${code}`);
    assert.equal(changed.degree.planned, 120, code);
    assert.notEqual(changed.degree.status, 'unresolved', code);
    assert.equal(changed.electiveOptions.length, plan.electiveOptions.length, 'no menu disappears');
  }
});

test('Journalism skills use one 3-credit course', () => {
  for (const primary of journalism) {
    const plan = build({ major: JOURNALISM, primary });
    const skills = plan.electiveOptions.filter(choice => choice.id.startsWith('skills-'));
    assert.deepEqual(skills.map(choice => courses.get(choice.code).credits), [3]);
    const small = named(plan).filter(code => courses.get(code).credits === 1);
    assert.ok(small.every(code => code === 'JRL 235S'), `only a prerequisite may be 1 credit: ${small}`);
  }
});

test('finished 1-credit skills courses still count', () => {
  const completed = ['JRL 230S', 'JRL 238S', 'JRL 240S'].map(code => ({ code, grade: 'B' }));
  const plan = build({ major: JOURNALISM, primary: 'reporting', completed });
  assert.equal(plan.degree.earned, 3);
  assert.ok(!plan.electiveOptions.some(choice => choice.id.startsWith('skills-')));
});

test('MDIA 320S and MDIA 340S can be taken together and add only JRL 235S', () => {
  const plan = build({ major: JOURNALISM, primary: 'reporting', electives: { 'skills-1': 'JRL 325S', 'pathway-1': 'MDIA 320S', 'pathway-2': 'MDIA 340S' } });
  for (const code of ['MDIA 320S', 'MDIA 340S', 'JRL 235S']) assert.ok(named(plan).includes(code), code);
  assert.ok(!named(plan).includes('JRL 335S'));
});

test('Journalism pathways suggest electives without limiting them', () => {
  for (const primary of journalism) for (const choice of build({ major: JOURNALISM, primary }).electiveOptions.filter(item => item.id.startsWith('pathway-')))
    assert.ok(choice.options.length > 15 && choice.suggested.length <= 3);
});

test('interests lead to relevant, explained choices', () => {
  const creative = all.find(row => row.primary === 'adCreative').plan.schedule.flatMap(term => term.entries);
  assert.ok(creative.some(row => row.code === 'ADV 309' && /interest in creative advertising/.test(row.why)));
  assert.ok(!creative.some(row => row.code === 'JRL 325S'));
  const sports = all.filter(row => row.major.startsWith('Sports')).map(row => row.plan.electiveOptions.filter(choice => /elective/i.test(choice.label)).map(choice => choice.code).sort().join());
  assert.equal(new Set(sports).size, sports.length);
});

test('JRL 235S or JRL 315S is listed and accepted wherever JRL 235S is a prerequisite', () => {
  const listed = [...courses.values()].filter(course => /JRL 235S/.test(course.prerequisites)).map(course => course.code);
  assert.deepEqual(listed.sort(), ['JRL 380S', 'JRL 386S'], 'review the planned text when the catalog changes');
  for (const code of ['MDIA 340S', ...listed]) {
    assert.match(plannedPrerequisiteText(code), /^JRL 235S or JRL 315S /);
    assert.match(plannedPrerequisiteText(code), /Planned prerequisite/);
    assert.ok(!/JRL 315S/.test(courses.get(code).prerequisites), 'published text stays as the catalog has it');
  }
  const completed = [{ code: 'JRL 315S', grade: 'B' }];
  for (const [major, primary, code] of [[JOURNALISM, 'television', 'MDIA 340S'], [JOURNALISM, 'television', 'JRL 386S'], ['Sports and Adventure Media, B.S.J.', 'adventureVideo', 'JRL 380S']]) {
    assert.ok(named(build({ major, primary })).includes('JRL 235S'), 'JRL 235S is scheduled by default');
    const plan = build({ major, primary, completed });
    const entry = plan.schedule.flatMap(term => term.entries).find(row => row.code === code);
    assert.ok(entry.preparation.some(item => item.code === 'JRL 315S'), code);
    assert.equal(plan.degree.earned, 0);
    if (major === JOURNALISM) assert.ok(!named(plan).includes('JRL 235S'));
  }
});
