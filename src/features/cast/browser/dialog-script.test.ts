import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';

import { DIALOG_SCRIPT } from './dialog-script.ts';

function makePage() {
  const shown: string[] = [];
  const window: Record<string, unknown> = {
    alert: (message: string) => shown.push(`alert:${message}`),
    confirm: (message: string) => (shown.push(`confirm:${message}`), true),
    prompt: (message: string) => (shown.push(`prompt:${message}`), 'typed'),
    Object,
  };
  window.window = window;
  const context = vm.createContext(window);
  vm.runInContext(DIALOG_SCRIPT, context);
  return { context, shown };
}

test('page dialogs never show: alert does nothing, confirm says no, prompt gives nothing', () => {
  const { context, shown } = makePage();
  assert.equal(vm.runInContext('alert("Ganaste un premio")', context), undefined);
  assert.equal(vm.runInContext('confirm("Por Favor, Confirme Para Continuar.")', context), false);
  assert.equal(vm.runInContext('prompt("Tu email")', context), null);
  assert.equal(vm.runInContext('window.confirm("¿Continuar ahora?")', context), false);
  assert.deepEqual(shown, []);
});

test('a page cannot put the dialogs back by assigning them', () => {
  const { context, shown } = makePage();
  vm.runInContext('try { window.confirm = function () { return true; }; } catch (e) {}', context);
  assert.equal(vm.runInContext('confirm("¿Continuar ahora?")', context), false);
  assert.deepEqual(shown, []);
});

test('running the script twice (main frame and every frame) does not throw', () => {
  const { context } = makePage();
  assert.doesNotThrow(() => vm.runInContext(DIALOG_SCRIPT, context));
});
