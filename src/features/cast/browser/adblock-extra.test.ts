import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { parseBlocklist } from './adblock.ts';

const extra = parseBlocklist(readFileSync('scripts/adblock-extra-domains.txt', 'utf8'));
const bundled = parseBlocklist(readFileSync('modules/web-guard/android/src/main/assets/web-guard/blocklist.txt', 'utf8'));

const blocks = (host: string) => {
  const parts = host.split('.');
  return parts.some((_, index) => bundled.has(parts.slice(index).join('.')));
};

test('the gnula.cc pop-under and ad domains are in the extra list', () => {
  for (const name of [
    'ithielalture.com',
    'prudycrest.cfd',
    'potencetoph.cfd',
    'pctrally.click',
    'yamaexchange.com',
    'ixoraarsheen.rest',
    'flixcorn.sbs',
    'ahetxy.org',
    'img-place.com',
    'handwriteouchsinner.com',
    'elfishsubduenear.com',
  ]) {
    assert.ok(extra.has(name), name);
  }
});

test('every extra domain (and its subdomains) is blocked by the bundled blocklist', () => {
  for (const name of extra) {
    assert.ok(blocks(name), name);
    assert.ok(blocks(`sub.${name}`), `sub.${name}`);
  }
});

test("a video player's own host stays reachable", () => {
  assert.equal(blocks('powwideo.org'), false);
});
