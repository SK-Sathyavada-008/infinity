import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative base ensures assets & lazy chunks resolve cleanly on both GitHub Pages (/infinity/) and Vercel (/)
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
