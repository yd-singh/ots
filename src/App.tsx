import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, ArrowUpRight, Check, Copy, Eye, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { openSecret, parseLink, seal, unlock } from './crypto.ts';
import { DURATIONS, ID, MAX_BYTES } from './format.ts';

function takeFragment() {
  const fragment = location.hash;
  if (!fragment) return null;
  history.replaceState(null, '', '/');
  try {
    return parseLink(fragment);
  } catch {
    return false as const;
  }
}
const incoming = takeFragment();
const bytes = (s: string) => new TextEncoder().encode(s).length;

async function post(path: string, body: object) {
  return fetch('/api/' + path, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, set] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      set('Copied');
    } catch {
      set('Select and copy manually');
    }
    setTimeout(() => set(''), 3000);
  }
  return (
    <button className="primary" type="button" onClick={copy}>
      {state === 'Copied' ? <Check /> : <Copy />}
      {state || label}
    </button>
  );
}

function Compose() {
  const [message, write] = useState('');
  const [pass, setPass] = useState('');
  const [protect, setProtect] = useState(false);
  const [ttl, choose] = useState(DURATIONS[0]);
  const [error, warn] = useState('');
  const [busy, wait] = useState(false);
  const [link, share] = useState<{ url: string; expires: number }>();
  const [site, setSite] = useState<string | null>();
  const [token, setToken] = useState('');
  const [revision, reset] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const size = bytes(message);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/config', { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { siteKey } = (await r.json()) as { siteKey: string | null };
        if (siteKey !== null && !siteKey) throw Error();
        setSite(siteKey);
      })
      .catch(() => {
        if (!controller.signal.aborted) warn('Service unavailable. Refresh to retry.');
      });
    function receive(e: MessageEvent) {
      if (
        !frame.current ||
        e.origin !== location.origin ||
        e.source !== frame.current.contentWindow ||
        e.data?.type !== 'challenge'
      )
        return;
      setToken(e.data.token || '');
      warn(e.data.token === null ? 'Verification failed. Refresh and allow Cloudflare Turnstile.' : '');
    }
    window.addEventListener('message', receive);
    return () => {
      controller.abort();
      window.removeEventListener('message', receive);
    };
  }, []);

  const ready =
    Boolean(message.trim()) &&
    size <= MAX_BYTES &&
    (!protect || pass.trim().length >= 12) &&
    (site === null || !!token);
  async function create(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    warn('');
    wait(true);
    try {
      const { payload, envelope } = await seal(message, protect ? pass : '');
      const res = await post('create', { payload, ttl, token });
      if (res.status === 429) return warn('Too many requests. Try again in one minute.');
      if (!res.ok) throw Error();
      const { id, expires } = (await res.json()) as { id: string; expires: number };
      if (!ID.test(id)) throw Error();
      share({ url: location.origin + '/#v1.' + id + '.' + envelope, expires });
      write('');
      setPass('');
    } catch {
      warn('Could not create a link. Check your connection or try again later.');
    } finally {
      wait(false);
      setToken('');
      reset((n) => n + 1);
    }
  }

  if (link)
    return (
      <>
        <h1>Link ready</h1>
        <p>
          Share only with your recipient. The link expires after one reveal or at{' '}
          {new Date(link.expires * 1000).toLocaleString()}, whichever comes first.
        </p>
        <section>
          <label htmlFor="link">Private link</label>
          <textarea id="link" readOnly rows={4} value={link.url} onFocus={(e) => e.target.select()} />
          {protect && <p className="notice">Send the passphrase separately, for example by phone.</p>}
          <CopyButton value={link.url} label="Copy private link" />
        </section>
        <a href="/">Create another secret</a>
      </>
    );

  return (
    <>
      <h1>Share a secret</h1>
      <p>Share an encrypted note with a single-use link.</p>
      <form onSubmit={create} autoComplete="off">
        <fieldset disabled={busy}>
          <div className="row">
            <label htmlFor="message">Secret message</label>
            <small className={size > MAX_BYTES ? 'error' : ''}>
              {size.toLocaleString()} / 8,192 bytes
            </small>
          </div>
          <textarea
            id="message"
            required
            rows={5}
            value={message}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="Type or paste your note…"
            onChange={(e) => write(e.target.value)}
          />
          <div className="caption">Expire if unopened after</div>
          <div className="times">
            {DURATIONS.map((seconds, i) => (
              <button
                type="button"
                aria-pressed={ttl === seconds}
                key={seconds}
                onClick={() => choose(seconds)}
              >
                {['10 min', '30 min', '1 hour', '24 hours'][i]}
              </button>
            ))}
          </div>
          <label className="option">
            <input
              type="checkbox"
              checked={protect}
              onChange={(e) => {
                setProtect(e.target.checked);
                setPass('');
              }}
            />
            <KeyRound /> Add a passphrase
          </label>
          {protect && (
            <>
              <input
                aria-label="Passphrase"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={256}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder="At least 12 characters"
              />
              <small>Use several random words. Send them through a different channel.</small>
            </>
          )}
          {site && (
            <iframe
              key={revision}
              title="Cloudflare verification"
              ref={frame}
              src={'/challenge?sitekey=' + encodeURIComponent(site)}
            />
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={!ready}>
            {busy ? 'Encrypting…' : 'Create private link'}
            <ArrowRight />
          </button>
          <small className="center">
            {protect
              ? 'The recipient needs the full link and passphrase.'
              : 'Anyone with the full link can reveal the note.'}
          </small>
        </fieldset>
      </form>
    </>
  );
}

function Reveal({ link }: { link: ReturnType<typeof parseLink> }) {
  const [pass, setPass] = useState('');
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const [message, show] = useState('');
  const [ended, end] = useState('');
  async function reveal(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    wait(true);
    warn('');
    let key: CryptoKey;
    try {
      key = await unlock(link.envelope, pass);
    } catch {
      wait(false);
      warn('Check the passphrase and link. Nothing was retrieved.');
      return;
    }
    setPass('');
    try {
      const res = await post('reveal', { id: link.id });
      if (res.status === 429) return warn('Too many requests. Try again in one minute.');
      if (res.status === 404) return end('This link has expired, was already used, or is invalid.');
      if (!res.ok) throw Error();
      const { payload } = (await res.json()) as { payload: string };
      try {
        show(await openSecret(payload, key));
      } catch {
        end('Decryption failed. The link has been used. Ask for a new one.');
      }
    } catch {
      warn('Delivery failed. The link may have been used. Retry or ask for a new one.');
    } finally {
      wait(false);
    }
  }
  if (ended)
    return (
      <>
        <h1>Secret unavailable</h1>
        <p role="alert">{ended}</p>
        <a href="/">Create a secret</a>
      </>
    );
  if (message)
    return (
      <>
        <h1>Your secret</h1>
        <p>The link has been used. Copy the note before leaving.</p>
        <section>
          <pre>{message}</pre>
          <CopyButton value={message} label="Copy message" />
        </section>
        <button className="text" onClick={() => location.replace('/')}>
          Clear and close
        </button>
      </>
    );
  return (
    <>
      <h1>One private note</h1>
      <p>Reveal it when you're ready. You may not be able to open it again.</p>
      <form onSubmit={reveal} autoComplete="off">
        {link.protected && (
          <>
            <label htmlFor="pass">Passphrase from sender</label>
            <input
              id="pass"
              type="password"
              required
              maxLength={256}
              autoComplete="off"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
            <small>Your browser checks the passphrase before requesting the note.</small>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || (link.protected && !pass)}>
          <Eye />
          {busy ? 'Opening…' : 'Reveal secret'}
        </button>
      </form>
    </>
  );
}

export default function App() {
  useEffect(() => {
    // A restored back/forward cache entry must not redisplay an old secret or link.
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.replace('/');
    };
    const change = () => location.reload();
    window.addEventListener('pageshow', restore);
    window.addEventListener('hashchange', change);
    return () => {
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('hashchange', change);
    };
  }, []);
  return (
    <>
      <header>
        <a href="/">
          <ShieldCheck /> WhisperLink
        </a>
        <a
          className="header-link"
          href="/how-it-works"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="How it works (opens in a new tab)"
        >
          How it works <ArrowUpRight aria-hidden="true" />
        </a>
      </header>
      <main>
        {!window.crypto?.subtle ? (
          <p>Open this page over HTTPS in a modern browser.</p>
        ) : incoming === false ? (
          <>
            <h1>Incomplete link</h1>
            <p>Ask the sender for the complete link, including everything after #.</p>
          </>
        ) : incoming ? (
          <Reveal link={incoming} />
        ) : (
          <Compose />
        )}
        <footer>
          <LockKeyhole /> Encrypted in your browser · One-time retrieval
        </footer>
      </main>
    </>
  );
}
