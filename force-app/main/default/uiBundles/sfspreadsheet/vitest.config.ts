import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// This is the config Vitest actually loads (vite.config.ts also declares a
// `test` block, with `resolve.alias`, but that block is dead: its own
// `setupFiles` points at `src/test/setup.ts`, which does not exist in this
// repo, and Vitest prefers a standalone `vitest.config.ts` over `vite.config.ts`
// when both exist — it does not merge them). Any `@/...`-style alias used by
// application code (e.g. `src/components/ui/popover.tsx`'s `@/lib/utils`)
// must be declared here too, or a test that imports such a component fails
// with "Failed to resolve import", not a test failure about the component's
// own behavior. Kept in sync with vite.config.ts's `resolve.alias` by hand —
// consolidating to one config file is a larger change than this fix needs.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './vitest.setup.ts',
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**'],
  },
});
