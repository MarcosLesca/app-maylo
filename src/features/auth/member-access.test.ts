import assert from 'node:assert/strict';
import { test } from 'node:test';

import { classifyMemberQuery, isMissingRoleColumn } from './member-access.ts';

test('a returned row means the user is a member, with its avatar', () => {
  assert.deepEqual(classifyMemberQuery({ data: { display_name: 'Loana', avatar: 'dumbbell', role: 'member' }, error: null }), {
    kind: 'member',
    member: { displayName: 'Loana', avatar: 'dumbbell', role: 'member' },
  });
});

test('an unknown avatar falls back to the mustache', () => {
  const result = classifyMemberQuery({ data: { display_name: 'Marcos', avatar: 'unexpected', role: 'member' }, error: null });
  assert.equal(result.kind === 'member' && result.member.avatar, 'mustache');
});

test('no row and no error means the user is not a member', () => {
  assert.deepEqual(classifyMemberQuery({ data: null, error: null }), { kind: 'not_member' });
});

test('a query error is reported as an error with its message, not as "not a member"', () => {
  assert.deepEqual(classifyMemberQuery({ data: null, error: { message: 'permission denied for table app_members' } }), {
    kind: 'error',
    message: 'permission denied for table app_members',
  });
});

test('a member row carries its role, and a caster row is a caster', () => {
  assert.deepEqual(
    classifyMemberQuery({ data: { display_name: 'Casa', avatar: 'mustache', role: 'caster' }, error: null }),
    { kind: 'member', member: { displayName: 'Casa', avatar: 'mustache', role: 'caster' } },
  );
  const member = classifyMemberQuery({ data: { display_name: 'Loana', avatar: 'dumbbell', role: 'member' }, error: null });
  assert.equal(member.kind === 'member' && member.member.role, 'member');
});

test('an unknown role gets the least access (caster)', () => {
  const result = classifyMemberQuery({ data: { display_name: 'X', avatar: 'mustache', role: 'admin' }, error: null });
  assert.equal(result.kind === 'member' && result.member.role, 'caster');
});

test('a row without role gets the least access (caster)', () => {
  const result = classifyMemberQuery({ data: { display_name: 'X', avatar: 'mustache' }, error: null });
  assert.equal(result.kind === 'member' && result.member.role, 'caster');
});

test('only a missing role column (0019 not run) allows reading again without it', () => {
  assert.equal(isMissingRoleColumn({ message: 'column app_members.role does not exist' }), true);
  assert.equal(isMissingRoleColumn({ message: "Could not find the 'role' column of 'app_members' in the schema cache" }), true);
  assert.equal(isMissingRoleColumn({ message: 'permission denied for table app_members' }), false);
  assert.equal(isMissingRoleColumn({ message: 'Network request failed' }), false);
  assert.equal(isMissingRoleColumn(null), false);
});
