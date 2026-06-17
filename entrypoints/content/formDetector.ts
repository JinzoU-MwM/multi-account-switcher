export interface DetectedForm {
  form: HTMLFormElement | null;
  username: HTMLInputElement | null;
  password: HTMLInputElement;
}

/** Detect a login form. If `scope` is given, search only within that form. */
export function detectLoginForm(root: Document, scope?: HTMLFormElement): DetectedForm | null {
  const container: ParentNode = scope ?? root;
  const password = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="password"]'))
    .find(isVisible);
  if (!password) return null;
  const form = scope ?? password.closest('form');
  const username = findUsernameField(form ?? root, password);
  return { form, username, password };
}

function findUsernameField(scope: ParentNode, password: HTMLInputElement): HTMLInputElement | null {
  const candidates = Array.from(
    scope.querySelectorAll<HTMLInputElement>(
      'input[autocomplete*="username"], input[type="email"], input[type="text"], input[type="tel"], input:not([type])',
    ),
  ).filter(isVisible);
  if (candidates.length === 0) return null;
  const before = candidates.filter(
    (c) => (password.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_PRECEDING) !== 0,
  );
  const pool = before.length ? before : candidates;
  return pool.slice().sort((a, b) => usernameScore(b) - usernameScore(a))[0] ?? null;
}

function usernameScore(el: HTMLInputElement): number {
  const hay = `${el.autocomplete} ${el.name} ${el.id} ${el.type}`.toLowerCase();
  let s = 0;
  if (el.autocomplete && el.autocomplete.includes('username')) s += 5;
  if (el.type === 'email') s += 4;
  if (/email/.test(hay)) s += 3;
  if (/user|login|account/.test(hay)) s += 2;
  return s;
}

function isVisible(el: HTMLInputElement): boolean {
  if (el.type === 'hidden' || el.hidden || el.disabled) return false;
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
  return true;
}
