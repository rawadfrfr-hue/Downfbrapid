'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { Locale, getMatchingLanguagePath } from '@/lib/i18n';
import type { CmsLanguageRecord } from '@/lib/cms-types';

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

  // Close on pathname change
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setIsOpen(false);
  }

  // Click outside to close popover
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
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          className="w-full py-2 px-3 rounded-lg transition-colors duration-150 flex items-center justify-between text-slate-800 hover:bg-slate-200/50 cursor-pointer"
        >
          <span className="flex items-center gap-2.5 text-xs font-bold">
            <Globe className="w-4 h-4 text-slate-700 shrink-0 stroke-[1.75]" />
            <span>
              {isBn ? 'ভাষা' : 'Language'}:{' '}
              <span className="text-slate-900">
                {currentLangObj?.nativeName || currentLocale.toUpperCase()}
              </span>
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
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
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="overflow-hidden pl-2"
            >
              <div className="bg-white border border-slate-200/80 rounded-xl p-1 shadow-xs space-y-0.5">
                {languages.map((lang) => {
                  const href = getMatchingLanguagePath(pathname, lang.code);
                  const isCurrent = lang.code === currentLocale;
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
                      className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors ${
                        isCurrent
                          ? 'bg-slate-100 font-bold text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="truncate">{lang.nativeName}</span>
                        {lang.name !== lang.nativeName && (
                          <span className="text-[11px] text-slate-400 font-normal truncate">
                            ({lang.name})
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[10px] text-slate-400 uppercase">
                          {lang.code}
                        </span>
                        {isCurrent && (
                          <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        )}
                      </span>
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
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={isBn ? 'ভাষা পরিবর্তন করুন' : 'Switch language'}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-300/80 ${
          isOpen
            ? 'border-slate-300 bg-slate-100/90 text-slate-900 shadow-2xs'
            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900'
        }`}
      >
        <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span>{currentLangObj?.nativeName || currentLocale.toUpperCase()}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-slate-600' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="menu"
            aria-label={isBn ? 'ভাষার তালিকা' : 'Language list'}
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute right-0 top-full mt-2 w-52 origin-top-right bg-white border border-slate-200/90 rounded-xl shadow-xl shadow-slate-900/8 py-1.5 z-50 ring-1 ring-black/5"
          >
            <div className="px-3 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {isBn ? 'ভাষা নির্বাচন করুন' : 'Select Language'}
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {languages.length}
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto px-1 space-y-0.5">
              {languages.map((lang) => {
                const href = getMatchingLanguagePath(pathname, lang.code);
                const isCurrent = lang.code === currentLocale;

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
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                      isCurrent
                        ? 'bg-slate-100/90 font-semibold text-slate-900'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="truncate leading-tight">
                        {lang.nativeName}
                      </span>
                      {lang.name !== lang.nativeName && (
                        <span className="text-[10px] text-slate-400 font-normal truncate mt-0.5">
                          {lang.name}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[10px] text-slate-400 uppercase px-1.5 py-0.5 rounded bg-slate-100/80">
                        {lang.code}
                      </span>
                      {isCurrent ? (
                        <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                    </div>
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
