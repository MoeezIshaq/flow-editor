module.exports = {
  testEnvironment: 'jsdom',
  transform: { '^.+\\.(?:[tj]s|mjs)$': ['ts-jest', { diagnostics: false, tsconfig: { allowJs: true, module: 'commonjs', moduleResolution: 'node10', ignoreDeprecations: '6.0', esModuleInterop: true } }] },
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  moduleNameMapper: { '^vega$': '<rootDir>/node_modules/vega/build/vega.js', '^vega-lite$': '<rootDir>/node_modules/vega-lite/build/vega-lite.min.js', '^nspell$': '<rootDir>/test/stubs/nspell.js', '\\.(aff|dic)$': '<rootDir>/test/stubs/rawText.js' },
  setupFiles: ['<rootDir>/test/stubs/setup.js'],
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  transformIgnorePatterns: ['/node_modules/(?!(@tiptap|marked|lowlight|highlight\\.js)/)'],
};
