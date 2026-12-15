'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X, Download, Film, AlertCircle, RotateCcw, Check } from 'lucide-react';

const emptySubscribe = () => () => {};

export interface DownloadProcessingState {
  id: string;
  title: string;
  thumbnail: string;
  formatBadge: string;
  fileSize: string | null;
  percent: number;
  statusText: string;
  isComplete: boolean;
  error: string | null;
  downloadStarted: boolean;
}

interface DownloadProcessingCardProps {
  isOpen: boolean;
  state: DownloadProcessingState | null;
  onClose: () => void;
  onDownload: () => void;
  onRetry: () => void;
}

export const DownloadProcessingCard: React.FC<DownloadProcessingCardProps> = ({
  isOpen,
  state,
  onClose,
  onDownload,
  onRetry,
}) => {
  const [failedThumbnailSrc, setFailedThumbnailSrc] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const imgError = Boolean(state?.thumbnail && failedThumbnailSrc === state.thumbnail);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const clampedPercent = state ? Math.max(0, Math.min(100, Math.round(state.percent))) : 0;
  const hasError = Boolean(state?.error);
  const isComplete = Boolean(state?.isComplete && !hasError);
  const progressScale = hasError ? 1 : Math.max(0.02, clampedPercent / 100);

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && state && (
        <motion.div
          key="download-processing-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18181B]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="processing-card-title"
        >
          <motion.div
            key={`download-processing-card-${state.id}`}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-[#FFFFFF] border border-[#E4E4E7] rounded-xl p-5 sm:p-6 text-[#18181B] shadow-[0_4px_12px_rgba(0,0,0,0.06)] font-[Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif] text-left"
          >
            {/* Top Section: Thumbnail, Video Title, Format Badge, File Size, Close Button */}
            <div className="flex items-start gap-3.5">
              <div className="w-20 h-14 sm:w-[92px] sm:h-[54px] rounded-md overflow-hidden border border-[#E4E4E7] bg-[#F4F4F5] shrink-0 flex items-center justify-center">
                {state.thumbnail && !imgError ? (
                  <img
                    src={state.thumbnail}
                    alt={state.title}
                    onError={() => setFailedThumbnailSrc(state.thumbnail)}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Film className="w-5 h-5 text-[#71717A]" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3
                    id="processing-card-title"
                    className="text-sm font-semibold text-[#18181B] leading-[1.35] line-clamp-2 tracking-[-0.01em]"
                  >
                    {state.title}
                  </h3>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close processing card"
                    className="shrink-0 -mt-1 -mr-1.5 w-8 h-8 rounded-md flex items-center justify-center text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-2 flex items-center flex-wrap gap-2">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F4F4F5] text-[#18181B] text-xs font-medium leading-4 whitespace-nowrap shrink-0">
                    {state.formatBadge}
                  </span>
                  {state.fileSize && (
                    <span className="text-xs font-medium text-[#71717A] tabular-nums whitespace-nowrap">
                      {state.fileSize}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Middle Section: Solid Thin Progress Bar & Live Status */}
            <div className="mt-5">
              <div
                className="w-full h-1.5 bg-[#F4F4F5] rounded-full overflow-hidden"
                role="progressbar"
                aria-valuenow={clampedPercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={`w-full h-full origin-left rounded-full transition-[transform,background-color] duration-200 ease-out ${
                    hasError
                      ? 'bg-[#DC2626]'
                      : isComplete
                      ? 'bg-[#15803D]'
                      : 'bg-[#18181B]'
                  }`}
                  style={{ transform: `scaleX(${progressScale})` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-1.5">
                  {hasError && (
                    <AlertCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={`text-xs font-medium truncate ${
                      hasError
                        ? 'text-[#DC2626]'
                        : isComplete
                        ? 'text-[#15803D]'
                        : 'text-[#18181B]'
                    }`}
                  >
                    {hasError ? state.error : state.statusText}
                  </span>
                </div>

                <span className="text-xs font-medium text-[#18181B] font-mono tabular-nums shrink-0">
                  {hasError ? 'Failed' : `${clampedPercent}%`}
                </span>
              </div>
            </div>

            {/* Bottom Section: Action Button */}
            <div className="mt-5">
              {hasError ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="w-full h-11 px-4 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] focus-visible:ring-offset-2"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Try Again</span>
                </button>
              ) : isComplete ? (
                <button
                  type="button"
                  onClick={onDownload}
                  className="w-full h-11 px-4 rounded-lg bg-[#15803D] hover:bg-[#166534] active:bg-[#14532D] text-[#FFFFFF] text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
                >
                  {state.downloadStarted ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Download</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Download</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="w-full h-11 px-4 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-[#71717A] text-sm font-medium flex items-center justify-center gap-2 cursor-not-allowed select-none whitespace-nowrap"
                >
                  <span>Processing...</span>
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
