module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  testTimeout: 15000,
  verbose: true,
  moduleNameMapper: {
    '\\./templates/pages$': '<rootDir>/tests/__mocks__/pages.js',
  },
};
