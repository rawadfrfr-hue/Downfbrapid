import { NextRequest, NextResponse } from 'next/server';
import { getPlatformConfigsCached, recordDownloadEvent } from '@/lib/cms-store';
import type { CmsPlatformKey } from '@/lib/cms-types';
import { getYtdlpBackendUrl } from '@/lib/ytdlp-backend';
import { buildSignedDownloadProxyUrl } from '@/lib/download-token';
import { checkRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const TIKTOK_FALLBACK_THUMB =
  'https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=800&q=80';
const DEFAULT_FALLBACK_THUMB =
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80';

function extractHttpUrl(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0] : trimmed;
}

function detectPlatform(url: string, fallbackPlatform: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('youtube-nocookie.com')) {
    return 'youtube';
  }
  if (lower.includes('instagram.com') || lower.includes('instagr.am')) {
    return 'instagram';
  }
  if (lower.includes('tiktok.com') || lower.includes('vt.tiktok.com') || lower.includes('vm.tiktok.com')) {
    return 'tiktok';
  }
  if (lower.includes('facebook.com') || lower.includes('fb.watch') || lower.includes('fb.gg') || lower.includes('fb.com')) {
    return 'facebook';
  }
  if (
    lower.includes('reddit.com') ||
    lower.includes('redd.it') ||
    lower.includes('v.redd.it') ||
    lower.includes('rxddit.com')
  ) {
    return 'reddit';
  }
  return fallbackPlatform;
}

function formatDuration(seconds: unknown): string {
  const num = typeof seconds === 'number' ? seconds : Number(seconds);
  if (!Number.isFinite(num) || num <= 0) return 'Public Video';
  const total = Math.floor(num);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes: unknown): string | null {
  const num = typeof bytes === 'number' ? bytes : Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return null;
  const mb = num / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = num / 1024;
  return `${Math.round(kb)} KB`;
}

function sanitizeFileBase(title: string, fallbackId: string): string {
  const cleaned = title
    .replace(/[^\w.\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned || `TikTok_${fallbackId}`;
}

function buildDownloadProxyUrl(mediaUrl: string, filename: string, inline: boolean = false): string {
  return buildSignedDownloadProxyUrl(mediaUrl, filename, inline);
}

interface TikwmAuthor {
  unique_id?: string;
  nickname?: string;
}

interface TikwmData {
  id?: string;
  title?: string;
  play?: string;
  hdplay?: string;
  wmplay?: string;
  size?: number;
  hd_size?: number;
  duration?: number;
  play_count?: number;
  cover?: string;
  origin_cover?: string;
  author?: TikwmAuthor;
}

interface TikwmResponse {
  code?: number;
  msg?: string;
  data?: TikwmData;
}

function resolveTikwmMediaUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  if (raw.startsWith('/')) return `https://www.tikwm.com${raw}`;
  return raw;
}

async function fetchTikwmOnce(cleanUrl: string, signal: AbortSignal): Promise<TikwmResponse> {
  const body = new URLSearchParams({
    url: cleanUrl,
    hd: '1',
  });

  const res = await fetch('https://www.tikwm.com/api/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'application/json, text/plain, */*',
    },
    body: body.toString(),
    signal,
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`TikTok extractor returned HTTP ${res.status}.`);
  }

  return (await res.json()) as TikwmResponse;
}

async function extractTikTokVideo(cleanUrl: string, timeoutMs: number = 15000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let payload = await fetchTikwmOnce(cleanUrl, controller.signal);

    // tikwm free tier occasionally asks for 1 req/sec spacing
    if (payload?.code === -1 && String(payload?.msg || '').toLowerCase().includes('limit')) {
      await new Promise((resolve) => setTimeout(resolve, 1150));
      payload = await fetchTikwmOnce(cleanUrl, controller.signal);
    }

    if (payload?.code !== 0 || !payload?.data) {
      throw new Error(
        payload?.msg || 'Unable to extract TikTok video. Please verify the link is public and valid.'
      );
    }

    const d = payload.data;
    const videoId = String(d.id || Date.now());
    const standardRawUrl = resolveTikwmMediaUrl(d.play);
    const highRawUrl = resolveTikwmMediaUrl(d.hdplay) || standardRawUrl;

    if (!standardRawUrl && !highRawUrl) {
      throw new Error('No watermark-free MP4 stream was found for this TikTok link.');
    }

    const finalStandardUrl = standardRawUrl || highRawUrl;
    const finalHighUrl = highRawUrl || standardRawUrl;

    const title = (d.title || 'TikTok Video').replace(/\s+/g, ' ').trim().slice(0, 160);
    const author = d.author?.unique_id
      ? `@${d.author.unique_id}`
      : d.author?.nickname || '@tiktok';
    const thumbnail =
      resolveTikwmMediaUrl(d.origin_cover || d.cover) || TIKTOK_FALLBACK_THUMB;
    const duration = formatDuration(d.duration);
    const views =
      typeof d.play_count === 'number' && d.play_count > 0
        ? `${d.play_count.toLocaleString()} views`
        : 'Public Video';

    const standardSize = formatBytes(d.size) || 'Standard MP4';
    const highSize = formatBytes(d.hd_size || d.size) || 'HD MP4';
    const fileBase = sanitizeFileBase(title, videoId);

    const standardDownloadUrl = buildDownloadProxyUrl(
      finalStandardUrl,
      `${fileBase}_standard_no_watermark.mp4`,
      false
    );
    const standardPreviewUrl = buildDownloadProxyUrl(
      finalStandardUrl,
      `${fileBase}_standard_no_watermark.mp4`,
      true
    );

    const highDownloadUrl = buildDownloadProxyUrl(
      finalHighUrl,
      `${fileBase}_high_no_watermark.mp4`,
      false
    );
    const highPreviewUrl = buildDownloadProxyUrl(
      finalHighUrl,
      `${fileBase}_high_no_watermark.mp4`,
      true
    );

    return {
      id: `tiktok_${videoId}`,
      originalUrl: cleanUrl,
      title,
      author,
      views,
      duration,
      thumbnail,
      platform: 'TikTok',
      isSingleQuality: false,
      qualityList: [
        {
          id: 'sd',
          quality: 'Standard quality (without watermark)',
          label: 'Standard quality (without watermark)',
          sublabel: `Watermark-Free • ${standardSize}`,
          url: standardPreviewUrl,
          downloadUrl: standardDownloadUrl,
          qualityLabel: 'Standard quality (without watermark)',
          format: 'MP4',
          badge: 'NO WATERMARK',
        },
        {
          id: 'hd',
          quality: 'High quality (without watermark)',
          label: 'High quality (without watermark)',
          sublabel: `Watermark-Free • ${highSize}`,
          url: highPreviewUrl,
          downloadUrl: highDownloadUrl,
          qualityLabel: 'High quality (without watermark)',
          format: 'MP4',
          badge: 'HD • NO WATERMARK',
        },
      ],
      qualities: {
        hd: {
          quality: 'High quality (without watermark)',
          url: highPreviewUrl,
          downloadUrl: highDownloadUrl,
          size: highSize,
          format: 'MP4',
        },
        sd: {
          quality: 'Standard quality (without watermark)',
          url: standardPreviewUrl,
          downloadUrl: standardDownloadUrl,
          size: standardSize,
          format: 'MP4',
        },
      },
    };
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeTikTokBackendData(
  data: Record<string, unknown>,
  cleanUrl: string
): Record<string, unknown> {
  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'TikTok Video';
  const fileBase = sanitizeFileBase(title, String(data.id || Date.now()));
  const existingList = Array.isArray(data.qualityList)
    ? (data.qualityList as Array<Record<string, unknown>>)
    : [];
  const qualities = (data.qualities || {}) as Record<string, Record<string, unknown>>;

  const wrapIfExternal = (rawUrl: unknown, suffix: string, inline: boolean) => {
    if (typeof rawUrl !== 'string' || !rawUrl) return '';
    if (rawUrl.startsWith('/api/') || rawUrl.includes('/api/proxy') || rawUrl.includes('/api/merge')) {
      return rawUrl;
    }
    return buildDownloadProxyUrl(rawUrl, `${fileBase}_${suffix}.mp4`, inline);
  };

  const hdSource =
    (qualities.hd?.downloadUrl as string) ||
    (qualities.hd?.url as string) ||
    (existingList[0]?.downloadUrl as string) ||
    (existingList[0]?.url as string) ||
    '';

  const sdSource =
    (qualities.sd?.downloadUrl as string) ||
    (qualities.sd?.url as string) ||
    (existingList[1]?.downloadUrl as string) ||
    (existingList[1]?.url as string) ||
    hdSource;

  const standardDownloadUrl = wrapIfExternal(sdSource, 'standard_no_watermark', false);
  const standardPreviewUrl = wrapIfExternal(sdSource, 'standard_no_watermark', true);
  const highDownloadUrl = wrapIfExternal(hdSource, 'high_no_watermark', false);
  const highPreviewUrl = wrapIfExternal(hdSource, 'high_no_watermark', true);

  const sdSize = (qualities.sd?.size as string) || 'Standard MP4';
  const hdSize = (qualities.hd?.size as string) || 'HD MP4';

  return {
    ...data,
    originalUrl: cleanUrl,
    platform: 'TikTok',
    isSingleQuality: false,
    thumbnail: data.thumbnail || TIKTOK_FALLBACK_THUMB,
    qualityList: [
      {
        id: 'sd',
        quality: 'Standard quality (without watermark)',
        label: 'Standard quality (without watermark)',
        sublabel: `Watermark-Free • ${sdSize}`,
        url: standardPreviewUrl,
        downloadUrl: standardDownloadUrl,
        qualityLabel: 'Standard quality (without watermark)',
        format: 'MP4',
        badge: 'NO WATERMARK',
      },
      {
        id: 'hd',
        quality: 'High quality (without watermark)',
        label: 'High quality (without watermark)',
        sublabel: `Watermark-Free • ${hdSize}`,
        url: highPreviewUrl,
        downloadUrl: highDownloadUrl,
        qualityLabel: 'High quality (without watermark)',
        format: 'MP4',
        badge: 'HD • NO WATERMARK',
      },
    ],
    qualities: {
      hd: {
        quality: 'High quality (without watermark)',
        url: highPreviewUrl,
        downloadUrl: highDownloadUrl,
        size: hdSize,
        format: 'MP4',
      },
      sd: {
        quality: 'Standard quality (without watermark)',
        url: standardPreviewUrl,
        downloadUrl: standardDownloadUrl,
        size: sdSize,
        format: 'MP4',
      },
    },
  };
}

interface RedditVideoMeta {
  fallback_url?: string;
  height?: number;
  width?: number;
  duration?: number;
  is_gif?: boolean;
  has_audio?: boolean;
}

interface RedditPostData {
  id?: string;
  title?: string;
  author?: string;
  subreddit_name_prefixed?: string;
  score?: number;
  thumbnail?: string;
  is_video?: boolean;
  url?: string;
  secure_media?: { reddit_video?: RedditVideoMeta };
  media?: { reddit_video?: RedditVideoMeta };
  preview?: {
    images?: Array<{ source?: { url?: string } }>;
    reddit_video_preview?: RedditVideoMeta;
  };
  crosspost_parent_list?: RedditPostData[];
}

async function probeRemoteStreamOk(targetUrl: string, signal: AbortSignal): Promise<{ ok: boolean; bytes: number | null }> {
  try {
    const res = await fetch(targetUrl, {
      method: 'HEAD',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://www.reddit.com/',
      },
      redirect: 'follow',
      signal,
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, bytes: null };
    const len = Number(res.headers.get('content-length') || 0);
    return { ok: true, bytes: Number.isFinite(len) && len > 0 ? len : null };
  } catch {
    return { ok: false, bytes: null };
  }
}

async function extractRedditVideoFallback(cleanUrl: string, timeoutMs: number = 18000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const browserHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: 'application/json,text/html;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  try {
    let resolvedUrl = cleanUrl.replace('rxddit.com', 'reddit.com');
    const parsedInitial = new URL(resolvedUrl);

    if (
      parsedInitial.hostname.includes('redd.it') &&
      !parsedInitial.hostname.startsWith('v.redd.it')
    ) {
      const shortId = parsedInitial.pathname.split('/').filter(Boolean)[0];
      if (shortId) {
        resolvedUrl = `https://www.reddit.com/comments/${shortId}`;
      }
    } else if (parsedInitial.pathname.includes('/s/') || parsedInitial.hostname.startsWith('v.redd.it')) {
      const redirRes = await fetch(resolvedUrl, {
        method: 'GET',
        headers: browserHeaders,
        redirect: 'follow',
        signal: controller.signal,
        cache: 'no-store',
      });
      if (redirRes.url) {
        resolvedUrl = redirRes.url;
      }
    }

    const parsedResolved = new URL(resolvedUrl);
    const commentMatch = parsedResolved.pathname.match(/\/comments\/([a-z0-9]+)/i);
    if (!commentMatch) {
      throw new Error('Unable to locate the Reddit post ID. Please paste a valid Reddit video post URL.');
    }

    const postId = commentMatch[1];
    let listingPayload: unknown = null;
    for (const host of ['www.reddit.com', 'old.reddit.com']) {
      const jsonEndpoint = `https://${host}/comments/${postId}.json?raw_json=1`;
      const res = await fetch(jsonEndpoint, {
        method: 'GET',
        headers: {
          ...browserHeaders,
          Accept: 'application/json',
        },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (res.ok) {
        listingPayload = await res.json().catch(() => null);
        if (listingPayload) break;
      }
    }

    if (!Array.isArray(listingPayload)) {
      throw new Error('Reddit temporarily blocked or failed to return post metadata.');
    }

    const firstChild = listingPayload[0]?.data?.children?.[0]?.data as RedditPostData | undefined;
    if (!firstChild) {
      throw new Error('Reddit post was not found or may have been deleted.');
    }

    const post =
      firstChild.crosspost_parent_list && firstChild.crosspost_parent_list.length > 0
        ? firstChild.crosspost_parent_list[0]
        : firstChild;

    const redditVideo =
      post.secure_media?.reddit_video ||
      post.media?.reddit_video ||
      post.preview?.reddit_video_preview;

    if (!redditVideo?.fallback_url) {
      throw new Error('No downloadable video stream was found in this Reddit post.');
    }

    const fallbackUrl = redditVideo.fallback_url;
    const baseMediaUrl = fallbackUrl.split('/DASH_')[0].split('?')[0];
    const maxHeight = Number(redditVideo.height || 720);

    // Probe Reddit audio track (v.redd.it stores audio separately)
    let audioUrl: string | null = null;
    let audioBytes: number | null = null;
    if (!redditVideo.is_gif) {
      for (const audioCandidate of [
        `${baseMediaUrl}/DASH_AUDIO_128.mp4`,
        `${baseMediaUrl}/DASH_AUDIO_64.mp4`,
        `${baseMediaUrl}/DASH_audio.mp4`,
        `${baseMediaUrl}/audio`,
      ]) {
        const probe = await probeRemoteStreamOk(audioCandidate, controller.signal);
        if (probe.ok) {
          audioUrl = audioCandidate;
          audioBytes = probe.bytes;
          break;
        }
      }
    }

    const candidateHeights = [1080, 720, 480, 360, 240].filter((h) => h <= maxHeight);
    if (!candidateHeights.includes(maxHeight) && maxHeight > 0) {
      candidateHeights.unshift(maxHeight);
    }

    const availableVideos: Array<{ height: number; url: string; bytes: number | null }> = [];
    for (const h of candidateHeights) {
      const candidateUrl = `${baseMediaUrl}/DASH_${h}.mp4?source=fallback`;
      const probe = await probeRemoteStreamOk(candidateUrl, controller.signal);
      if (probe.ok) {
        availableVideos.push({ height: h, url: candidateUrl, bytes: probe.bytes });
      }
    }

    if (availableVideos.length === 0) {
      const fallbackProbe = await probeRemoteStreamOk(fallbackUrl, controller.signal);
      availableVideos.push({
        height: maxHeight || 720,
        url: fallbackUrl,
        bytes: fallbackProbe.bytes,
      });
    }

    const title = (post.title || 'Reddit Video').replace(/\s+/g, ' ').trim().slice(0, 160);
    const author = post.author
      ? `u/${post.author}${post.subreddit_name_prefixed ? ` • ${post.subreddit_name_prefixed}` : ''}`
      : post.subreddit_name_prefixed || 'Reddit User';
    const rawThumb =
      post.preview?.images?.[0]?.source?.url ||
      (post.thumbnail && post.thumbnail.startsWith('http') ? post.thumbnail : '');
    const thumbnail = rawThumb ? rawThumb.replace(/&amp;/g, '&') : DEFAULT_FALLBACK_THUMB;
    const duration = formatDuration(redditVideo.duration);
    const views =
      typeof post.score === 'number' && post.score > 0
        ? `${post.score.toLocaleString()} upvotes`
        : 'Public Video';
    const fileBase = sanitizeFileBase(title, postId).replace(/^TikTok_/, 'Reddit_');

    const qualityList: Array<Record<string, unknown>> = availableVideos.map((v, idx) => {
      const qLabel =
        v.height >= 1080
          ? `${v.height}p Full HD`
          : v.height >= 720
          ? `${v.height}p HD`
          : v.height >= 480
          ? `${v.height}p SD`
          : `${v.height}p`;
      const totalBytes =
        v.bytes && audioBytes ? v.bytes + audioBytes : v.bytes || null;
      const sizeStr = formatBytes(totalBytes) || (audioUrl ? 'HD Video + Audio' : 'Direct MP4');
      const proxiedVideoUrl = buildDownloadProxyUrl(v.url, `${fileBase}_${v.height}p.mp4`, true);
      const proxiedVideoDl = buildDownloadProxyUrl(v.url, `${fileBase}_${v.height}p.mp4`, false);

      if (audioUrl) {
        const proxiedAudioUrl = buildDownloadProxyUrl(audioUrl, `${fileBase}_audio.m4a`, true);
        return {
          id: `${v.height}p_${idx}`,
          quality: qLabel,
          label: qLabel,
          sublabel: `${sizeStr} • Video + Audio`,
          url: proxiedVideoUrl,
          downloadUrl: proxiedVideoDl,
          qualityLabel: qLabel,
          format: 'MP4',
          badge: qLabel,
          requiresClientMerge: true,
          videoUrl: proxiedVideoUrl,
          audioUrl: proxiedAudioUrl,
          vcodec: 'avc1',
          acodec: 'mp4a',
          videoExt: 'mp4',
          audioExt: 'm4a',
        };
      }

      return {
        id: `${v.height}p_${idx}`,
        quality: qLabel,
        label: qLabel,
        sublabel: `${sizeStr} • Direct MP4`,
        url: proxiedVideoUrl,
        downloadUrl: proxiedVideoDl,
        qualityLabel: qLabel,
        format: 'MP4',
        badge: qLabel,
        requiresClientMerge: false,
      };
    });

    const proxiedAudioDownload = audioUrl
      ? buildDownloadProxyUrl(audioUrl, `${fileBase}_audio.m4a`, false)
      : undefined;
    const proxiedAudioPreview = audioUrl
      ? buildDownloadProxyUrl(audioUrl, `${fileBase}_audio.m4a`, true)
      : undefined;

    if (audioUrl && proxiedAudioDownload && proxiedAudioPreview) {
      const aSize = formatBytes(audioBytes) || 'Direct Audio';
      qualityList.push({
        id: 'audio',
        quality: 'Audio',
        label: 'M4A - Audio Only',
        sublabel: `${aSize} • High Quality Audio`,
        url: proxiedAudioPreview,
        downloadUrl: proxiedAudioDownload,
        qualityLabel: 'M4A Audio Only',
        format: 'M4A',
        badge: 'AUDIO',
        requiresClientMerge: false,
      });
    }

    const hdItem = qualityList[0];
    const sdItem = qualityList.length > 1 && qualityList[1].id !== 'audio' ? qualityList[1] : undefined;

    return {
      id: `reddit_${postId}`,
      originalUrl: cleanUrl,
      title,
      author,
      views,
      duration,
      thumbnail,
      platform: 'Reddit',
      isSingleQuality: false,
      previewUrl: hdItem.url,
      bestVideoUrl: hdItem.videoUrl || hdItem.downloadUrl,
      bestAudioUrl: proxiedAudioDownload,
      qualityList,
      qualities: {
        hd: {
          quality: hdItem.qualityLabel,
          url: hdItem.url,
          downloadUrl: hdItem.downloadUrl,
          size: hdItem.sublabel,
          format: 'MP4',
          requiresClientMerge: hdItem.requiresClientMerge,
          ...(hdItem.videoUrl ? { videoUrl: hdItem.videoUrl } : {}),
          ...(hdItem.audioUrl ? { audioUrl: hdItem.audioUrl } : {}),
          ...(hdItem.vcodec ? { vcodec: hdItem.vcodec } : {}),
          ...(hdItem.acodec ? { acodec: hdItem.acodec } : {}),
          ...(hdItem.videoExt ? { videoExt: hdItem.videoExt } : {}),
          ...(hdItem.audioExt ? { audioExt: hdItem.audioExt } : {}),
        },
        ...(sdItem
          ? {
              sd: {
                quality: sdItem.qualityLabel,
                url: sdItem.url,
                downloadUrl: sdItem.downloadUrl,
                size: sdItem.sublabel,
                format: 'MP4',
                requiresClientMerge: sdItem.requiresClientMerge,
                ...(sdItem.videoUrl ? { videoUrl: sdItem.videoUrl } : {}),
                ...(sdItem.audioUrl ? { audioUrl: sdItem.audioUrl } : {}),
                ...(sdItem.vcodec ? { vcodec: sdItem.vcodec } : {}),
                ...(sdItem.acodec ? { acodec: sdItem.acodec } : {}),
                ...(sdItem.videoExt ? { videoExt: sdItem.videoExt } : {}),
                ...(sdItem.audioExt ? { audioExt: sdItem.audioExt } : {}),
              },
            }
          : {}),
        ...(proxiedAudioDownload && proxiedAudioPreview
          ? {
              audio: {
                quality: 'M4A Audio',
                url: proxiedAudioPreview,
                downloadUrl: proxiedAudioDownload,
                size: formatBytes(audioBytes) || 'Audio Track',
                format: 'M4A',
                requiresClientMerge: false,
              },
            }
          : {}),
      },
    };
  } finally {
    clearTimeout(timeout);
  }
}


export async function POST(req: NextRequest) {
  const minRl = checkRateLimit(req, 'fetch-video-min', 25, 60_000);
  if (!minRl.allowed) {
    return NextResponse.json(
      { success: false, error: 'Too many requests. Please wait a minute and try again.' },
      { status: 429, headers: { 'Retry-After': String(minRl.retryAfterSeconds) } }
    );
  }
  const hourRl = checkRateLimit(req, 'fetch-video-hr', 120, 3_600_000);
  if (!hourRl.allowed) {
    return NextResponse.json(
      { success: false, error: 'Hourly request limit reached. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(hourRl.retryAfterSeconds) } }
    );
  }

  try {
    const body = await req.json();
    const rawUrl = body?.url;
    const requestedPlatform = typeof body?.platform === 'string' ? body.platform : 'facebook';

    if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid video URL.' },
        { status: 400 }
      );
    }

    if (rawUrl.length > 2048) {
      return NextResponse.json(
        { success: false, error: 'URL exceeds maximum allowed length.' },
        { status: 400 }
      );
    }

    const cleanUrl = extractHttpUrl(rawUrl);
    try {
      const parsed = new URL(cleanUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Invalid protocol');
      }
    } catch {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid http:// or https:// video URL.' },
        { status: 400 }
      );
    }

    const detectedPlatform = detectPlatform(cleanUrl, requestedPlatform);

    if (!['facebook', 'youtube', 'instagram', 'tiktok', 'reddit'].includes(detectedPlatform)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Unsupported link. Please paste a valid Facebook, YouTube, Instagram, TikTok, or Reddit video URL.',
        },
        { status: 400 }
      );
    }

    const platformKey = detectedPlatform as CmsPlatformKey;
    const locale = typeof body?.locale === 'string' ? body.locale : 'en';

    const platformConfigs = await getPlatformConfigsCached();
    const activePlatformCfg = platformConfigs.find((p) => p.platform === platformKey);

    if (activePlatformCfg && !activePlatformCfg.isEnabled) {
      const pauseReason =
        activePlatformCfg.statusNote?.trim() ||
        `${platformKey.charAt(0).toUpperCase() + platformKey.slice(1)} downloads are temporarily paused for maintenance.`;
      await recordDownloadEvent({
        platform: platformKey,
        videoUrl: cleanUrl,
        status: 'FAILED',
        errorMessage: pauseReason,
        errorCode: 'PLATFORM_DISABLED',
        locale,
      });
      return NextResponse.json({ success: false, error: pauseReason }, { status: 503 });
    }

    const backendBaseUrl = getYtdlpBackendUrl();

    // For TikTok: extract watermark-free Standard & High quality streams directly first,
    // falling back to YTDLP_BACKEND_URL if configured.
    if (detectedPlatform === 'tiktok') {
      try {
        const tiktokData = await extractTikTokVideo(cleanUrl, backendBaseUrl ? 9000 : 16000);
        await recordDownloadEvent({
          platform: 'tiktok',
          videoUrl: cleanUrl,
          status: 'SUCCESS',
          quality: 'HD No Watermark',
          locale,
        });
        return NextResponse.json({ success: true, data: tiktokData });
      } catch (tiktokErr: unknown) {
        if (!backendBaseUrl) {
          const msg =
            tiktokErr instanceof Error
              ? tiktokErr.message
              : 'Unable to download this TikTok video. Please verify the link is public.';
          await recordDownloadEvent({
            platform: 'tiktok',
            videoUrl: cleanUrl,
            status: 'FAILED',
            errorMessage: msg,
            errorCode: 'TIKTOK_EXTRACT_FAILED',
            locale,
          });
          return NextResponse.json({ success: false, error: msg }, { status: 422 });
        }
        // Otherwise continue to YTDLP_BACKEND_URL fallback below
      }
    }

    if (!backendBaseUrl) {
      if (detectedPlatform === 'reddit') {
        try {
          const redditData = await extractRedditVideoFallback(cleanUrl, 18000);
          await recordDownloadEvent({
            platform: 'reddit',
            videoUrl: cleanUrl,
            status: 'SUCCESS',
            quality: 'HD',
            locale,
          });
          return NextResponse.json({ success: true, data: redditData });
        } catch (redditErr: unknown) {
          const msg =
            redditErr instanceof Error
              ? redditErr.message
              : 'Unable to extract Reddit video. Please verify the post link is public.';
          await recordDownloadEvent({
            platform: 'reddit',
            videoUrl: cleanUrl,
            status: 'FAILED',
            errorMessage: msg,
            errorCode: 'REDDIT_EXTRACT_FAILED',
            locale,
          });
          return NextResponse.json({ success: false, error: msg }, { status: 422 });
        }
      }

      const missingErr = 'Video extractor backend is not configured (missing YTDLP_BACKEND_URL).';
      await recordDownloadEvent({
        platform: platformKey,
        videoUrl: cleanUrl,
        status: 'FAILED',
        errorMessage: missingErr,
        errorCode: 'MISSING_BACKEND',
        locale,
      });
      return NextResponse.json(
        {
          success: false,
          error: missingErr,
        },
        { status: 500 }
      );
    }

    const apiSecret = process.env.YTDLP_API_SECRET?.trim() || '';
    const controller = new AbortController();
    const timeoutMs = detectedPlatform === 'youtube' ? 45000 : 25000;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiSecret) {
        headers['X-API-Key'] = apiSecret;
      }

      const requestBody = JSON.stringify({
        url: cleanUrl,
        platform: detectedPlatform,
        ...(activePlatformCfg?.cookies ? { cookies: activePlatformCfg.cookies } : {}),
        ...(activePlatformCfg?.proxyUrl ? { proxyUrl: activePlatformCfg.proxyUrl } : {}),
        ...(activePlatformCfg?.userAgent ? { userAgent: activePlatformCfg.userAgent } : {}),
      });

      let backendRes = await fetch(`${backendBaseUrl}/api/extract`, {
        method: 'POST',
        headers,
        body: requestBody,
        signal: controller.signal,
        cache: 'no-store',
      });

      // Retry once on transient Cloudflare/Altare gateway errors (502/503/504/520-524)
      if ([502, 503, 504, 520, 521, 522, 523, 524].includes(backendRes.status)) {
        await backendRes.body?.cancel().catch(() => {});
        await new Promise((resolve) => setTimeout(resolve, 650));
        backendRes = await fetch(`${backendBaseUrl}/api/extract`, {
          method: 'POST',
          headers,
          body: requestBody,
          signal: controller.signal,
          cache: 'no-store',
        });
      }

      clearTimeout(timeout);

      const payload = await backendRes.json().catch(() => null);

      if (!backendRes.ok || !payload?.success || !payload?.data) {
        if (detectedPlatform === 'reddit') {
          try {
            const redditData = await extractRedditVideoFallback(cleanUrl, 16000);
            await recordDownloadEvent({
              platform: 'reddit',
              videoUrl: cleanUrl,
              status: 'SUCCESS',
              quality: 'HD',
              locale,
            });
            return NextResponse.json({ success: true, data: redditData });
          } catch {
            // Fall through to backend error response
          }
        }
        const isGatewayFailure =
          !payload && [502, 503, 504, 520, 521, 522, 523, 524].includes(backendRes.status);
        const errMessage =
          payload?.detail ||
          payload?.error ||
          (isGatewayFailure
            ? `Video extractor backend is temporarily unavailable or timed out (HTTP ${backendRes.status}). Please try again in a moment.`
            : 'Unable to extract a direct download link for this video. Please verify the link is public.');
        await recordDownloadEvent({
          platform: platformKey,
          videoUrl: cleanUrl,
          status: 'FAILED',
          errorMessage: errMessage,
          errorCode: `HTTP_${backendRes.status}`,
          locale,
        });
        return NextResponse.json(
          { success: false, error: errMessage },
          { status: backendRes.status >= 400 && backendRes.status < 500 ? backendRes.status : 502 }
        );
      }

      const data = payload.data;
      const resolveBackendUrl = (maybeRelative: unknown) => {
        if (typeof maybeRelative === 'string' && maybeRelative.startsWith('/api/')) {
          return `${backendBaseUrl}${maybeRelative}`;
        }
        return maybeRelative;
      };

      const baseTitle = sanitizeFileBase(
        typeof data.title === 'string' ? data.title : 'SaveVibe_Video',
        String(data.id || Date.now())
      );

      const isBackendEndpointUrl = (val: string) =>
        val.startsWith('/api/') ||
        val.includes('/api/merge') ||
        val.includes('/api/proxy') ||
        val.includes('/api/download');

      const wrapSignedDownload = (
        resolved: unknown,
        suffix: string,
        ext: string,
        inline: boolean
      ) => {
        if (typeof resolved !== 'string' || !resolved) return resolved;
        if (isBackendEndpointUrl(resolved)) return resolved;
        if (/^https?:\/\//i.test(resolved)) {
          const cleanExt = (ext || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
          return buildSignedDownloadProxyUrl(resolved, `${baseTitle}_${suffix}.${cleanExt}`, inline);
        }
        return resolved;
      };

      const normalizedQualityList = Array.isArray(data.qualityList)
        ? data.qualityList.map((item: Record<string, unknown>) => {
            const resolvedUrl = resolveBackendUrl(item.url);
            const resolvedDownloadUrl = resolveBackendUrl(item.downloadUrl);
            const resolvedVideoUrl = item.videoUrl ? resolveBackendUrl(item.videoUrl) : undefined;
            const resolvedAudioUrl = item.audioUrl ? resolveBackendUrl(item.audioUrl) : undefined;
            const itemId = String(item.id || 'media');
            const itemExt = String(item.format || 'mp4');
            const videoExt = String(item.videoExt || 'mp4');
            const audioExt = String(item.audioExt || 'm4a');

            return {
              ...item,
              url: resolvedUrl,
              downloadUrl:
                detectedPlatform === 'tiktok'
                  ? resolvedDownloadUrl
                  : wrapSignedDownload(resolvedDownloadUrl, itemId, itemExt, false),
              ...(resolvedVideoUrl
                ? {
                    videoUrl: resolvedVideoUrl,
                    videoProxyUrl: wrapSignedDownload(resolvedVideoUrl, `${itemId}_v`, videoExt, true),
                  }
                : {}),
              ...(resolvedAudioUrl
                ? {
                    audioUrl: resolvedAudioUrl,
                    audioProxyUrl: wrapSignedDownload(resolvedAudioUrl, `${itemId}_a`, audioExt, true),
                  }
                : {}),
            };
          })
        : data.qualityList;

      const normalizedQualities = data.qualities
        ? Object.fromEntries(
            Object.entries(data.qualities as Record<string, Record<string, unknown>>).map(
              ([key, val]) => {
                if (!val) return [key, val];
                const resolvedUrl = resolveBackendUrl(val.url);
                const resolvedDownloadUrl = resolveBackendUrl(val.downloadUrl);
                const resolvedVideoUrl = val.videoUrl ? resolveBackendUrl(val.videoUrl) : undefined;
                const resolvedAudioUrl = val.audioUrl ? resolveBackendUrl(val.audioUrl) : undefined;
                const itemExt = String(val.format || (key === 'audio' ? 'm4a' : 'mp4'));
                const videoExt = String(val.videoExt || 'mp4');
                const audioExt = String(val.audioExt || 'm4a');

                return [
                  key,
                  {
                    ...val,
                    url: resolvedUrl,
                    downloadUrl:
                      detectedPlatform === 'tiktok'
                        ? resolvedDownloadUrl
                        : wrapSignedDownload(resolvedDownloadUrl, key, itemExt, false),
                    ...(resolvedVideoUrl
                      ? {
                          videoUrl: resolvedVideoUrl,
                          videoProxyUrl: wrapSignedDownload(resolvedVideoUrl, `${key}_v`, videoExt, true),
                        }
                      : {}),
                    ...(resolvedAudioUrl
                      ? {
                          audioUrl: resolvedAudioUrl,
                          audioProxyUrl: wrapSignedDownload(resolvedAudioUrl, `${key}_a`, audioExt, true),
                        }
                      : {}),
                  },
                ];
              }
            )
          )
        : data.qualities;

      const fallbackThumb =
        detectedPlatform === 'tiktok' ? TIKTOK_FALLBACK_THUMB : DEFAULT_FALLBACK_THUMB;

      const preparedData = {
        ...data,
        previewUrl: data.previewUrl ? resolveBackendUrl(data.previewUrl) : undefined,
        bestVideoUrl: data.bestVideoUrl ? resolveBackendUrl(data.bestVideoUrl) : data.bestVideoUrl,
        bestAudioUrl: data.bestAudioUrl ? resolveBackendUrl(data.bestAudioUrl) : data.bestAudioUrl,
        qualityList: normalizedQualityList,
        qualities: normalizedQualities,
        thumbnail: data.thumbnail || fallbackThumb,
      };

      await recordDownloadEvent({
        platform: platformKey,
        videoUrl: cleanUrl,
        status: 'SUCCESS',
        quality: 'HD',
        locale,
      });

      return NextResponse.json({
        success: true,
        data:
          detectedPlatform === 'tiktok'
            ? normalizeTikTokBackendData(preparedData, cleanUrl)
            : preparedData,
      });
    } catch (fetchErr: unknown) {
      clearTimeout(timeout);
      if (detectedPlatform === 'reddit') {
        try {
          const redditData = await extractRedditVideoFallback(cleanUrl, 15000);
          await recordDownloadEvent({
            platform: 'reddit',
            videoUrl: cleanUrl,
            status: 'SUCCESS',
            quality: 'HD',
            locale,
          });
          return NextResponse.json({ success: true, data: redditData });
        } catch {
          // Fall through to standard timeout/unreachable error response
        }
      }
      if (fetchErr instanceof Error && fetchErr.name === 'AbortError') {
        const timeoutMsg = 'The extraction request timed out. Please try again.';
        await recordDownloadEvent({
          platform: platformKey,
          videoUrl: cleanUrl,
          status: 'FAILED',
          errorMessage: timeoutMsg,
          errorCode: 'TIMEOUT',
          locale,
        });
        return NextResponse.json(
          { success: false, error: timeoutMsg },
          { status: 504 }
        );
      }
      const msg =
        fetchErr instanceof Error ? fetchErr.message : 'Failed to connect to the extractor backend.';
      await recordDownloadEvent({
        platform: platformKey,
        videoUrl: cleanUrl,
        status: 'FAILED',
        errorMessage: msg,
        errorCode: 'BACKEND_UNREACHABLE',
        locale,
      });
      return NextResponse.json({ success: false, error: msg }, { status: 502 });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to process video link.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
