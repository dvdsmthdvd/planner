import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planningRule } from '../catalog-rules.js';
import { normalizeCode } from '../completed-credit.js';
import { evaluatePrerequisite, orderedTerm } from '../planning.js';
import { ADPR, all, build, courses, data, IMC, majors, MDMS, named, requirements } from './helpers.js';
import { interestsFor } from '../recommendations.js';

const slotIds = plan => plan.degree.terms.flatMap(term => term.slots.map(slot => slot.id));
const taken = rows => rows.map(([code, grade]) => ({ code, grade }));

for (const { name, major, info, plan } of all) test(`${name} accounts for 120 credits with only documented holds`, () => {
  assert.equal(plan.degree.planned + plan.degree.earned, 120);
  assert.equal(plan.degree.unplacedCredits, 0);
  assert.deepEqual(plan.gaps, []);
  assert.deepEqual(plan.review.map(row => row.code), major === MDMS ? ['MDIA 485S'] : []);
  assert.equal(plan.degree.status, major === MDMS ? 'hold' : plan.confirmations.length ? 'confirm' : 'fits');
  if (major === IMC) assert.deepEqual(plan.tracks, info.tracks.slice(0, 1), 'keeps the chosen track');
  assert.equal(new Set(named(plan)).size, named(plan).length, 'no repeated course');
});

test('prerequisites are met in order in every plan', () => {
  for (const { major, name, plan } of all) {
    const done = new Map();
    for (const term of plan.schedule) {
      for (const row of term.entries) assert.equal(evaluatePrerequisite(planningRule(courses.get(row.code), { major, requirements }), done).kind, 'clear', `${name} ${row.code}`);
      for (const row of term.entries) done.set(row.code, { grade: 'A' });
    }
  }
});

test('other start terms, minors, and faster timelines still work', () => {
  for (const major of majors) {
    const primary = interestsFor(major)[0][0];
    for (const [start, target] of [['Spring 2027', 'Fall 2030'], ['Fall 2027', 'Spring 2030'], ['Spring 2027', 'Spring 2031']]) {
      const plan = build({ major, primary, start, target });
      assert.equal(plan.degree.unplacedCredits, 0, `${major} ${start}`);
      assert.ok(plan.degree.terms.every(term => orderedTerm(term.label) <= orderedTerm(target) && term.credits <= 18));
    }
    assert.equal(build({ major, primary, minor: 'Sport Communication' }).degree.unplacedCredits, 0, `${major} with a minor`);
  }
});

test('an impossible deadline is reported', () => {
  const plan = build({ major: ADPR, primary: 'adCreative', target: 'Fall 2027', allowSummer: false, allowLoadAdjustment: false, totalLimit: 12 });
  assert.equal(plan.degree.status, 'unresolved');
  assert.ok(plan.degree.unplacedCredits > 0);
});

test('ADPR 421S clears IMC 459 and always asks for confirmation', () => {
  const done = new Map([['ADPR 421S', { grade: 'B' }]]);
  const capstone = courses.get('IMC 459');
  assert.equal(evaluatePrerequisite(capstone.prerequisites, done).kind, 'check');
  assert.equal(evaluatePrerequisite(planningRule(capstone, { major: IMC }), done).kind, 'clear');
  assert.match(build({ major: IMC, primary: 'imcSocial' }).confirmations[0].message, /ADPR 421S meets the ADPR 421/);
});

test('minor-only courses need a matching interest and a confirmation', () => {
  assert.equal(evaluatePrerequisite(planningRule(courses.get('PR 431'), { major: ADPR, requirements }), new Map()).kind, 'review');
  assert.deepEqual(build({ major: IMC, primary: 'imcEntertainment' }).confirmations.map(row => row.code).sort(), ['IMC 459', 'PR 431', 'PR 432', 'PR 433']);
  for (const { info, plan } of all.filter(row => row.major === MDMS)) for (const track of ['Entertainment Media', 'Public Relations'])
    if (!info.tracks.includes(track)) assert.ok(!plan.tracks.includes(track), info.label);
});

test('completed courses fill matching requirements once', () => {
  const completed = taken([['ENGL 101', 'B'], ['STAT 111', 'C'], ['HIST 153', 'D'], ['PSYC 101', 'A'], ['SOC 101', 'B']]);
  const plan = build({ major: ADPR, primary: 'adCreative', completed });
  assert.equal(plan.degree.earned, 15);
  assert.equal(plan.degree.planned, 105);
  for (const id of ['gef1a', 'statistics', 'history', 'social-intro']) assert.ok(!slotIds(plan).includes(id), id);
  assert.match(plan.degree.completedUses.get('SOC 101'), /elective/);
  assert.equal(build({ major: ADPR, primary: 'adCreative', completed }, { gef1a: 3 }).degree.earned, 15, 'manual entry does not double count');
});

test('unknown, failed, ungraded, and below-minimum courses earn no credit', () => {
  const plan = build({ major: ADPR, primary: 'adCreative', completed: taken([['ZZZZ 999', 'A'], ['ENGL 101', 'F'], ['ENGL 102', ''], ['ADPR 215', 'D']]) });
  assert.equal(plan.degree.earned, 0);
  assert.ok(named(plan).includes('ADPR 215'));
  assert.match(plan.degree.completedUses.get('ZZZZ 999'), /Not counted/);
});

test('course codes and prerequisite messages', () => {
  assert.equal(normalizeCode(' mdia101 '), 'MDIA 101');
  assert.equal(normalizeCode('101'), '');
  const rule = '(ADV 315S or PR 324S) and ADPR 421S with a minimum grade of C- in each';
  assert.match(evaluatePrerequisite(rule, new Map([['ADV 315S', { grade: 'B' }]])).message, /ADPR 421S \(minimum grade C-\)/);
  assert.equal(evaluatePrerequisite('MDIA 101', new Map([['MDIA 101', { grade: 'F' }]])).kind, 'check');
  for (const unclear of ['JRL 215 or MDIA 215 and MDIA 225', 'JRL 215 or consent', '(JRL 215 or MDIA 215'])
    assert.equal(evaluatePrerequisite(unclear, new Map([['JRL 215', { grade: 'A' }]])).kind, 'review');
});

test('catalog data names a course for every coded requirement', () => {
  for (const row of requirements) if (row.code) assert.ok(courses.has(row.code), row.code);
  assert.ok(data.programs.every(row => row.type.startsWith('Undergraduate')));
});
