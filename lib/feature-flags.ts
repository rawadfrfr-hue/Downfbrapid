import type { CmsPageContentRecord } from './cms-types';

export const YOUTUBE_DOWNLOAD_UNAVAILABLE_MESSAGE =
  'YouTube video download is currently unavailable';

function parseBooleanFlag(raw: string | undefined): boolean {
  if (!raw) return false;
  const normalized = raw.trim().replace(/^(['"])(.*)\1$/, '$2').trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on';
}

/**
 * Checks whether the YouTube Video Downloader feature is enabled.
 * Reads dynamically at runtime on the server so Next.js/webpack never freezes
 * a stale build-time value when Vercel env vars are updated.
 * Always keeps YouTube Transcript features unaffected.
 */
export function isYoutubeDownloaderEnabled(): boolean {
  if (typeof window === 'undefined' && typeof process !== 'undefined' && process.env) {
    const publicEnvKey = 'NEXT_PUBLIC_ENABLE_YOUTUBE';
    const serverEnvKey = 'ENABLE_YOUTUBE';
    const runtimeValue = process.env[publicEnvKey] ?? process.env[serverEnvKey];
    if (runtimeValue !== undefined) {
      return parseBooleanFlag(runtimeValue);
    }
  }

  return parseBooleanFlag(process.env.NEXT_PUBLIC_ENABLE_YOUTUBE);
}

function isHostOrSubdomain(hostname: string, rootDomain: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '');
  return host === rootDomain || host.endsWith(`.${rootDomain}`);
}

/**
 * Detects whether a user-entered string or URL points to YouTube
 * (youtube.com, youtu.be, youtube-nocookie.com, including subdomains and Shorts).
 */
export function isYouTubeUrl(rawInput: string): boolean {
  if (!rawInput || typeof rawInput !== 'string') return false;
  const trimmed = rawInput.trim();
  if (!trimmed) return false;

  const httpMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  const candidate = httpMatch ? httpMatch[0] : `https://${trimmed.replace(/^\/+/, '')}`;

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    return (
      isHostOrSubdomain(host, 'youtube.com') ||
      isHostOrSubdomain(host, 'youtu.be') ||
      isHostOrSubdomain(host, 'youtube-nocookie.com')
    );
  } catch {
    return /(?:^|[\s/])(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be|youtube-nocookie.com)(?:\/|\?|$)/i.test(
      trimmed
    );
  }
}

/**
 * Detects whether a proxy media URL targets YouTube / GoogleVideo hosts.
 */
export function isYouTubeMediaHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '');
  return (
    isHostOrSubdomain(host, 'youtube.com') ||
    isHostOrSubdomain(host, 'youtu.be') ||
    isHostOrSubdomain(host, 'youtube-nocookie.com') ||
    isHostOrSubdomain(host, 'googlevideo.com')
  );
}

/**
 * Removes YouTube Video Downloader mentions from Home page copy when
 * NEXT_PUBLIC_ENABLE_YOUTUBE is not enabled, while preserving all YouTube Transcript mentions.
 */
export function sanitizeHomeTextForYoutubeFlag(
  text: string,
  youtubeEnabled: boolean = isYoutubeDownloaderEnabled()
): string {
  if (youtubeEnabled || !text) return text;

  return text
    // English homepage phrases
    .replace(
      /Facebook,\s*YouTube,\s*Instagram,\s*TikTok,\s*and Reddit/gi,
      'Facebook, Instagram, TikTok, and Reddit'
    )
    .replace(
      /Facebook,\s*YouTube,\s*Instagram,\s*TikTok,\s*or Reddit/gi,
      'Facebook, Instagram, TikTok, or Reddit'
    )
    .replace(
      /Facebook,\s*YouTube,\s*Instagram,\s*and TikTok/gi,
      'Facebook, Instagram, and TikTok'
    )
    .replace(/YouTube and Reddit videos/gi, 'Reddit videos')
    .replace(
      /YouTube Shorts,\s*Instagram Reels & Facebook Watch Clips/gi,
      'Instagram Reels & Facebook Watch Clips'
    )
    .replace(/Reel,\s*Post,\s*or Short/gi, 'Reel, or Post')
    .replace(
      /YouTube \(standard videos, Shorts, and transcripts\),\s*/gi,
      ''
    )
    .replace(/YouTube \(standard videos and Shorts\),\s*/gi, '')
    .replace(/YouTube Video Downloader/gi, 'Video Downloader')
    .replace(/,\s*YouTube,/gi, ',')
    // Bengali homepage phrases
    .replace(
      /ফেসবুক,\s*ইউটিউব,\s*ইনস্টাগ্রাম,\s*টিকটক\s*এবং\s*রেডিট/g,
      'ফেসবুক, ইনস্টাগ্রাম, টিকটক এবং রেডিট'
    )
    .replace(
      /ফেসবুক,\s*ইউটিউব,\s*ইনস্টাগ্রাম,\s*টিকটক\s*বা\s*রেডিট/g,
      'ফেসবুক, ইনস্টাগ্রাম, টিকটক বা রেডিট'
    )
    .replace(
      /ফেসবুক,\s*ইউটিউব,\s*ইনস্টাগ্রাম,\s*টিকটক\s*ও\s*রেডিট/g,
      'ফেসবুক, ইনস্টাগ্রাম, টিকটক ও রেডিট'
    )
    .replace(
      /ফেসবুক,\s*ইউটিউব,\s*ইনস্টাগ্রাম\s*ও\s*টিকটক/g,
      'ফেসবুক, ইনস্টাগ্রাম ও টিকটক'
    )
    .replace(
      /ফেসবুক রিলস,\s*ইউটিউব টিউটোরিয়াল,\s*ইনস্টাগ্রাম ভিডিও/g,
      'ফেসবুক রিলস, ইনস্টাগ্রাম ভিডিও'
    )
    .replace(/ইউটিউব ও রেডিট ভিডিওতে/g, 'রেডিট ভিডিওতে')
    .replace(
      /ইউটিউব শর্টস,\s*ইনস্টাগ্রাম রিলস ও ফেসবুক Watch ক্লিপ/g,
      'ইনস্টাগ্রাম রিলস ও ফেসবুক Watch ক্লিপ'
    )
    .replace(/ইউটিউব \(ভিডিও, শর্টস ও ট্রান্সক্রিপ্ট\),\s*/g, '')
    .replace(
      /fb\.watch,\s*youtu\.be,\s*vm\.tiktok\.com,\s*redd\.it/gi,
      'fb.watch, vm.tiktok.com, redd.it'
    )
    .replace(/,\s*ইউটিউব,/g, ',');
}

export function sanitizeHomeKeywordsForYoutubeFlag(
  keywords: string[],
  youtubeEnabled: boolean = isYoutubeDownloaderEnabled()
): string[] {
  if (youtubeEnabled) {
    return keywords;
  }

  return keywords.filter((kw) => {
    const lower = kw.toLowerCase();
    // Preserve YouTube transcript keywords while hiding YouTube video downloader keywords
    if (lower.includes('transcript') || kw.includes('ট্রান্সক্রিপ্ট')) return true;
    return !lower.includes('youtube') && !kw.includes('ইউটিউব');
  });
}

export function sanitizeHomeCmsContentForYoutubeFlag(
  content: CmsPageContentRecord,
  youtubeEnabled: boolean = isYoutubeDownloaderEnabled()
): CmsPageContentRecord {
  if (youtubeEnabled || content.pageSlug !== 'home') {
    return content;
  }

  return {
    ...content,
    heroTitle: sanitizeHomeTextForYoutubeFlag(content.heroTitle, youtubeEnabled),
    heroSubtitle: sanitizeHomeTextForYoutubeFlag(content.heroSubtitle, youtubeEnabled),
    placeholder: sanitizeHomeTextForYoutubeFlag(content.placeholder, youtubeEnabled),
    featuresSubtitle: sanitizeHomeTextForYoutubeFlag(content.featuresSubtitle, youtubeEnabled),
    features: content.features.map((f) => ({
      title: sanitizeHomeTextForYoutubeFlag(f.title, youtubeEnabled),
      description: sanitizeHomeTextForYoutubeFlag(f.description, youtubeEnabled),
    })),
    guideBadge: sanitizeHomeTextForYoutubeFlag(content.guideBadge, youtubeEnabled),
    guideTitle: sanitizeHomeTextForYoutubeFlag(content.guideTitle, youtubeEnabled),
    guideParagraphs: content.guideParagraphs.map((p) =>
      sanitizeHomeTextForYoutubeFlag(p, youtubeEnabled)
    ),
    supportedFormats: content.supportedFormats.map((fmt) =>
      sanitizeHomeTextForYoutubeFlag(fmt, youtubeEnabled)
    ),
    howToSteps: content.howToSteps.map((s) => ({
      title: sanitizeHomeTextForYoutubeFlag(s.title, youtubeEnabled),
      description: sanitizeHomeTextForYoutubeFlag(s.description, youtubeEnabled),
    })),
    faqs: content.faqs.map((faq) => ({
      question: sanitizeHomeTextForYoutubeFlag(faq.question, youtubeEnabled),
      answer: sanitizeHomeTextForYoutubeFlag(faq.answer, youtubeEnabled),
    })),
    seoTitle: sanitizeHomeTextForYoutubeFlag(content.seoTitle, youtubeEnabled),
    seoDescription: sanitizeHomeTextForYoutubeFlag(content.seoDescription, youtubeEnabled),
    seoKeywords: sanitizeHomeKeywordsForYoutubeFlag(content.seoKeywords, youtubeEnabled),
    ogTitle: sanitizeHomeTextForYoutubeFlag(content.ogTitle, youtubeEnabled),
    ogDescription: sanitizeHomeTextForYoutubeFlag(content.ogDescription, youtubeEnabled),
  };
}
