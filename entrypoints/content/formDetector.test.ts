// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { detectLoginForm } from './formDetector';

function setBody(html: string) { document.body.innerHTML = html; }

describe('detectLoginForm', () => {
  beforeEach(() => setBody(''));

  it('finds username (text) and password in a standard form', () => {
    setBody(`<form><input name="user" type="text"><input name="pass" type="password"></form>`);
    const d = detectLoginForm(document)!;
    expect(d).not.toBeNull();
    expect(d.password.name).toBe('pass');
    expect(d.username?.name).toBe('user');
  });

  it('prefers an email input as username', () => {
    setBody(`<form><input type="email" id="em"><input type="password"></form>`);
    expect(detectLoginForm(document)!.username?.id).toBe('em');
  });

  it('returns null when there is no password field', () => {
    setBody(`<form><input type="text"></form>`);
    expect(detectLoginForm(document)).toBeNull();
  });

  it('finds the password even with no username field', () => {
    setBody(`<form><input type="password" id="p"></form>`);
    const d = detectLoginForm(document)!;
    expect(d.password.id).toBe('p');
    expect(d.username).toBeNull();
  });

  it('ignores display:none fields', () => {
    setBody(`<form><input type="text" id="real"><input type="text" id="hid" style="display:none"><input type="password"></form>`);
    expect(detectLoginForm(document)!.username?.id).toBe('real');
  });

  it('prefers autocomplete=username over type=email even when email comes first in DOM', () => {
    setBody(`<form><input type="email" id="em"><input type="text" autocomplete="username" id="ac"><input type="password"></form>`);
    expect(detectLoginForm(document)!.username?.id).toBe('ac');
  });
});
