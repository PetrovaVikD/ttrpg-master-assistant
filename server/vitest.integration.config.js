
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/integration-db/**/*.test.js', 'tests/integration/**/*.test.js'],
        setupFiles: ['./tests/setup/integrationEnv.js'],
        fileParallelism: false,
        testTimeout: 15000,
        hookTimeout: 15000
    }
});
