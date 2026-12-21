const codePattern = /\b[A-Z]{2,6}\s+\d{3}[A-Z]?\b/g;
const rank = ['F', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];

export function evaluatePrerequisite(text, completed) {
  if (text === 'None listed') return { kind: 'clear', message: 'No catalog prerequisite listed.' };
  const connected = text.match(codePattern) || [];
  const other = { kind: 'review', message: 'Review the catalog rule with an advisor.' };
  if (!connected.length || /\b(?:concurrent|conc|permission|consent|standing|approval|major|minor|program)\b/i.test(text)) return other;
  const condition = text.match(/^(.*?)(?:\s+with (?:a )?minimum grades? of ([ABCDF][+-]?)(?: in (?:each|all))?)?\.?$/i);
  if (!condition) return other;
  const [, base, minimum] = condition;
  if (/ of /i.test(base)) return other;
  const tokens = base.match(/\b[A-Z]{2,6}\s+\d{3}[A-Z]?\b|\band\b|\bor\b|[()]/gi) || [];
  if (tokens.join('').replace(/\s/g, '').toUpperCase() !== base.replace(/\s/g, '').toUpperCase()) return other;
  if (!base.includes('(') && /\band\b/i.test(base) && /\bor\b/i.test(base)) return other;
  let index = 0;
  function group(nested = false) {
    const values = [];
    const operators = [];
    while (index < tokens.length) {
      const token = tokens[index++];
      if (token === ')') throw new Error('Unexpected closing parenthesis');
      if (token === '(') values.push(group(true));
      else {
        if (!token.match(codePattern)) throw new Error('Expected course');
        const record = completed.get(token.toUpperCase());
        values.push(record && (!minimum || (record.grade && rank.indexOf(record.grade) >= rank.indexOf(minimum.toUpperCase()))));
      }
      const next = tokens[index++];
      if (next === ')') {
        if (!nested) throw new Error('Unexpected closing parenthesis');
        return reduce(values, operators);
      }
      if (next === undefined) {
        if (nested) throw new Error('Expected closing parenthesis');
        return reduce(values, operators);
      }
      if (!/^(and|or)$/i.test(next)) throw new Error('Expected connector');
      operators.push(next.toLowerCase());
    }
    throw new Error('Incomplete rule');
  }
  function reduce(values, operators) {
    if (new Set(operators).size > 1) throw new Error('Ambiguous precedence');
    return operators[0] === 'or' ? values.some(Boolean) : values.every(Boolean);
  }
  try {
    return group() ? { kind: 'clear', message: 'Listed course prerequisites covered in your plan.' } :
      { kind: 'check', message: `Check prior coursework${minimum ? ` and the ${minimum} minimum grade` : ''}.` };
  } catch {
    return other;
  }
}

export function orderedTerm(label) {
  const [season, year] = label.split(' ');
  return Number(year) * 10 + ['Spring', 'Maymester', 'Summer', 'Fall', 'Winter'].indexOf(season);
}
