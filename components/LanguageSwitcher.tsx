'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { Locale, getMatchingLanguagePath } from '@/lib/i18n';
import type { CmsLanguageRecord } from '@/lib/cms-types';

const LANGUAGE_FLAG_MAP: Record<string, string> = {
  en: '🇺🇸',
  'en-us': '🇺🇸',
  'en-gb': '🇬🇧',
  'en-au': '🇦🇺',
  'en-ca': '🇨🇦',
  bn: '🇧🇩',
  'bn-bd': '🇧🇩',
  'bn-in': '🇮🇳',
  hi: '🇮🇳',
  ur: '🇵🇰',
  ar: '🇸🇦',
  'ar-sa': '🇸🇦',
  'ar-ae': '🇦🇪',
  'ar-eg': '🇪🇬',
  es: '🇪🇸',
  'es-mx': '🇲🇽',
  fr: '🇫🇷',
  de: '🇩🇪',
  pt: '🇵🇹',
  'pt-br': '🇧🇷',
  it: '🇮🇹',
  ru: '🇷🇺',
  ja: '🇯🇵',
  ko: '🇰🇷',
  zh: '🇨🇳',
  'zh-cn': '🇨🇳',
  'zh-tw': '🇹🇼',
  tr: '🇹🇷',
  id: '🇮🇩',
  ms: '🇲🇾',
  vi: '🇻🇳',
  th: '🇹🇭',
  nl: '🇳🇱',
  pl: '🇵🇱',
  uk: '🇺🇦',
  ne: '🇳🇵',
  si: '🇱🇰',
  ta: '🇮🇳',
  te: '🇮🇳',
  mr: '🇮🇳',
  gu: '🇮🇳',
  pa: '🇮🇳',
  fa: '🇮🇷',
  sw: '🇰🇪',
  fil: '🇵🇭',
  tl: '🇵🇭',
  sv: '🇸🇪',
  no: '🇳🇴',
  da: '🇩🇰',
  fi: '🇫🇮',
  el: '🇬🇷',
  he: '🇮🇱',
  ro: '🇷🇴',
  hu: '🇭🇺',
  cs: '🇨🇿',
};

function getLanguageFlag(code: string, hreflang?: string): string {
  const normalizedCode = (code || '').toLowerCase().trim();
  const normalizedHreflang = (hreflang || '').toLowerCase().trim();

  if (LANGUAGE_FLAG_MAP[normalizedCode]) {
    return LANGUAGE_FLAG_MAP[normalizedCode];
  }
  if (normalizedHreflang && LANGUAGE_FLAG_MAP[normalizedHreflang]) {
    return LANGUAGE_FLAG_MAP[normalizedHreflang];
  }
  const base = normalizedCode.split('-')[0];
  if (LANGUAGE_FLAG_MAP[base]) {
    return LANGUAGE_FLAG_MAP[base];
  }
  return '🌐';
}

interface LanguageSwitcherProps {
  languages: CmsLanguageRecord[];
  currentLocale: Locale;
  pathname: string;
  variant?: 'popover' | 'sidebar';
  onSelectLanguage?: () => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  languages,
  currentLocale,
  pathname,
  variant = 'popover',
  onSelectLanguage,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const isBn = currentLocale === 'bn';
  const currentLangObj =
    languages.find((l) => l.code === currentLocale) || languages[0];
  const currentFlag = getLanguageFlag(
    currentLangObj?.code || currentLocale,
    currentLangObj?.hreflang
  );

  // Close on pathname change
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setIsOpen(false);
  }

  // Click outside or ESC to close popover
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (variant === 'sidebar') {
    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          className="w-full py-2 px-3 rounded-lg transition-colors duration-150 flex items-center justify-between text-slate-800 hover:bg-slate-200/50 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-xs font-bold">
            <Globe className="w-4 h-4 text-slate-600 shrink-0 stroke-[1.75]" />
            <span className="flex items-center gap-1.5">
              <span>{currentLangObj?.nativeName || currentLocale.toUpperCase()}</span>
              <span className="text-sm leading-none" aria-hidden="true">
                {currentFlag}
              </span>
            </span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="overflow-hidden pl-2"
            >
              <div className="bg-white border border-slate-200/70 rounded-lg p-1 space-y-0.5">
                {languages.map((lang) => {
                  const href = getMatchingLanguagePath(pathname, lang.code);
                  const isCurrent = lang.code === currentLocale;
                  const flag = getLanguageFlag(lang.code, lang.hreflang);
                  return (
                    <Link
                      key={lang.code}
                      href={href}
                      hrefLang={lang.hreflang}
                      lang={lang.code}
                      aria-current={isCurrent ? 'page' : undefined}
                      onClick={() => {
                        setIsOpen(false);
                        onSelectLanguage?.();
                      }}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                        isCurrent
                          ? 'bg-slate-100 font-semibold text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate">{lang.nativeName}</span>
                        <span className="text-xs leading-none shrink-0" aria-hidden="true">
                          {flag}
                        </span>
                      </span>
                      {isCurrent && (
                        <Check className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative mr-1 sm:mr-1.5">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={isBn ? 'ভাষা পরিবর্তন করুন' : 'Switch language'}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none ${
          isOpen
            ? 'border-slate-200 bg-slate-100/90 text-slate-900'
            : 'border-slate-200/60 bg-slate-50/70 hover:bg-slate-100/80 text-slate-600 hover:text-slate-900'
        }`}
      >
        <span className="text-xs leading-none shrink-0" aria-hidden="true">
          {currentFlag}
        </span>
        <span className="leading-none">
          {currentLangObj?.nativeName || currentLocale.toUpperCase()}
        </span>
        <ChevronDown
          className={`w-3 h-3 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-slate-600' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="menu"
            aria-label={isBn ? 'ভাষার তালিকা' : 'Language list'}
            initial={{ opacity: 0, y: -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="absolute right-0 top-full mt-1.5 w-36 origin-top-right bg-white border border-slate-200/80 rounded-lg shadow-md shadow-slate-900/5 p-1 z-50"
          >
            <div className="max-h-60 overflow-y-auto space-y-0.5">
              {languages.map((lang) => {
                const href = getMatchingLanguagePath(pathname, lang.code);
                const isCurrent = lang.code === currentLocale;
                const flag = getLanguageFlag(lang.code, lang.hreflang);

                return (
                  <Link
                    key={lang.code}
                    href={href}
                    hrefLang={lang.hreflang}
                    lang={lang.code}
                    role="menuitem"
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() => {
                      setIsOpen(false);
                      onSelectLanguage?.();
                    }}
                    className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md text-xs transition-colors ${
                      isCurrent
                        ? 'bg-slate-100/90 font-semibold text-slate-900'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate leading-tight">
                        {lang.nativeName}
                      </span>
                      <span className="text-xs leading-none shrink-0" aria-hidden="true">
                        {flag}
                      </span>
                    </span>

                    {isCurrent && (
                      <Check className="w-3 h-3 text-slate-600 shrink-0" />
                    )}
                  </Link>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
