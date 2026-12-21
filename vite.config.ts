import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Hosted build keeps the interactive scene in an independently loaded chunk.
// Portable mode retains the original double-clickable build for local demos.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'portable' ? [viteSingleFile()] : [])],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2020' },
}));
