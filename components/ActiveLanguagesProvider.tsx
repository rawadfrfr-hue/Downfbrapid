'use client';

import React, { createContext, useContext } from 'react';
import type { CmsLanguageRecord } from '@/lib/cms-types';

interface SiteLanguageContextValue {
  activeLanguages: CmsLanguageRecord[];
  siteName?: string;
}

const SiteLanguageContext = createContext<SiteLanguageContextValue | null>(null);

export function ActiveLanguagesProvider({
  activeLanguages,
  siteName,
  children,
}: {
  activeLanguages: CmsLanguageRecord[];
  siteName?: string;
  children: React.ReactNode;
}) {
  return (
    <SiteLanguageContext.Provider value={{ activeLanguages, siteName }}>
      {children}
    </SiteLanguageContext.Provider>
  );
}

export function useSiteLanguages(): SiteLanguageContextValue | null {
  return useContext(SiteLanguageContext);
}
