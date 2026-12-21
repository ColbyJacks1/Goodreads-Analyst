'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Link2, Loader2, Share2, X } from 'lucide-react';
import html2canvas from 'html2canvas';
import type { Book } from '@/lib/types';
import { getCoverUrl } from '@/lib/covers';
import { SITE_URL } from '@/lib/site';
import { Button } from '@/components/ui/button';
import { StoryCard, CARD_SCALE, type CardCover, type StoryCardProps } from './story-card';

const COVER_TIMEOUT_MS = 5000;

/**
 * Loads a cover with CORS and turns it into a data URL, so html2canvas can
 * always draw it. Null when it fails, is blocked, or is a tiny blank image.
 */
function coverToDataUrl(url: string): Promise<string | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), COVER_TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(timer);
      if (img.naturalWidth < 10 || img.naturalHeight < 10) return resolve(null);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')?.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function loadCovers(books: Book[]): Promise<CardCover[]> {
  return Promise.all(
    books.map(async book => {
      const url = getCoverUrl(book);
      return { title: book.title, src: url ? await coverToDataUrl(url) : null };
    }),
  );
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'));
}

interface ShareDialogProps {
  heading: string;
  fileName: string;
  /** Sent with the site link when the image itself cannot be shared. */
  shareText: string;
  card: Omit<StoryCardProps, 'covers' | 'ref'>;
  coverBooks: Book[];
  onClose: () => void;
}

type ShareImage = { url: string; file: File; canShare: boolean };

export function ShareDialog({ heading, fileName, shareText, card, coverBooks, onClose }: ShareDialogProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [covers, setCovers] = useState<CardCover[] | null>(null);
  const [image, setImage] = useState<ShareImage | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // True once the browser refused to share the image file.
  const [fileShareFailed, setFileShareFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Focus the close button, and close on Escape.
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 1. Load the covers once.
  useEffect(() => {
    let cancelled = false;
    loadCovers(coverBooks).then(result => {
      if (!cancelled) setCovers(result);
    });
    return () => {
      cancelled = true;
    };
  }, [coverBooks]);

  // 2. Once the card is drawn with its covers, turn it into a PNG.
  useEffect(() => {
    if (!covers) return;
    let cancelled = false;
    let url: string | null = null;
    (async () => {
      try {
        await document.fonts.ready;
        const node = cardRef.current;
        if (!node) throw new Error('No card to draw');
        const canvas = await html2canvas(node, {
          scale: CARD_SCALE,
          useCORS: true,
          backgroundColor: null,
          logging: false,
        });
        const blob = await canvasToBlob(canvas);
        if (!blob) throw new Error('No image');
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        const file = new File([blob], fileName, { type: 'image/png' });
        const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
        setImage({ url, file, canShare });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [covers, fileName, attempt]);

  const retry = () => {
    setFailed(false);
    setImage(null);
    setAttempt(a => a + 1);
  };

  const shareImage = async () => {
    if (!image) return;
    try {
      await navigator.share({ files: [image.file] });
    } catch (err) {
      // Cancelling the share sheet is fine. Any other error means the browser
      // would not take the file, so offer the link instead.
      if ((err as Error).name !== 'AbortError') setFileShareFailed(true);
    }
  };

  const shareLink = async () => {
    try {
      await navigator.share({ title: 'Goodreads Analyzer', text: shareText, url: SITE_URL });
    } catch {
      // Cancelled or not allowed. Nothing else to do.
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText} ${SITE_URL}`);
      setCopied(true);
    } catch {
      // Clipboard blocked. The link is still in the image footer.
    }
  };

  // Which share button to show, if any.
  const canShareImage = Boolean(image?.canShare) && !fileShareFailed;
  const imageUnshareable = (image !== null && !canShareImage) || failed;
  const linkMode = !imageUnshareable ? null : hasNativeShare ? 'share' : failed ? 'copy' : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/60 p-4"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-heading"
        className="w-full max-w-sm rounded-[26px] border-2 border-ink bg-paper p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="share-heading" className="text-[22px] font-extrabold leading-tight">{heading}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white hover:bg-sand"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mx-auto mt-4 aspect-[9/16] max-h-[60vh] overflow-hidden rounded-[20px] border-2 border-ink bg-sand">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local blob URL, not a remote image
            <img src={image.url} alt="Preview of your share image" className="h-full w-full object-contain" />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center" aria-live="polite">
              {failed ? (
                <>
                  <p className="text-sm">We could not make the image. Try again.</p>
                  <Button variant="outline" onClick={retry}>Try again</Button>
                </>
              ) : (
                <>
                  <Loader2 className="size-6 animate-spin" aria-hidden="true" />
                  <p className="text-sm">Making your image...</p>
                </>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {image ? (
            <Button asChild className="flex-1">
              <a href={image.url} download={fileName}>
                <Download className="size-4" aria-hidden="true" />
                Download
              </a>
            </Button>
          ) : (
            <Button className="flex-1" disabled>
              <Download className="size-4" aria-hidden="true" />
              Download
            </Button>
          )}
          {canShareImage && (
            <Button variant="outline" className="flex-1" onClick={shareImage}>
              <Share2 className="size-4" aria-hidden="true" />
              Share
            </Button>
          )}
          {linkMode === 'share' && (
            <Button variant="outline" className="flex-1" onClick={shareLink}>
              <Link2 className="size-4" aria-hidden="true" />
              Share link
            </Button>
          )}
          {linkMode === 'copy' && (
            <Button variant="outline" className="flex-1" onClick={copyLink}>
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              {copied ? 'Link copied' : 'Copy link'}
            </Button>
          )}
        </div>
        {fileShareFailed && (
          <p className="mt-3 text-center text-[13px] text-ink-muted" aria-live="polite">
            Your browser would not share the image. Download it, or share a link instead.
          </p>
        )}
        <p className="mt-3 text-center text-[13px] text-ink-muted">1080 by 1920 pixels, the size of a phone story.</p>
      </div>

      {/* The card that gets drawn. Kept off screen. */}
      {covers && (
        <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
          <StoryCard ref={cardRef} {...card} covers={covers} />
        </div>
      )}
    </div>
  );
}
