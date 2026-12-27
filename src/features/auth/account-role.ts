/**
 * The signed-in account's role, readable outside React (cast session, browser APIs).
 * 'member': full access. 'caster': only the cast browser, with private favorites and
 * history (RLS: public.is_caster(), migration 0019). The auth provider keeps it current.
 */
export type AccountRole = 'member' | 'caster';

let role: AccountRole = 'member';

export const getAccountRole = (): AccountRole => role;
export const isCaster = (): boolean => role === 'caster';

export function setAccountRole(next: AccountRole): void {
  role = next;
}

export type BrowserTables = {
  favorites: 'browser_favorites' | 'caster_favorites';
  history: 'browser_history' | 'caster_history';
  /** Upsert conflict target of the history table. */
  historyConflict: 'url' | 'watched_by,url';
};

/** Members share the browser tables; a caster's favorites and history are its own. */
export function browserTables(of: AccountRole): BrowserTables {
  return of === 'caster'
    ? { favorites: 'caster_favorites', history: 'caster_history', historyConflict: 'watched_by,url' }
    : { favorites: 'browser_favorites', history: 'browser_history', historyConflict: 'url' };
}
