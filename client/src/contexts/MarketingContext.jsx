import React, { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';

const MarketingContext = createContext(null);
const BASE = '/api/marketing';

export function MarketingProvider({ children }) {
  const { data: auditData, isLoading: auditLoading } = useQuery({
    queryKey: ['mkt-audit'],
    queryFn: () => apiRequest('GET', `${BASE}/audit-logs`),
  });

  const { data: notifData, isLoading: notifLoading } = useQuery({
    queryKey: ['mkt-notifications'],
    queryFn: () => apiRequest('GET', `${BASE}/notifications`),
  });

  const { data: reportsData, isLoading: reportsLoading } = useQuery({
    queryKey: ['mkt-reports'],
    queryFn: () => apiRequest('GET', `${BASE}/reports`),
  });

  const auditLogs    = auditData?.data        || [];
  const notifications = notifData?.data       || [];
  const reports      = reportsData?.data      || {};

  return (
    <MarketingContext.Provider value={{
      auditLogs, auditLoading,
      notifications, notifLoading,
      reports, reportsLoading,
    }}>
      {children}
    </MarketingContext.Provider>
  );
}

export function useMarketing() {
  const ctx = useContext(MarketingContext);
  if (!ctx) throw new Error('useMarketing must be used within MarketingProvider');
  return ctx;
}
