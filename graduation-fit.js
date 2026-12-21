import { fullDegreePlan } from './degree-plan.js';
import { recommendStudy } from './recommendations.js';

export function fitGraduation(input, completedSlots, earnedElectives) {
  const base = { summer: Boolean(input.summer || input.start.startsWith('Summer')),
                 limit: Number(input.limit || 9), totalLimit: Number(input.totalLimit || 15) };
  const variants = [base, { ...base, compact: true }, { ...base, compact: true, optimize: true }];
  const summerOptions = !base.summer && input.allowSummer !== false ? [false, true] : [base.summer];
  const loads = input.allowLoadAdjustment === false ? [base.totalLimit] : [...new Set([base.totalLimit, 15, 16, 18])].filter(value => value >= base.totalLimit).sort((a, b) => a - b);
  for (const summer of summerOptions) for (const totalLimit of loads) {
    for (const limit of [...new Set([base.limit, Math.min(12, totalLimit), Math.min(15, totalLimit)])]) {
      if (limit < base.limit) continue;
      variants.push({ summer, limit, totalLimit, compact: true, optimize: false });
      variants.push({ summer, limit, totalLimit, compact: true, optimize: true });
    }
  }
  const seen = new Set();
  let best = null;
  for (const variant of variants) {
    const key = JSON.stringify([variant.summer, variant.limit, variant.totalLimit, !!variant.compact, !!variant.optimize]);
    if (seen.has(key)) continue;
    seen.add(key);
    const variantInput = { ...input, ...variant };
    const result = recommendStudy(variantInput);
    if (!result) return null;
    const degree = fullDegreePlan({ advice: variantInput, recommendation: result, courses: input.courses, completedSlots, earnedElectives });
    const changes = [];
    if (!base.summer && variant.summer && degree.terms.some(term => term.label.startsWith('Summer'))) changes.push('Uses summer coursework');
    if (degree.terms.some(term => !term.label.startsWith('Summer') && term.credits > base.totalLimit)) {
      const peak = Math.max(...degree.terms.filter(term => !term.label.startsWith('Summer')).map(term => term.credits));
      changes.push(`Uses up to ${peak} credits in a fall or spring term`);
    }
    if (degree.terms.some(term => term.entries.reduce((sum, row) => sum + row.credits, 0) > base.limit)) changes.push('Moves more major or minor credits into selected terms');
    if (variant.optimize) changes.push('Prioritizes electives or tracks that are easier to place by the deadline');
    const attempt = { ...result, degree, changes };
    const issue = degree.unplacedCredits + (degree.reserved * 2) + (result.minorNeedsReview ? 1 : 0);
    if (!best || issue < best.issue || (issue === best.issue && changes.length < best.result.changes.length)) best = { issue, result: attempt };
    if (!issue) return attempt;
  }
  return best?.result || null;
}
