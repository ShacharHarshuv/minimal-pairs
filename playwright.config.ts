import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: true,
	use: {
		...devices['Desktop Chrome'],
		baseURL: `http://localhost:${PORT}`,
		trace: 'on-first-retry',
		// The first word plays without a click, which browsers block by default.
		launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] }
	},
	webServer: {
		command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
		port: PORT,
		timeout: 180_000,
		reuseExistingServer: false
	}
});
