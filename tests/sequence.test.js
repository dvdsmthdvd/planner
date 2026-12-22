import assert from 'node:assert/strict';
import { test } from 'node:test';
import { all, build, labels, majors, termOf } from './helpers.js';
import { interestsFor } from '../recommendations.js';

const number = code => Number(code.match(/\d{3}/)[0]);

for (const { name, plan } of all) test(`${name} builds up to the capstone`, () => {
  const at = new Map(plan.schedule.flatMap(term => term.entries.map(row => [row.code, labels.indexOf(term.label)])));
  const upper = [...at].filter(([code]) => number(code) >= 300);
  assert.ok(upper.every(([, term]) => term >= 3), 'no 300- or 400-level course before sophomore spring');
  assert.ok(upper.filter(([, term]) => term >= 4).length / upper.length >= .8, 'at least 80% of upper-division courses in junior and senior years');
  const finish = at.get(plan.capstone) ?? 7;
  const skills = plan.skills.filter(code => at.has(code));
  assert.ok(skills.every(code => finish - at.get(code) <= 4), 'relevant skills fall within four terms of the capstone');
  assert.ok(skills.some(code => finish - at.get(code) === 1), 'a relevant skill comes in the term before the capstone');
  assert.ok((at.get('MDIA 215S') ?? 0) <= 2 && (at.get('MDIA 225S') ?? 0) <= 3, 'gateway courses come early');
});

for (const { name, plan } of all) test(`${name} places GEFs and outside work early`, () => {
  const slots = plan.degree.terms.flatMap(term => term.slots.map(slot => ({ ...slot, term: labels.indexOf(term.label) })));
  assert.ok(slots.filter(slot => /^gef[1-7]/.test(slot.id)).every(slot => slot.term <= 3), 'GEF 1-7 finish by the end of sophomore year');
  const minor = slots.filter(slot => slot.id.startsWith('minor-'));
  assert.deepEqual(minor.map(slot => slot.id), minor.map((_, index) => `minor-${index + 1}`));
  if (minor.length) assert.ok(minor[0].term <= 3);
  for (const term of plan.degree.terms) assert.ok(term.entries.length || term.slots.some(slot => slot.category !== 'General elective'), `${term.label} is not only electives`);
});

test('video courses run in order', () => {
  const plans = [...all.map(row => row.plan), ...majors.flatMap(major => interestsFor(major).map(([primary]) => build({ major, primary, target: 'Spring 2030' })))];
  for (const [first, next] of [['JRL 235S', 'MDIA 340S'], ['JRL 235S', 'JRL 237S']]) for (const plan of plans) {
    if (termOf(plan, next) < 0 || next === 'JRL 237S' && termOf(plan, first) < 0) continue;
    assert.ok(termOf(plan, first) >= 0 && termOf(plan, first) < termOf(plan, next), `${first} before ${next}`);
  }
});
