import type { Ref } from 'react';
import { BookOpen } from 'lucide-react';
import { bookInitials, placeholderTone, TONE_HEX } from '@/lib/book-placeholder';

// The share image. Drawn with html2canvas, so every color is an inline hex
// value and covers are background images (html2canvas has no object-fit).

export const CARD_WIDTH = 360;
export const CARD_HEIGHT = 640;
/** 360x640 at 3x is 1080x1920, the size of a phone story. */
export const CARD_SCALE = 3;

const INK = '#1B1A1F';
const WHITE = '#FFFFFF';
const CORAL = '#FF7A59';
const DISPLAY = 'var(--font-bricolage), system-ui, sans-serif';
const BODY = 'var(--font-inter), system-ui, sans-serif';

export const CARD_COLORS = {
  paper: '#FFF8EE',
  sun: '#FFD23F',
  mint: '#9FE3C9',
  lilac: '#C9B8FF',
  coral: CORAL,
  white: WHITE,
} as const;

export type CardColor = keyof typeof CARD_COLORS;

export interface CardStat {
  label: string;
  value: string;
  color: CardColor;
}

export interface CardCover {
  title: string;
  /** A data URL, or null to draw the initials placeholder. */
  src: string | null;
}

export interface StoryCardProps {
  background: CardColor;
  chip: string;
  title: string;
  /** 40px for short names, smaller for long AI headlines. */
  titleSize?: number;
  sticker?: string | null;
  stats: CardStat[];
  covers: CardCover[];
  footerQuestion: string;
  ref?: Ref<HTMLDivElement>;
}

const border = `2px solid ${INK}`;

function CoverTile({ cover }: { cover: CardCover }) {
  const base = {
    width: 52,
    height: 78,
    borderRadius: 10,
    border,
    flexShrink: 0,
    boxSizing: 'border-box' as const,
  };
  if (cover.src) {
    return (
      <div
        style={{
          ...base,
          backgroundColor: WHITE,
          backgroundImage: `url(${cover.src})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
    );
  }
  return (
    <div
      style={{
        ...base,
        backgroundColor: TONE_HEX[placeholderTone(cover.title)],
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: DISPLAY,
        fontWeight: 800,
        fontSize: 16,
        color: INK,
      }}
    >
      {bookInitials(cover.title)}
    </div>
  );
}

export function StoryCard({
  background, chip, title, titleSize = 40, sticker, stats, covers, footerQuestion, ref,
}: StoryCardProps) {
  return (
    <div
      ref={ref}
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        boxSizing: 'border-box',
        padding: 28,
        backgroundColor: CARD_COLORS[background],
        color: INK,
        fontFamily: BODY,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Logo row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            border,
            boxSizing: 'border-box',
            backgroundColor: CORAL,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <BookOpen size={16} color={INK} strokeWidth={2.25} aria-hidden="true" />
        </div>
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 15, letterSpacing: '-0.02em' }}>
          Goodreads Analyzer
        </span>
      </div>

      {/* Chip and title */}
      <div style={{ marginTop: 30 }}>
        <span
          style={{
            display: 'inline-block',
            height: 30,
            boxSizing: 'border-box',
            padding: '0 12px',
            borderRadius: 999,
            border,
            backgroundColor: WHITE,
            fontSize: 13,
            fontWeight: 600,
            lineHeight: '26px',
          }}
        >
          {/* html2canvas draws text a little low, which shows inside a pill. Lift it. */}
          <span style={{ position: 'relative', top: -3 }}>{chip}</span>
        </span>
        <p
          style={{
            margin: '14px 0 0',
            fontFamily: DISPLAY,
            fontWeight: 800,
            fontSize: titleSize,
            lineHeight: 1.04,
            letterSpacing: '-0.03em',
          }}
        >
          {title}
        </p>
      </div>

      {sticker && (
        <div
          style={{
            marginTop: 22,
            padding: '14px 16px',
            borderRadius: 18,
            border,
            backgroundColor: CORAL,
            transform: 'rotate(-2deg)',
            fontSize: 15,
            fontWeight: 600,
            lineHeight: 1.35,
          }}
        >
          {sticker}
        </div>
      )}

      <div style={{ flex: 1 }} />

      {/* Mini stats */}
      {stats.length > 0 && (
        <div style={{ display: 'flex', gap: 8 }}>
          {stats.map(stat => (
            <div
              key={stat.label}
              style={{
                flex: 1,
                minWidth: 0,
                padding: '10px 10px 12px',
                borderRadius: 16,
                border,
                boxSizing: 'border-box',
                backgroundColor: CARD_COLORS[stat.color],
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', lineHeight: 1.2 }}>
                {stat.label}
              </div>
              <div
                style={{
                  marginTop: 4,
                  fontFamily: DISPLAY,
                  fontWeight: 800,
                  fontSize: stat.value.length > 9 ? 16 : 22,
                  lineHeight: 1.1,
                  letterSpacing: '-0.03em',
                  overflowWrap: 'break-word',
                }}
              >
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Covers */}
      {covers.length > 0 && (
        <div style={{ marginTop: 14, display: 'flex', gap: 11 }}>
          {covers.map((cover, i) => <CoverTile key={`${cover.title}-${i}`} cover={cover} />)}
        </div>
      )}

      {/* Footer */}
      <div style={{ marginTop: 18, fontSize: 13, lineHeight: 1.4 }}>
        <div style={{ fontWeight: 700 }}>{footerQuestion}</div>
        <div>goodreads-analyst.vercel.app</div>
      </div>
    </div>
  );
}
