'use client';

import { Linkedin, Twitter, Mail } from 'lucide-react';
import Link from 'next/link';

const ICON_LINK = 'flex size-11 items-center justify-center rounded-full border-2 border-ink bg-white text-ink transition-colors hover:bg-sand';

export function Footer() {
  return (
    <footer className="mt-16 border-t-2 border-ink bg-sand">
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <p className="mx-auto mb-6 max-w-2xl text-center text-[13px] text-ink-muted">
          Your CSV stays in your browser. AI features send your titles, authors, ratings, dates and
          review text (shortened) to Google Gemini to generate insights. Google may use data sent
          through its free API to improve its products. We don&apos;t store your library.
          Not affiliated with Goodreads, Amazon or StoryGraph.
        </p>
        <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
          <div className="text-center md:text-left">
            <p className="text-sm font-semibold text-ink">Made by Colby</p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="https://www.linkedin.com/in/colbyjackson/"
              target="_blank"
              rel="noopener noreferrer"
              className={ICON_LINK}
              aria-label="LinkedIn"
            >
              <Linkedin className="size-5" />
            </Link>
            <Link
              href="https://x.com/TheColbyJackson"
              target="_blank"
              rel="noopener noreferrer"
              className={ICON_LINK}
              aria-label="Twitter"
            >
              <Twitter className="size-5" />
            </Link>
            <Link href="mailto:Colbyjacks1@gmail.com" className={ICON_LINK} aria-label="Email">
              <Mail className="size-5" />
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
