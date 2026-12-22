import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);

test('only expected files are in this public repository', () => {
  const allowed = [/^[a-z-]+\.js$/, /^(index\.html|style\.css|package\.json|README\.md|AGENTS\.md|\.gitignore|\.nojekyll)$/, /^data\/catalog\.json$/, /^tests\/[a-z-]+(\.test)?\.js$/];
  const unexpected = files.filter(file => /proposal/i.test(file) || !allowed.some(pattern => pattern.test(file)));
  assert.deepEqual(unexpected, [], 'Unpublished reference files belong in the private repository. Add a new public file to this list only on purpose.');
});

test('catalog data holds only published undergraduate information', () => {
  const data = JSON.parse(readFileSync(new URL('data/catalog.json', root), 'utf8'));
  assert.deepEqual(Object.keys(data).filter(key => /proposal|draft|removed|student/i.test(key)), []);
  assert.ok(data.programs.every(row => /^Undergraduate (major|minor)$/.test(row.type)));
});
