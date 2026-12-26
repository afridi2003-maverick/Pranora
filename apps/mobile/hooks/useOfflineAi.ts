import { useSyncExternalStore } from 'react';
import { getOfflineAi, subscribeOfflineAi } from '../lib/offlineAi';

/** Downloaded AI models and running downloads. They continue when the person changes screens. */
export const useOfflineAi = () => useSyncExternalStore(subscribeOfflineAi, getOfflineAi, getOfflineAi);
