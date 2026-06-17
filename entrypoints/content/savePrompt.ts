function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!),
  );
}

/** Show a small in-page banner asking to save a new credential. */
export function showSavePrompt(domain: string, username: string, onSave: () => void): void {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      .card { font-family: system-ui, sans-serif; width: 300px; background:#fff; color:#111;
        border:1px solid #e5e7eb; border-radius:12px; box-shadow:0 10px 30px rgba(0,0,0,.18); padding:14px; }
      p { margin:0 0 10px; font-size:13px; line-height:1.4; }
      b { color:#2563eb; } .u { color:#6b7280; }
      .row { display:flex; gap:8px; justify-content:flex-end; }
      button { font-size:13px; padding:6px 12px; border-radius:8px; border:1px solid #d1d5db; cursor:pointer; background:#fff; }
      #mas-save-yes { background:#2563eb; color:#fff; border-color:#2563eb; }
    </style>
    <div class="card">
      <p>Simpan login untuk <b>${escapeHtml(domain)}</b>?<br><span class="u">${escapeHtml(username)}</span></p>
      <div class="row">
        <button id="mas-save-no" type="button">Tidak</button>
        <button id="mas-save-yes" type="button">Simpan</button>
      </div>
    </div>`;
  document.body.appendChild(host);
  let autoCloseTimer: ReturnType<typeof setTimeout> | undefined;
  const close = () => { clearTimeout(autoCloseTimer); host.remove(); };
  shadow.getElementById('mas-save-no')!.addEventListener('click', close);
  shadow.getElementById('mas-save-yes')!.addEventListener('click', () => { onSave(); close(); });
  autoCloseTimer = setTimeout(close, 15000);
}
