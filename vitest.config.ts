import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts: these tests need no SvelteKit.
export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts'] } });
