# WhisperLink

Share a short text note through a link that works for one retrieval. A good fit is a temporary Wi-Fi password or a short-lived access code that the sender can replace. Use a password manager for long-lived credentials and a dedicated secrets manager for production keys.

## What it handles

| Feature | Behaviour |
| --- | --- |
| Content | Plain text, including Unicode and line breaks. Up to 8,192 UTF-8 bytes. No files or rich text. |
| Lifetime | 10 minutes by default, or 30 minutes, 1 hour or 24 hours. Every link expires. |
| Sharing | A complete link. No accounts or separate lookup codes. Links from the older in-memory version won't work. |
| Optional passphrase | 12–256 characters in the form. Use several random words and share them through a different channel. |
| Opening | Opening the page or generating an ordinary link preview doesn't retrieve the message. The recipient must select **Reveal secret**. |
| Retrieval | The first valid request removes the encrypted note from the live database. Concurrent requests cannot retrieve the same row twice. |
| Browser | A modern browser with JavaScript and Web Crypto over HTTPS. The app removes the fragment from the address bar on load. After refreshing, reopen the original link if it hasn't been used. |

## Who can read a note?

The sender's browser generates a fresh 256-bit key and encrypts the text with AES-GCM. The key travels in the part of the link after `#`, which browsers omit from HTTP requests. The app sends the encrypted note, expiry choice and a Turnstile token to a Cloudflare Worker. Cloudflare D1 stores a SHA-256 hash of the random 128-bit link ID, the encrypted payload and the expiry time.

**Anyone with the complete link can read an unprotected note first.** The app doesn't verify the recipient's identity. Chat history, link scanners, browser extensions and synced clipboards may have access to the full link. Use a separate passphrase when that matters.

With a passphrase, the browser protects the key using PBKDF2-SHA-256 (600,000 iterations, random salt) and AES-GCM. It checks the passphrase locally before requesting the note. A typo in the app leaves the note available. A person holding the link can still consume the encrypted payload, and a weak passphrase can be guessed offline. There is no passphrase reset.

## Where the guarantees end

- **One retrieval can still mean zero successful reads.** D1 deletes and returns the row in one statement. If delivery fails, the link is damaged or the tab closes after retrieval, the sender may need to create another link.
- **The recipient controls copies.** The app can't prevent screenshots, copying or forwarding. Expiry doesn't erase a revealed note from an open tab or clipboard.
- **Deletion applies to the live database.** Expired notes are immediately ineligible for retrieval. A scheduled task removes expired rows every 15 minutes when the service is available. [D1 recovery history](https://developers.cloudflare.com/d1/reference/time-travel/) can retain encrypted data. Restoring an earlier database snapshot can make previously consumed, unexpired links usable again.
- **Trust the devices and the delivered code.** Encryption protects stored content if the key stays private. It can't protect against a compromised device, browser, hosting account or altered application code. The service can observe network metadata, timing and approximate message length. The app includes no analytics and doesn't log message bodies or link IDs.
- **Availability is limited.** Production uses Cloudflare Turnstile on creation. Approximate per-IP limits are 5 creation attempts and 20 reveal attempts per minute per Cloudflare location. Shared networks can hit these limits together. Provider quotas and outages may interrupt delivery.
- **No recovery or audit trail.** There is no inbox, revocation dashboard, read receipt, identity check or recovery service. Avoid irreplaceable secrets, regulated records and workflows that require proof of delivery or guaranteed erasure.

## Repository

The React client lives in `src/`. The Worker, database migration and deployment tools live in `worker/`, `migrations/` and `scripts/`. The project uses Node.js 24 or newer. Static hosting alone cannot enforce one-time retrieval.
