import { parsePrerequisite } from './planning.js';
import { programSections, usualSeasons } from './program-layout.js';
import { plannedPrerequisiteText, upcomingPrerequisites } from './degree-plan.js';
import { journalismPathways } from './journalism-pathways.js';

const JOURNALISM = 'Journalism, B.S.J.';
const COLUMNS = ['School core and foundations', 'Major requirements', 'Electives and tracks', 'Capstone'];
const SVG = 'http://www.w3.org/2000/svg';
const edgeLabels = { required: 'Prerequisite', alternative: 'Prerequisite option', concurrent: 'Concurrent enrollment', planned: 'Planned prerequisite' };

function courseCodes(text) {
  return [...new Set(text.match(/\b[A-Z]{2,6} \d{3}[A-Z]?\b/g) || [])];
}

export function prerequisiteMap(prerequisites, code, journalism) {
  const raw = prerequisites || '';
  let before = parsePrerequisite(raw);
  let concurrent = null;
  if (code === 'JRL 380S' && raw.includes(' and PR or CONC: ')) {
    const [first, second] = raw.split(' and PR or CONC: ');
    before = parsePrerequisite(first);
    const parsed = parsePrerequisite(second);
    if (parsed) concurrent = { expression: parsed.expression, minimum: parsed.minimum, label: 'Before or in the same term' };
    if (before && parsed?.minimum) before.minimum = parsed.minimum;
  }
  if (code === 'JRL 235S' && journalism) {
    concurrent = { expression: { code: 'JRL 335S' }, label: 'Same term for the Journalism major' };
  }
  const planned = upcomingPrerequisites[code]?.code || '';
  const references = !before ? courseCodes(raw).filter(item => item !== concurrent?.expression?.code) : [];
  const links = [];
  function visit(node, kind) {
    if (node.code) links.push({ from: node.code, to: code, kind });
    else for (const item of node.items) visit(item, node.operator === 'or' && kind === 'required' ? 'alternative' : kind);
  }
  if (before) visit(before.expression, 'required');
  if (concurrent) visit(concurrent.expression, 'concurrent');
  if (planned) links.push({ from: planned, to: code, kind: 'planned' });
  return { before, concurrent, planned, references, links };
}

export function buildCourseMap(program, rows, courses) {
  const journalism = program.name === JOURNALISM;
  const nodes = new Map();
  const options = new Map();
  const sections = programSections(program, rows);
  function add(row, lane) {
    if (!row.code) return;
    if (!nodes.has(row.code)) {
      const course = courses.get(row.code);
      const rules = prerequisiteMap(course?.prerequisites || row.prerequisites, row.code, journalism);
      nodes.set(row.code, { code: row.code, title: course?.title || row.title, credits: course?.credits,
        lane, roles: new Set(), tracks: new Set(), choices: new Set(), rules, raw: course?.prerequisites || row.prerequisites });
    }
    const node = nodes.get(row.code);
    node.roles.add(row.role);
    if (row.rule) node.choices.add(row.rule);
    if (row.track && row.track !== '—') {
      node.tracks.add(row.track);
      if (!options.has(row.track)) options.set(row.track, { title: row.track, codes: new Set() });
      options.get(row.track).codes.add(row.code);
    }
  }
  for (const section of sections) for (const group of section.groups) for (const row of group.rows) {
    const lane = section.title === 'School core' || row.section === 'University Requirements' ? 0 :
      section.title === 'Major core and requirements' ? 1 : section.title === 'Capstone' ? 3 : 2;
    add(row, lane);
  }
  if (journalism) for (const [key, path] of Object.entries(journalismPathways)) {
    const codes = new Set();
    for (const item of path.courses) {
      if (item.pending) continue;
      const course = courses.get(item.code);
      if (!course) continue;
      add({ code: item.code, title: item.title, role: 'Pathway elective' }, 2);
      codes.add(item.code);
    }
    options.set(key, { title: path.title, codes, pathway: path });
  }
  const links = [...nodes.values()].flatMap(node => node.rules.links);
  return { nodes, options, links, journalism };
}

function cardPath(from, to, canvas) {
  const bounds = canvas.getBoundingClientRect();
  const first = from.getBoundingClientRect();
  const second = to.getBoundingClientRect();
  const startY = first.top - bounds.top + first.height / 2;
  const endY = second.top - bounds.top + second.height / 2;
  const sameColumn = Math.abs(first.left - second.left) < 8;
  const reverse = first.left > second.left;
  const startX = (reverse ? first.left : first.right) - bounds.left;
  const endX = (sameColumn ? second.right + 2 : reverse ? second.right + 2 : second.left - 2) - bounds.left;
  const bend = sameColumn ? startX + 10 : (startX + endX) / 2;
  return `M ${startX} ${startY} C ${bend} ${startY}, ${bend} ${endY}, ${endX} ${endY}`;
}

export function mountCourseMap(root, { program, rows, courses, history, selection, html, openDetails, usePathway }) {
  const graph = buildCourseMap(program, rows, courses);
  const escape = html;
  const attr = (value, selected) => value === selected ? ' selected' : '';
  const idFor = code => `map-${code.replace(' ', '-')}`;
  const linkList = (node, outbound) => graph.links.filter(edge => outbound ? edge.from === node.code : edge.to === node.code);
  const courseLink = code => graph.nodes.has(code)
    ? `<button type="button" class="code map-link" data-map-focus="${escape(code)}">${escape(code)}</button>`
    : `<span class="code" title="Outside this map">${escape(code)}</span>`;
  const printTree = tree => tree.code ? courseLink(tree.code) :
    `<div class="map-rule-group"><strong>${tree.operator === 'or' ? 'Any one of these' : 'All of these'}</strong><ul>${tree.items.map(item => `<li>${printTree(item)}</li>`).join('')}</ul></div>`;
  const isPathway = key => graph.journalism && graph.options.get(key)?.pathway;
  if (!graph.nodes.has(selection.code)) selection.code = graph.nodes.has('MDIA 215S') ? 'MDIA 215S' : graph.nodes.keys().next().value;
  if (!graph.options.has(selection.highlight)) selection.highlight = '';

  const lanes = COLUMNS.map((title, lane) => {
    const nodes = [...graph.nodes.values()].filter(node => node.lane === lane);
    if (!nodes.length) return '';
    return `<section class="map-lane"><h3>${title}</h3>${nodes.map(node => {
      const incoming = linkList(node, false);
      const outgoing = linkList(node, true);
      const codes = links => [...new Set(links)].join(', ');
      return `<div class="map-card-wrap"><button type="button" class="map-card" id="${idFor(node.code)}" data-map-focus="${escape(node.code)}" aria-pressed="false">
        <span class="map-card-meta"><span class="code">${escape(node.code)}</span>${node.credits ? `<span>${escape(node.credits)} cr</span>` : ''}</span>
        <strong>${escape(node.title)}</strong><small>${escape([...node.roles].join(' · '))}</small></button>
        <p class="map-mobile-rules">
        ${incoming.some(edge => edge.kind === 'required') ? `<span>Take first ${escape(codes(incoming.filter(edge => edge.kind === 'required').map(edge => edge.from)))}</span>` : ''}
        ${incoming.some(edge => edge.kind === 'alternative') ? `<span>Prerequisite options ${escape(codes(incoming.filter(edge => edge.kind === 'alternative').map(edge => edge.from)))}</span>` : ''}
        ${incoming.some(edge => edge.kind === 'concurrent') ? `<span>Concurrent rule ${escape(codes(incoming.filter(edge => edge.kind === 'concurrent').map(edge => edge.from)))}</span>` : ''}
        ${incoming.some(edge => edge.kind === 'planned') ? `<span>Planned prerequisite ${escape(codes(incoming.filter(edge => edge.kind === 'planned').map(edge => edge.from)))}</span>` : ''}
        ${outgoing.length ? `<span>Referenced by ${escape(codes(outgoing.map(edge => edge.to)))}</span>` : ''}
        </p></div>`;
    }).join('')}</section>`;
  }).join('');

  root.innerHTML = `<div class="map-controls"><div><h2>Course map</h2><p>See how requirements connect. Select a course to trace its prerequisites and see what it unlocks.</p></div>
    <div class="map-control-fields">${graph.options.size ? `<label>Highlight a ${graph.journalism ? 'pathway' : 'track or emphasis'}<select id="map-highlight"><option value="">All major courses</option>${[...graph.options].map(([key, item]) => `<option value="${escape(key)}"${attr(key, selection.highlight)}>${escape(item.title)}</option>`).join('')}</select></label>` : ''}
    <label>Connections<select id="map-connections"><option value="course">Selected course</option><option value="all"${attr('all', selection.mode)}>All connections</option></select></label></div></div>
    <div class="map-legend" aria-label="Connection types">${Object.entries(edgeLabels).map(([kind, label]) => `<span><i class="map-line ${kind}"></i>${label}</span>`).join('')}</div>
    <div id="map-pathway-summary"></div>
    <div class="map-layout"><div class="map-scroll" tabindex="0" aria-label="Course map columns"><div class="map-canvas">
      <svg class="map-lines" aria-hidden="true"><defs>${Object.keys(edgeLabels).map(kind => `<marker id="map-arrow-${kind}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path class="map-arrow ${kind}" d="M0 0 L8 4 L0 8 Z"/></marker>`).join('')}</defs><g></g></svg>${lanes}</div></div>
      <aside class="map-inspector" aria-label="Selected course details" aria-live="polite"></aside></div>
    <p class="tiny map-notice">The map groups courses by requirement. Open My plan to see a semester-by-semester sequence.</p>`;

  const canvas = root.querySelector('.map-canvas');
  const scroll = root.querySelector('.map-scroll');
  const svg = root.querySelector('svg.map-lines');
  const group = svg.querySelector('g');
  const stacked = matchMedia('(max-width: 620px)');
  const inspector = root.querySelector('.map-inspector');
  const layout = inspector.parentElement;
  const featured = root.querySelector('#map-pathway-summary');
  const cards = new Map([...root.querySelectorAll('.map-card')].map(card => [card.dataset.mapFocus, card]));

  function placeInspector() {
    const parent = stacked.matches ? cards.get(selection.code)?.parentElement || layout : layout;
    if (parent !== inspector.parentElement) parent.append(inspector);
  }

  function draw() {
    group.replaceChildren();
    if (stacked.matches) return;
    svg.setAttribute('viewBox', `0 0 ${canvas.offsetWidth} ${canvas.offsetHeight}`);
    for (const edge of graph.links) {
      if (selection.mode !== 'all' && edge.from !== selection.code && edge.to !== selection.code) continue;
      const from = cards.get(edge.from);
      const to = cards.get(edge.to);
      if (!from || !to) continue;
      const wire = document.createElementNS(SVG, 'path');
      wire.setAttribute('d', cardPath(from, to, canvas));
      wire.setAttribute('class', `map-wire ${edge.kind}`);
      wire.setAttribute('marker-end', `url(#map-arrow-${edge.kind})`);
      group.append(wire);
    }
  }

  function update() {
    const node = graph.nodes.get(selection.code);
    const emphasis = graph.options.get(selection.highlight);
    const neighbors = new Set(graph.links.filter(edge => edge.from === node?.code || edge.to === node?.code).flatMap(edge => [edge.from, edge.to]));
    for (const [code, card] of cards) {
      card.setAttribute('aria-pressed', String(code === selection.code));
      card.classList.toggle('map-related', neighbors.has(code) && code !== selection.code);
      card.classList.toggle('map-highlighted', Boolean(emphasis?.codes.has(code)));
    }
    featured.innerHTML = emphasis ? `<div class="map-pathway"><div><strong>${escape(emphasis.title)}</strong>
      <p class="tiny">${isPathway(selection.highlight) ? 'These electives are suggested for this advising pathway. Other upper-division JRL or MDIA courses also count.' : 'Courses in this track or emphasis are highlighted below.'}</p>${emphasis.pathway ? `<div class="map-pathway-codes">${emphasis.pathway.courses.map(item => item.pending ? `<span class="code">${escape(item.code)} · Proposed</span>` : courseLink(item.code)).join('')}</div>` : ''}</div>
      ${isPathway(selection.highlight) && usePathway ? '<button type="button" class="btn" data-map-plan>Use pathway in My plan</button>' : ''}</div>` : '';
    if (!node) { inspector.innerHTML = '<p>No named courses are listed for this program.</p>'; return; }
    const { before, concurrent, planned, references } = node.rules;
    const usual = [...usualSeasons(history.get(node.code) || [])];
    const outgoing = linkList(node, true);
    inspector.innerHTML = `<div class="map-detail-head"><span class="code">${escape(node.code)}</span><h3>${escape(node.title)}</h3>
      <p class="tiny">${escape([...node.roles, ...node.tracks].join(' · '))}</p></div>
      ${node.choices.size ? `<p class="tiny">${[...node.choices].map(escape).join(' · ')}</p>` : ''}
      <h4>Take before this course</h4>
      ${before ? printTree(before.expression) + (before.minimum ? `<p class="tiny">Minimum grade ${escape(before.minimum)}</p>` : '') :
        `<p class="tiny">${node.raw === 'None listed' ? 'No course prerequisite listed.' : 'See the published rule below.'}</p>`}
      ${concurrent ? `<h4>${escape(concurrent.label)}</h4>${printTree(concurrent.expression)}` : ''}
      ${planned ? `<p class="map-planned-note">${escape(plannedPrerequisiteText(node.code))}</p>` : ''}
      ${references.length ? `<h4>Referenced in the published rule</h4><div class="map-pathway-codes">${references.map(courseLink).join('')}</div>` : ''}
      <h4>Published prerequisites</h4><p class="tiny">${escape(node.raw || 'Check the course catalog.')}</p>
      <h4>Courses this can unlock</h4>${outgoing.length ? `<ul class="map-unlocks">${outgoing.map(edge => `<li>${courseLink(edge.to)} <span>${escape(edgeLabels[edge.kind])}</span></li>`).join('')}</ul>` : '<p class="tiny">No mapped course lists this course as a prerequisite.</p>'}
      <h4>Usual semester class is offered</h4><p class="tiny">${escape(usual.join(', ') || 'No recurring semester recorded')}</p>
      ${courses.has(node.code) ? '<button type="button" class="btn" data-map-details>Open course details</button>' : ''}`;
    placeInspector();
    draw();
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.mapFocus) {
      const card = cards.get(button.dataset.mapFocus);
      if (!card) return;
      selection.code = button.dataset.mapFocus;
      update();
      if (!button.classList.contains('map-card')) card.focus({ preventScroll: !stacked.matches });
      if (!stacked.matches) {
        const bounds = scroll.getBoundingClientRect();
        const selected = card.getBoundingClientRect();
        if (selected.left < bounds.left || selected.right > bounds.right) scroll.scrollLeft += selected.left - bounds.left - 20;
      }
    } else if (button.hasAttribute('data-map-details')) {
      openDetails(selection.code);
    } else if (button.hasAttribute('data-map-plan') && isPathway(selection.highlight)) {
      usePathway(selection.highlight);
    }
  });
  root.addEventListener('change', event => {
    if (event.target.id === 'map-highlight') selection.highlight = event.target.value;
    else if (event.target.id === 'map-connections') selection.mode = event.target.value;
    else return;
    update();
  });

  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  stacked.addEventListener('change', placeInspector);
  update();
  return () => {
    observer.disconnect();
    stacked.removeEventListener('change', placeInspector);
  };
}
