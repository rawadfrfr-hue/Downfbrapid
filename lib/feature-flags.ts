import type { CmsPageContentRecord } from './cms-types';

export const YOUTUBE_DOWNLOAD_UNAVAILABLE_MESSAGE =
  'YouTube video download is currently unavailable';

/**
 * Checks whether the YouTube Video Downloader feature is enabled.
 * Always keeps YouTube Transcript features unaffected.
 */
export function isYoutubeDownloaderEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_YOUTUBE === 'true';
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
    return /(?:^|[\s/])(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be|youtube-nocookie\.com)(?:\/|\?|$)/i.test(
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
 * NEXT_PUBLIC_ENABLE_YOUTUBE !== 'true', while preserving all YouTube Transcript mentions.
 */
export function sanitizeHomeTextForYoutubeFlag(text: string): string {
  if (process.env.NEXT_PUBLIC_ENABLE_YOUTUBE === 'true' || !text) return text;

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

export function sanitizeHomeKeywordsForYoutubeFlag(keywords: string[]): string[] {
  if (process.env.NEXT_PUBLIC_ENABLE_YOUTUBE === 'true') {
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
  content: CmsPageContentRecord
): CmsPageContentRecord {
  if (process.env.NEXT_PUBLIC_ENABLE_YOUTUBE === 'true' || content.pageSlug !== 'home') {
    return content;
  }

  return {
    ...content,
    heroTitle: sanitizeHomeTextForYoutubeFlag(content.heroTitle),
    heroSubtitle: sanitizeHomeTextForYoutubeFlag(content.heroSubtitle),
    placeholder: sanitizeHomeTextForYoutubeFlag(content.placeholder),
    featuresSubtitle: sanitizeHomeTextForYoutubeFlag(content.featuresSubtitle),
    features: content.features.map((f) => ({
      title: sanitizeHomeTextForYoutubeFlag(f.title),
      description: sanitizeHomeTextForYoutubeFlag(f.description),
    })),
    guideBadge: sanitizeHomeTextForYoutubeFlag(content.guideBadge),
    guideTitle: sanitizeHomeTextForYoutubeFlag(content.guideTitle),
    guideParagraphs: content.guideParagraphs.map((p) => sanitizeHomeTextForYoutubeFlag(p)),
    supportedFormats: content.supportedFormats.map((fmt) => sanitizeHomeTextForYoutubeFlag(fmt)),
    howToSteps: content.howToSteps.map((s) => ({
      title: sanitizeHomeTextForYoutubeFlag(s.title),
      description: sanitizeHomeTextForYoutubeFlag(s.description),
    })),
    faqs: content.faqs.map((faq) => ({
      question: sanitizeHomeTextForYoutubeFlag(faq.question),
      answer: sanitizeHomeTextForYoutubeFlag(faq.answer),
    })),
    seoTitle: sanitizeHomeTextForYoutubeFlag(content.seoTitle),
    seoDescription: sanitizeHomeTextForYoutubeFlag(content.seoDescription),
    seoKeywords: sanitizeHomeKeywordsForYoutubeFlag(content.seoKeywords),
    ogTitle: sanitizeHomeTextForYoutubeFlag(content.ogTitle),
    ogDescription: sanitizeHomeTextForYoutubeFlag(content.ogDescription),
  };
}
