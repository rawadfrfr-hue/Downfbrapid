import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  buildCmsJsonLdSchemas,
  generateCmsPageMetadata,
  getPublicPageBootstrap,
} from '@/lib/cms-seo';
import { PlatformPageClient } from '@/components/PlatformPageClient';
import { isYoutubeDownloaderEnabled } from '@/lib/feature-flags';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  if (!isYoutubeDownloaderEnabled()) {
    return {};
  }
  return generateCmsPageMetadata('youtube', 'en');
}

export default async function YoutubeDownloaderPage() {
  if (!isYoutubeDownloaderEnabled()) {
    notFound();
  }

  const { content, activeLanguages, siteName } = await getPublicPageBootstrap('en', 'youtube');
  const schemas = buildCmsJsonLdSchemas(content, siteName);

  return (
    <>
      {schemas.map((schema, idx) => (
        <script
          key={idx}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}
      <PlatformPageClient
        platform="youtube"
        locale="en"
        cmsContent={content}
        activeLanguages={activeLanguages}
        siteName={siteName}
      />
    </>
  );
}
