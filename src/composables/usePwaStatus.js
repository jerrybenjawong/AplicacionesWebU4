import { ref, onScopeDispose } from 'vue';
import { useRegisterSW } from 'virtual:pwa-register/vue';

export function usePwaStatus() {
  const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const { offlineReady, needRefresh, updateServiceWorker } = useRegisterSW({
    immediate: true,
  });

  const handleOnline = () => {
    isOnline.value = true;
  };

  const handleOffline = () => {
    isOnline.value = false;
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    onScopeDispose(() => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    });
  }

  return {
    isOnline,
    offlineReady,
    needRefresh,
    updateServiceWorker,
  };
}
