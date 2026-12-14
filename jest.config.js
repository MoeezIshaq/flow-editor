module.exports = {
  testEnvironment: 'jsdom',
  transform: { '^.+\\.[tj]s$': ['ts-jest', { diagnostics: false, tsconfig: { allowJs: true, module: 'commonjs', moduleResolution: 'node10', ignoreDeprecations: '6.0', esModuleInterop: true } }] },
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  moduleNameMapper: { '^nspell$': '<rootDir>/test/stubs/nspell.js', '\\.(aff|dic)$': '<rootDir>/test/stubs/rawText.js' },
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  transformIgnorePatterns: ['/node_modules/(?!(@tiptap|marked|lowlight|highlight\\.js)/)'],
};
