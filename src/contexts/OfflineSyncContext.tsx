import React, { createContext, useContext, useState, useEffect } from 'react';

interface OfflineSyncContextType {
  isOnline: boolean;
  isFirestoreConnected: boolean;
  isSimulatingOffline: boolean;
  pendingSyncCount: number;
  lastSyncTime: Date | null;
  toggleSimulateOffline: () => Promise<void>;
  forceSync: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextType>({
  isOnline: true,
  isFirestoreConnected: true,
  isSimulatingOffline: false,
  pendingSyncCount: 0,
  lastSyncTime: null,
  toggleSimulateOffline: async () => {},
  forceSync: async () => {},
});

export const useOfflineSync = () => useContext(OfflineSyncContext);

export const OfflineSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOnline, setIsOnline] = useState<boolean>(() => 
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSimulatingOffline, setIsSimulatingOffline] = useState<boolean>(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(new Date());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      setIsOnline(true);
      setLastSyncTime(new Date());
      setPendingSyncCount(0);
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const toggleSimulateOffline = async () => {
    setIsSimulatingOffline(prev => {
      const next = !prev;
      if (!next) {
        setLastSyncTime(new Date());
      }
      return next;
    });
  };

  const forceSync = async () => {
    setIsSimulatingOffline(false);
    setLastSyncTime(new Date());
    setPendingSyncCount(0);
  };

  const effectiveOnline = isOnline && !isSimulatingOffline;

  return (
    <OfflineSyncContext.Provider
      value={{
        isOnline: effectiveOnline,
        isFirestoreConnected: effectiveOnline,
        isSimulatingOffline,
        pendingSyncCount,
        lastSyncTime,
        toggleSimulateOffline,
        forceSync,
      }}
    >
      {children}
    </OfflineSyncContext.Provider>
  );
};
