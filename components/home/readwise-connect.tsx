'use client';

import { useState } from 'react';
import { ArrowRight, KeyRound, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { READWISE_CONNECT_AVAILABLE, READWISE_CONNECT_URL, connectWithToken } from '@/lib/readwise/client';

interface ReadwiseConnectProps {
  /** Called once a pasted token checks out. The import runs next. */
  onConnected: () => void;
  /** Open the token form right away, for example after a sign-in error. */
  startWithToken?: boolean;
}

/** The "Use Readwise?" option under the CSV dropzone. */
export function ReadwiseConnect({ onConnected, startWithToken = false }: ReadwiseConnectProps) {
  const [showToken, setShowToken] = useState(startWithToken || !READWISE_CONNECT_AVAILABLE);
  const [token, setToken] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token.trim() || checking) return;
    setChecking(true);
    setError(null);
    try {
      await connectWithToken(token.trim());
      setToken('');
      onConnected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <section
      aria-labelledby="readwise-heading"
      className="rounded-[26px] border-2 border-ink bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="readwise-heading" className="font-display text-xl font-extrabold tracking-[-0.03em] sm:text-2xl">
            Use Readwise Books?
          </h2>
          <p className="mt-1 text-[15px] text-ink-muted">
            Bring in your shelves, ratings and reading sessions. No file needed.
          </p>
        </div>
        {READWISE_CONNECT_AVAILABLE && (
          <Button asChild size="lg" className="self-start sm:self-auto">
            <a href={READWISE_CONNECT_URL}>
              Connect Readwise
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </Button>
        )}
      </div>

      {READWISE_CONNECT_AVAILABLE && !showToken && (
        <button
          type="button"
          onClick={() => setShowToken(true)}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline decoration-2 underline-offset-4"
        >
          <KeyRound className="size-4" aria-hidden="true" />
          Use an access token instead
        </button>
      )}

      {showToken && (
        <form onSubmit={submit} className="mt-4 border-t-2 border-sand pt-4">
          <label htmlFor="readwise-token" className="block text-sm font-semibold">
            Readwise access token
          </label>
          <p className="mt-1 text-sm text-ink-muted">
            Copy it from{' '}
            <a
              href="https://readwise.io/access_token"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-ink underline decoration-2 underline-offset-2"
            >
              readwise.io/access_token
            </a>
            . It is used once for this import and not saved.
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <Input
              id="readwise-token"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={e => setToken(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'readwise-token-error' : undefined}
              className="sm:flex-1"
            />
            <Button type="submit" variant="outline" disabled={!token.trim() || checking}>
              {checking && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {checking ? 'Checking...' : 'Import'}
            </Button>
          </div>
          {error && (
            <p id="readwise-token-error" role="alert" className="mt-2 text-sm font-medium text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
