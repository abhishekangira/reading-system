import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the build works on GitHub Pages (served from /reading-system/) or any static host.
export default defineConfig({
  plugins: [react()],
  base: './',
});
