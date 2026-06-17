import { onMessage, sendMessage } from '@/lib/messaging';
import { registrableDomain } from '@/lib/domain';
import { detectLoginForm } from './formDetector';
import { fillAndMaybeSubmit } from './filler';
import { showSavePrompt } from './savePrompt';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    const domain = registrableDomain(location.href);
    if (!domain) return;

    const reportPageInfo = async () => {
      const hasLoginForm = detectLoginForm(document) !== null;
      try {
        await sendMessage('pageInfo', { domain, hasLoginForm });
      } catch {
        /* background may be asleep; ignored */
      }
    };

    reportPageInfo();

    // Re-scan on SPA DOM changes (debounced).
    let timer: ReturnType<typeof setTimeout> | undefined;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(reportPageInfo, 500);
    }).observe(document.documentElement, { childList: true, subtree: true });

    // Fill on command from the background (triggered by the popup).
    onMessage('fillCredential', ({ data }) => {
      const detected = detectLoginForm(document);
      if (detected) fillAndMaybeSubmit(detected, data.credential, data.autoSubmit);
    });

    // Detect new credentials on manual submit (capture phase, before the form navigates).
    document.addEventListener(
      'submit',
      async (e) => {
        const form = e.target;
        if (!(form instanceof HTMLFormElement)) return;
        const detected = detectLoginForm(document, form);
        if (!detected) return;
        const username = detected.username?.value.trim() ?? '';
        const password = detected.password.value;
        if (!username || !password) return;
        try {
          if (await sendMessage('checkCredentialExists', { domain, username })) return;
          showSavePrompt(domain, username, async () => {
            await sendMessage('saveCredential', { domain, username, password });
            await reportPageInfo();
          });
        } catch {
          /* ignore messaging errors */
        }
      },
      true,
    );
  },
});
