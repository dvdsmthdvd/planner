const SCHOOL_CORE = new Set(['MDIA 101', 'MDIA 215S', 'MDIA 225S', 'MDIA 328', 'MDIA 401', 'MDIA 427', 'MDIA 455']);
const IMC = 'Integrated Marketing Communications, B.S.';
const MDMS = 'Multidisciplinary Media Studies, B.A.';
const CAPSTONES = new Set(['IMC 459', 'JRL 484S', 'MDIA 485S']);

export const OFFERING_LABEL = 'Usual semester class is offered';

export function usualSeasons(records) {
  const years = new Map();
  for (const row of records) {
    if (!years.has(row.season)) years.set(row.season, new Set());
    years.get(row.season).add(row.year);
  }
  return new Set([...years].filter(([, occurrences]) => occurrences.size >= 2).map(([season]) => season));
}

export function programSections(program, rows) {
  const undergraduate = program.type === 'Undergraduate major';
  const minor = program.type === 'Undergraduate minor';
  const headings = undergraduate ? ['School core', 'Major core and requirements', 'Major electives', 'Capstone', 'Other options and requirements'] :
    minor ? ['Minor requirements', 'Minor electives and choices'] : ['Program requirements', 'Electives and options'];
  const result = new Map(headings.map(title => [title, { title, groups: new Map() }]));

  function classify(row) {
    const track = row.track && row.track !== '—' ? row.track : '';
    if (!undergraduate) {
      const selection = ['Selection option', 'One of alternatives', 'Elective rule'].includes(row.role);
      return [headings[selection ? 1 : 0], track || (selection ? row.rule : '')];
    }
    const catalogCore = /School of Media and Communications Core/i.test(row.section);
    if (catalogCore || ((program.name === IMC || program.name === MDMS) && SCHOOL_CORE.has(row.code))) {
      return ['School core', row.role === 'Selection option' ? row.rule : 'Required courses'];
    }
    if (CAPSTONES.has(row.code) || /capstone/i.test(row.rule)) return ['Capstone', row.rule || 'Required capstone'];
    if (row.section === 'University Requirements') return ['Other options and requirements', 'University requirements'];
    if (row.section === 'Track requirements') return ['Other options and requirements', track];
    if (track && (row.role === 'Selection option' || row.role === 'Elective rule')) return ['Major electives', track];
    const elective = row.role === 'Elective rule' || row.role === 'Advising option' || /skills courses|select two of the following/i.test(row.rule);
    if (elective) {
      const group = /skills courses/i.test(row.rule) ? 'Journalism skills' :
        /upper-division/i.test(row.rule) || row.role === 'Advising option' ? 'Upper-division electives' : 'Elective choices';
      return ['Major electives', group];
    }
    return ['Major core and requirements', track || (row.role === 'Required' ? 'Required courses' : row.rule)];
  }

  for (const row of rows) {
    const [title, group] = classify(row);
    const section = result.get(title);
    if (!section.groups.has(group)) section.groups.set(group, []);
    section.groups.get(group).push(row);
  }
  return [...result.values()].map(section => ({ title: section.title, groups: [...section.groups].map(([title, rows]) => ({ title, rows })) }));
}
