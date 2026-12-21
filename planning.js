const codePattern = /\b[A-Z]{2,6}\s+\d{3}[A-Z]?\b/g;
const rank = ['F', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];

const parsedRules = new Map();

export function parsePrerequisite(text) {
  if (!parsedRules.has(text)) parsedRules.set(text, parseRule(text));
  return parsedRules.get(text);
}

function parseRule(text) {
  const connected = text.match(codePattern) || [];
  if (!connected.length || /\b(?:concurrent|conc|permission|consent|standing|approval|major|minor|program)\b/i.test(text)) return null;
  const condition = text.match(/^(.*?)(?:\s+with (?:a )?minimum grades? of ([ABCDF][+-]?)(?: in (?:each|all))?)?\.?$/i);
  if (!condition) return null;
  const [, base, minimum] = condition;
  if (/ of /i.test(base)) return null;
  const tokens = base.match(/\b[A-Z]{2,6}\s+\d{3}[A-Z]?\b|\band\b|\bor\b|[()]/gi) || [];
  if (tokens.join('').replace(/\s/g, '').toUpperCase() !== base.replace(/\s/g, '').toUpperCase()) return null;
  if (!base.includes('(') && /\band\b/i.test(base) && /\bor\b/i.test(base)) return null;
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
        values.push({ code: token.toUpperCase() });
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
    return values.length === 1 ? values[0] : { operator: operators[0], items: values };
  }
  try {
    return { expression: group(), minimum: minimum?.toUpperCase() || '' };
  } catch {
    return null;
  }
}

export function evaluatePrerequisite(text, completed) {
  if (text === 'None listed') return { kind: 'clear', message: 'No catalog prerequisite listed.' };
  const parsed = parsePrerequisite(text);
  if (!parsed) return { kind: 'review', message: 'Review the catalog rule with an advisor.' };
  function satisfied(node) {
    if (node.code) {
      const record = completed.get(node.code);
      return Boolean(record && record.grade !== 'F' && (!parsed.minimum || (record.grade && rank.indexOf(record.grade) >= rank.indexOf(parsed.minimum))));
    }
    return node.operator === 'or' ? node.items.some(satisfied) : node.items.every(satisfied);
  }
  function missing(node) {
    if (node.code) return node.code;
    return node.operator === 'or' ? node.items.map(missing).join(' or ') : node.items.filter(item => !satisfied(item)).map(missing).join('; and ');
  }
  return satisfied(parsed.expression) ? { kind: 'clear', message: 'Listed course prerequisites covered in your plan.' } :
    { kind: 'check', message: `Missing before this term: ${missing(parsed.expression)}${parsed.minimum ? ` (minimum grade ${parsed.minimum})` : ''}.` };
}

export function orderedTerm(label) {
  const [season, year] = label.split(' ');
  return Number(year) * 10 + ['Spring', 'Maymester', 'Summer', 'Fall', 'Winter'].indexOf(season);
}
