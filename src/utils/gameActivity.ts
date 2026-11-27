export const GAME_ACTIVITY_EVENT = 'oyuncak:game-activity';
let manuallyPaused = false;
export function isGamePaused(): boolean {
  return manuallyPaused || (typeof document !== 'undefined' && document.visibilityState === 'hidden');
}

/** Leave typing, dialog navigation and control activation to the focused UI. */
export function shouldIgnoreGameKey(event: KeyboardEvent, allowModified = false): boolean {
  if (isGamePaused() || event.defaultPrevented || event.isComposing ||
    event.altKey || (!allowModified && (event.ctrlKey || event.metaKey))) return true;

  const target = event.composedPath()[0];
  const element = target instanceof Element ? target : document.activeElement;
  if (element instanceof HTMLElement && element.isContentEditable) return true;
  if (element?.closest('input, textarea, select, [role="textbox"]')) return true;
  if ((event.key === ' ' || event.key === 'Enter') && element?.closest('button, a[href], [role="button"]')) return true;

  return document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') !== null;
}

export function setGamePaused(paused: boolean): void {
  manuallyPaused = paused;
  document.documentElement.classList.toggle('game-paused', paused);
  window.dispatchEvent(new Event(GAME_ACTIVITY_EVENT));
}
