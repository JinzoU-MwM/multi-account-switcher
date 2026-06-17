// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { showSavePrompt } from './savePrompt';

beforeEach(() => { document.body.innerHTML = ''; });

describe('showSavePrompt', () => {
  it('mounts a host element and calls onSave when Simpan is clicked', () => {
    const onSave = vi.fn();
    showSavePrompt('example.com', 'alice', onSave);
    const host = document.body.lastElementChild as HTMLElement;
    expect(host.shadowRoot).toBeTruthy();
    const yes = host.shadowRoot!.getElementById('mas-save-yes') as HTMLButtonElement;
    yes.click();
    expect(onSave).toHaveBeenCalledOnce();
    expect(document.body.contains(host)).toBe(false); // closed after save
  });

  it('removes itself without calling onSave when Tidak is clicked', () => {
    const onSave = vi.fn();
    showSavePrompt('example.com', 'alice', onSave);
    const host = document.body.lastElementChild as HTMLElement;
    (host.shadowRoot!.getElementById('mas-save-no') as HTMLButtonElement).click();
    expect(onSave).not.toHaveBeenCalled();
    expect(document.body.contains(host)).toBe(false);
  });
});
