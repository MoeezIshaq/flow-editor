module.exports = {
  testEnvironment: 'jsdom',
  transform: { '^.+\\.[tj]s$': ['ts-jest', { diagnostics: false, tsconfig: { allowJs: true, module: 'commonjs', esModuleInterop: true } }] },
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  transformIgnorePatterns: ['/node_modules/(?!(@tiptap|marked|lowlight|highlight\\.js)/)'],
};
