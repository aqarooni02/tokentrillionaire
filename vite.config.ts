import { defineConfig } from 'vite';

export default defineConfig({
    server: {
        port: 6100,
    },
    build: {
        target: 'es2020',
    },
});
