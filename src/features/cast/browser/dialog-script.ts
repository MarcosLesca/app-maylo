/**
 * Silences the page's JavaScript dialogs in every frame of the cast browser.
 * Ad scripts show "Por Favor, Confirme Para Continuar." style alerts and use the
 * tap on "DE ACUERDO" to open a pop-up or redirect. alert does nothing, confirm
 * answers "no" and prompt answers nothing, without showing anything; the page
 * cannot assign them back. Runs at document start, before the page's scripts.
 */
export const DIALOG_SCRIPT = String.raw`(function () {
  var silent = {
    alert: function () {},
    confirm: function () { return false; },
    prompt: function () { return null; },
  };
  Object.keys(silent).forEach(function (name) {
    try {
      Object.defineProperty(window, name, { value: silent[name], writable: false, configurable: false });
    } catch (e) {
      try { window[name] = silent[name]; } catch (ignored) {}
    }
  });
})();`;
