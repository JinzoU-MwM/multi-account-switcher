import type { Theme } from './types';
import { settingsItem } from './storage';

/** Apply a theme by toggling the `dark` class on <html>. */
export function applyTheme(theme: Theme): void {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', dark);
}

/** Read the saved theme and apply it. Call once on page load. */
export async function initTheme(): Promise<void> {
  const { theme } = await settingsItem.getValue();
  applyTheme(theme);
}
