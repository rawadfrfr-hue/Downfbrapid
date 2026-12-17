import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  buildCmsJsonLdSchemas,
  generateCmsPageMetadata,
  getPublicPageBootstrap,
} from '@/lib/cms-seo';
import { PlatformPageClient } from '@/components/PlatformPageClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  if (process.env.NEXT_PUBLIC_ENABLE_YOUTUBE !== 'true') {
    return {};
  }
  return generateCmsPageMetadata('youtube', 'bn');
}

export default async function BnYoutubeDownloaderPage() {
  if (process.env.NEXT_PUBLIC_ENABLE_YOUTUBE !== 'true') {
    notFound();
  }

  const { content, activeLanguages, siteName } = await getPublicPageBootstrap('bn', 'youtube');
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
        locale="bn"
        cmsContent={content}
        activeLanguages={activeLanguages}
        siteName={siteName}
      />
    </>
  );
}
