import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    server: { fs: { allow: ['.', '../shared'] } },
    plugins: [react()],
    test: {
        environment: 'jsdom',
        globals: true,
    },
});
