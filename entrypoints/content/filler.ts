import type { Credential } from '@/lib/types';
import type { DetectedForm } from './formDetector';

/** Set an input's value via the native setter so framework-controlled inputs register it. */
export function setNativeValue(el: HTMLInputElement, value: string): void {
  const proto = Object.getPrototypeOf(el) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function fillAndMaybeSubmit(detected: DetectedForm, cred: Credential, autoSubmit: boolean): void {
  if (detected.username) setNativeValue(detected.username, cred.username);
  setNativeValue(detected.password, cred.password);
  if (!autoSubmit) return;
  const form = detected.form;
  if (!form) return;
  const submitBtn = form.querySelector<HTMLElement>(
    'button[type="submit"], input[type="submit"], button:not([type])',
  );
  if (submitBtn) submitBtn.click();
  else if (typeof form.requestSubmit === 'function') form.requestSubmit();
  else form.submit();
}
