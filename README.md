# How WhisperLink works

WhisperLink lets you send a short note through a link designed for one retrieval. Use it for something you can replace, like a temporary guest Wi-Fi password.

> **Disclaimer**
>
> WhisperLink is provided as is. It makes no guarantees about confidentiality, delivery, availability, one-time access or permanent deletion. If losing the note or exposing it could cause harm, use a dedicated secure sharing service instead.

## Sending and opening a note

1. **Write your note and choose an expiry.** You can send up to 8,192 bytes of plain text. File uploads aren’t supported. Links default to 10 minutes. You can also choose 30 minutes, 1 hour or 24 hours.
2. **Send the full link privately.** Without a passphrase, anyone who gets the link may read the note first. For extra protection, add a passphrase and share it another way. For example, send the link by chat and give the passphrase by phone.
3. **Select Reveal secret when ready.** Opening the page alone normally leaves the note available. When you select Reveal, the app requests the encrypted note and asks the database to delete it in the same operation. A connection failure can use up the link before you see the note.

## Security considerations

- **Check who you’re sending it to.** WhisperLink doesn’t verify the recipient’s identity. Chat history, link scanners, browser extensions and synced clipboards may expose the full link.
- **Choose a strong passphrase.** Use several unrelated random words. The form accepts 12–256 characters. The app checks the passphrase in your browser before requesting the note. Someone with the link could still use up the link without reading the note, or try to guess a weak passphrase offline.
- **Copies can outlive the link.** Expiry doesn’t clear an open tab, clipboard, screenshot or forwarded copy. There’s no read receipt, link revocation or passphrase reset.
- **Keep high-risk information out.** Avoid production keys, recovery phrases, banking credentials and medical records. Use a password manager or an approved system for sensitive data.

## What happens to your data?

**In your browser.** The app uses AES-256-GCM to encrypt your note before upload. The part of the link after `#` carries the key or a passphrase-protected copy of it. Browsers normally leave that part out of the request to the server. The app removes it from the address bar, so keep the original link if you need to reopen an unused note.

**On the server.** Cloudflare D1 stores the encrypted note, a hash of its random ID and the expiry time. The service may observe metadata such as request timing, IP address and approximate note size. Cloudflare Turnstile checks for automated submissions when you create a link.

**After expiry or retrieval.** The service checks expiry on retrieval. Cleanup runs on a 15-minute schedule, but outages can delay it. Encrypted data may remain in [database recovery history](https://developers.cloudflare.com/d1/reference/time-travel/). Restoring an earlier backup could make a used link work again before it expires.

**On either device.** A compromised browser, device or website can expose the note or its key. Encryption alone can’t prevent this.

## Technical details

The browser generates a fresh 256-bit key for each note. With a passphrase, it uses PBKDF2-SHA-256 with a random salt and 600,000 iterations to derive a key that protects the note key. The Worker generates a random 128-bit ID and stores its SHA-256 hash. The service allows approximately 5 creation attempts and 20 retrieval attempts per minute per IP address at each Cloudflare location. Shared networks, provider quotas and outages can interrupt access.

[WhisperLink source on GitHub](https://github.com/yd-singh/ots) · You can inspect the code here. The published source alone doesn’t verify which version is running on this site.

<!-- Development notes -->
## Development

The React client lives in `src/`. The Worker, database migration and deployment tools live in `worker/`, `migrations/` and `scripts/`. Use Node.js 24 or newer. The build generates the public [How it works page](https://ots.ydsingh.in/how-it-works) from the portion of this README above the development notes.
