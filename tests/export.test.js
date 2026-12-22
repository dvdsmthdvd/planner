import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planCsv, planPrintHtml, recommendedPlan } from '../plan-export.js';
import { all, courses, data } from './helpers.js';

test('exports every planned credit and escapes unsafe text', () => {
  for (const { major, plan: result } of all) {
    const plan = recommendedPlan({ result, advice: { major, minor: '', target: 'Spring 2031' }, courses, interest: '=HYPERLINK("x")', catalog: data.catalog, completed: [] });
    assert.equal(plan.terms.flatMap(term => term.rows).reduce((sum, row) => sum + row.credits, 0), 120);
    const csv = planCsv(plan);
    for (const term of result.schedule) for (const row of term.entries) assert.ok(csv.includes(`"${term.label}","${row.code}"`));
    assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
    assert.ok(!planPrintHtml({ ...plan, title: '<script>' }).includes('<script>'));
  }
});
