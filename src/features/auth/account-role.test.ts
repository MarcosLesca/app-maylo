import assert from 'node:assert/strict';
import { test } from 'node:test';

import { browserTables, getAccountRole, isCaster, setAccountRole } from './account-role.ts';

test('members use the shared browser tables, deduplicating history by url', () => {
  assert.deepEqual(browserTables('member'), {
    favorites: 'browser_favorites',
    history: 'browser_history',
    historyConflict: 'url',
  });
});

test('a caster uses its private tables, deduplicating history per owner and url', () => {
  assert.deepEqual(browserTables('caster'), {
    favorites: 'caster_favorites',
    history: 'caster_history',
    historyConflict: 'watched_by,url',
  });
});

test('the signed-in role is a member until auth says otherwise, and follows setAccountRole', () => {
  assert.equal(getAccountRole(), 'member');
  assert.equal(isCaster(), false);
  setAccountRole('caster');
  assert.equal(isCaster(), true);
  setAccountRole('member');
  assert.equal(isCaster(), false);
});
