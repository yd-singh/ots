import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { marked } from 'marked';

export default defineConfig({
  build: { rollupOptions: { input: ['index.html', 'how-it-works.html'] } },
  plugins: [
    react(),
    {
      name: 'whisperlink-guide',
      transformIndexHtml(html, context) {
        if (!context.filename.endsWith('/how-it-works.html')) return html;
        // Only the public part of the checked-in README belongs on the site.
        const readme = readFileSync('README.md', 'utf8');
        const end = readme.indexOf('<!-- Development notes -->');
        if (end < 0) throw new Error('Missing README public guide boundary');
        const guide = marked.parse(readme.slice(0, end), { async: false });
        return html.replace('<!-- public-guide -->', () => guide);
      },
    },
  ],
});
