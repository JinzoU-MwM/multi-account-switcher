import { useQuery } from '@tanstack/react-query';
import { registrableDomain } from '@/lib/domain';

export interface ActiveTab {
  tabId: number | undefined;
  domain: string;
}

export function useActiveTab() {
  return useQuery<ActiveTab>({
    queryKey: ['activeTab'],
    queryFn: async () => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      return { tabId: tab?.id, domain: tab?.url ? registrableDomain(tab.url) : '' };
    },
  });
}
