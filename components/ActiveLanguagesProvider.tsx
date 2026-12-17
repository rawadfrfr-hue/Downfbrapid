'use client';

import React, { createContext, useContext } from 'react';
import type { CmsLanguageRecord } from '@/lib/cms-types';
import { isYoutubeDownloaderEnabled } from '@/lib/feature-flags';

interface SiteLanguageContextValue {
  activeLanguages: CmsLanguageRecord[];
  siteName?: string;
  youtubeEnabled?: boolean;
}

const SiteLanguageContext = createContext<SiteLanguageContextValue | null>(null);

export function ActiveLanguagesProvider({
  activeLanguages,
  siteName,
  youtubeEnabled,
  children,
}: {
  activeLanguages: CmsLanguageRecord[];
  siteName?: string;
  youtubeEnabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <SiteLanguageContext.Provider value={{ activeLanguages, siteName, youtubeEnabled }}>
      {children}
    </SiteLanguageContext.Provider>
  );
}

export function useSiteLanguages(): SiteLanguageContextValue | null {
  return useContext(SiteLanguageContext);
}

export function useYoutubeEnabled(): boolean {
  const ctx = useContext(SiteLanguageContext);
  if (typeof ctx?.youtubeEnabled === 'boolean') {
    return ctx.youtubeEnabled;
  }
  return isYoutubeDownloaderEnabled();
}
