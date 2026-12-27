import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// Static guard for the caster role (0019): a caster must never reach the members' data.
const dir = 'supabase/migrations';
const files = readdirSync(dir).filter((file) => file.endsWith('.sql')).sort();
const sql = (file: string) => readFileSync(`${dir}/${file}`, 'utf8').replace(/\r/g, '');

test('every policy before 0019 requires a full member (is_member)', () => {
  for (const file of files.filter((name) => name < '0019')) {
    for (const match of sql(file).matchAll(/create policy[\s\S]*?;/gi)) {
      assert.match(match[0], /public\.is_member\(\)/, `${file}: ${match[0].slice(0, 80)}`);
    }
  }
});

test('0019: is_member requires role member; caster tables are owner + is_caster only', () => {
  const text = sql('0019_caster_role.sql');
  assert.match(text, /m\.role = 'member'/);
  assert.match(text, /add column if not exists role text not null default 'member'/);
  for (const table of ['caster_favorites', 'caster_history']) {
    const policy = text.match(new RegExp(`create policy[^;]*on public\\.${table}[^;]*;`))?.[0] ?? '';
    assert.match(policy, /using \(public\.is_caster\(\) and \w+ = \(select auth\.uid\(\)\)\)/);
    assert.match(policy, /with check \(public\.is_caster\(\) and \w+ = \(select auth\.uid\(\)\)\)/);
  }
  assert.match(text, /unique \(watched_by, url\)/);
  assert.doesNotMatch(text, /supabase_realtime/);
});
