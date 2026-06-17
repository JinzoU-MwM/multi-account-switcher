// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setNativeValue, fillAndMaybeSubmit } from './filler';
import { detectLoginForm } from './formDetector';

beforeEach(() => { document.body.innerHTML = ''; });

describe('setNativeValue', () => {
  it('sets the value and dispatches input + change', () => {
    document.body.innerHTML = `<input id="x" type="text">`;
    const el = document.getElementById('x') as HTMLInputElement;
    const input = vi.fn(), change = vi.fn();
    el.addEventListener('input', input);
    el.addEventListener('change', change);
    setNativeValue(el, 'hello');
    expect(el.value).toBe('hello');
    expect(input).toHaveBeenCalledOnce();
    expect(change).toHaveBeenCalledOnce();
  });
});

describe('fillAndMaybeSubmit', () => {
  it('fills username + password', () => {
    document.body.innerHTML = `<form><input type="text" id="u"><input type="password" id="p"><button type="submit">Go</button></form>`;
    fillAndMaybeSubmit(detectLoginForm(document)!, { username: 'alice', password: 'secret' }, false);
    expect((document.getElementById('u') as HTMLInputElement).value).toBe('alice');
    expect((document.getElementById('p') as HTMLInputElement).value).toBe('secret');
  });

  it('clicks submit when autoSubmit is true', () => {
    document.body.innerHTML = `<form><input type="password"><button type="submit" id="b">Go</button></form>`;
    const click = vi.fn();
    document.getElementById('b')!.addEventListener('click', click);
    fillAndMaybeSubmit(detectLoginForm(document)!, { username: '', password: 'x' }, true);
    expect(click).toHaveBeenCalledOnce();
  });

  it('does not submit when autoSubmit is false', () => {
    document.body.innerHTML = `<form><input type="password"><button type="submit" id="b">Go</button></form>`;
    const click = vi.fn();
    document.getElementById('b')!.addEventListener('click', click);
    fillAndMaybeSubmit(detectLoginForm(document)!, { username: '', password: 'x' }, false);
    expect(click).not.toHaveBeenCalled();
  });

  it('calls requestSubmit when autoSubmit is true and there is no submit button', () => {
    document.body.innerHTML = `<form><input type="password" id="p"></form>`;
    const detected = detectLoginForm(document)!;
    const requestSubmit = vi.fn();
    detected.form!.requestSubmit = requestSubmit;
    fillAndMaybeSubmit(detected, { username: '', password: 'secret' }, true);
    expect(requestSubmit).toHaveBeenCalledOnce();
  });
});
