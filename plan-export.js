const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function csvText(rows) {
  return rows.map(row => row.map(value => {
    const text = String(value ?? '');
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
}

// One shape for the recommended plan and the student's saved plan.
export function recommendedPlan({ result, advice, courses, interest, catalog, completed }) {
  const { degree } = result;
  return {
    title: 'Recommended course plan', completed, catalog,
    details: [['Major', advice.major], ['Minor', advice.minor === 'outside-reed' ? 'Outside Reed' : advice.minor || 'Undecided'],
      ['Interest', interest], ...(result.pathway ? [['Journalism pathway', result.pathway]] : []), ...(result.tracks.length ? [['Track or emphasis', result.tracks.join(', ')]] : []),
      ['Graduation target', advice.target], ['Credits earned', degree.earned], ['Credits planned', degree.planned]],
    terms: degree.terms.map(term => ({ label: term.label, credits: term.credits, rows: [
      ...term.entries.map(entry => ({ code: entry.code, title: courses.get(entry.code).title, credits: entry.credits, type: entry.reason, why: entry.why,
        prerequisites: entry.prerequisites, check: [entry.confirm, entry.plannedPrerequisites, entry.observed ? '' : 'Confirm term availability.'].filter(Boolean).join(' ') })),
      ...term.slots.map(slot => ({ code: '', title: slot.title, credits: slot.credits, type: slot.category, check: slot.guidance })),
    ] })),
    actions: [...result.confirmations.map(item => `${item.code}: ${item.message}`), ...result.review.map(item => `${item.code}: ${item.reason}`),
      ...degree.unplaced.map(slot => `Not placed: ${slot.title} (${slot.credits} credits)`), ...(degree.general ? [`Not placed: general electives (${degree.general} credits)`] : [])],
  };
}

export function planCsv(plan) {
  return csvText([
    [plan.title], ...plan.details, ['WVU catalog', plan.catalog], [],
    ['Term', 'Course', 'Title or requirement', 'Credits', 'Type', 'Why it is here', 'Published prerequisites', 'Check with advisor'],
    ...plan.terms.flatMap(term => term.rows.map(row => [term.label, row.code, row.title, row.credits, row.type, row.why, row.prerequisites, row.check])),
    ...(plan.completed.length ? [[], ['Completed course', 'Grade'], ...plan.completed.map(row => [row.code, row.grade || 'Unspecified'])] : []),
    ...(plan.actions.length ? [[], ['Resolve with your advisor'], ...plan.actions.map(item => [item])] : []),
    [], ['This plan is advisory. Confirm sections, credit overlap, and graduation clearance in DegreeWorks.'],
  ]);
}

export function planPrintHtml(plan) {
  return `<h1>${escape(plan.title)}</h1><p>${plan.details.map(([label, value]) => `<strong>${escape(label)}:</strong> ${escape(value)}`).join(' &nbsp; ')}</p>
    ${plan.actions.length ? `<h2>Resolve with your advisor</h2><ul>${plan.actions.map(item => `<li>${escape(item)}</li>`).join('')}</ul>` : ''}
    ${plan.completed.length ? `<p><strong>Completed:</strong> ${plan.completed.map(row => `${escape(row.code)} (${escape(row.grade || 'no grade')})`).join(', ')}</p>` : ''}
    <div class="print-terms">${plan.terms.map(term => `<section><h2>${escape(term.label)} <span>${term.credits} credits</span></h2><table><tbody>${term.rows.map(row =>
      `<tr><td>${row.code ? `<strong>${escape(row.code)}</strong> ` : ''}${escape(row.title)}${row.why ? `<small>${escape(row.why)}</small>` : ''}</td><td>${row.credits}</td></tr>`).join('')}</tbody></table></section>`).join('')}</div>
    <p>WVU catalog ${escape(plan.catalog)}. This plan is advisory. Confirm sections, credit overlap, and graduation clearance in DegreeWorks.</p>`;
}
