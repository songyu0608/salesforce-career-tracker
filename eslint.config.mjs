import js from '@eslint/js';
import lwcConfig from '@salesforce/eslint-config-lwc/recommended.js';
import globals from 'globals';

export default [
    ...[lwcConfig].flat().map((config) => ({ ...config, files: ['force-app/**/lwc/**/*.js'] })),
    {
        files: ['force-app/**/lwc/**/__tests__/**/*.js'],
        languageOptions: { globals: { ...globals.node, ...globals.jest } },
        rules: { '@lwc/lwc/no-unexpected-wire-adapter-usages': 'off' }
    },
    {
        ...js.configs.recommended,
        files: ['scripts/**/*.mjs', 'preview/**/*.{js,mjs}'],
        languageOptions: { globals: { ...globals.node, ...globals.browser } }
    },
    { ignores: ['preview/dist/**', 'coverage/**'] }
];
