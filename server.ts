import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;

app.use(express.json());

interface SecretEntry {
  id: string;
  content: string;
  expiresAt: number | null;
}

// In-memory store
const secrets = new Map<string, SecretEntry>();

function isExpired(entry: SecretEntry): boolean {
  if (entry.expiresAt === null) return false;
  return Date.now() > entry.expiresAt;
}

// API Routes
app.post('/api/secrets', (req, res) => {
  const { content, validityMs } = req.body;
  if (!content || typeof content !== 'string') {
     res.status(400).json({ error: 'Content is required' });
     return;
  }

  // Generate an ID (e.g., 12 random hex chars)
  const id = crypto.randomBytes(6).toString('hex');
  const expiresAt = typeof validityMs === 'number' && validityMs > 0 ? Date.now() + validityMs : null;
  
  secrets.set(id, { id, content, expiresAt });
  
  res.json({ id });
});

app.get('/api/secrets/:id/status', (req, res) => {
  const { id } = req.params;
  const secret = secrets.get(id);

  if (!secret) {
    res.status(404).json({ error: 'Secret not found or already viewed.' });
    return;
  }

  if (isExpired(secret)) {
    secrets.delete(id); // Clean up expired
    res.status(404).json({ error: 'Secret has expired and is no longer available.' });
    return;
  }

  res.json({ id: secret.id, expiresAt: secret.expiresAt });
});

app.post('/api/secrets/:id/reveal', (req, res) => {
  const { id } = req.params;
  const secret = secrets.get(id);

  if (!secret) {
    res.status(404).json({ error: 'Secret not found or already viewed.' });
    return;
  }

  secrets.delete(id); // Destroy it immediately upon reveal

  if (isExpired(secret)) {
    res.status(404).json({ error: 'Secret has expired and is no longer available.' });
    return;
  }

  res.json({ content: secret.content });
});

// Periodic cleanup of expired secrets
setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of secrets.entries()) {
    if (entry.expiresAt !== null && now > entry.expiresAt) {
        secrets.delete(id);
    }
  }
}, 60000); // 1 minute


async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch(console.error);
