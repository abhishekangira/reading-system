import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the build works at a domain root (mycozyreadingroom.com), under a sub-path
// (abhishekangira.github.io/reading-system/) or on any static host.
export default defineConfig({
  plugins: [react()],
  base: './',
});
