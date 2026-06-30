module.exports = {
  projects: [
    {
      displayName: 'server',
      testMatch: [
        '<rootDir>/tests/server/**/*.test.js',
        '<rootDir>/tests/integration/**/*.test.js'
      ],
      testEnvironment: 'node',
      coverageDirectory: 'coverage',
      collectCoverageFrom: [
        'server/**/*.js',
        '!server/node_modules/**',
        '!server/server.js'
      ],
      setupFilesAfterEnv: ['<rootDir>/tests/utils/setup.js'],
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/$1',
        '^better-sqlite3$': '<rootDir>/server/node_modules/better-sqlite3',
        '^socket.io-client$': '<rootDir>/server/node_modules/socket.io-client'
      },
      testTimeout: 15000,
      modulePaths: ['<rootDir>/server/node_modules']
    },
    {
      displayName: 'frontend',
      testMatch: ['<rootDir>/tests/frontend/**/*.test.js'],
      testEnvironment: 'jsdom',
      coverageDirectory: 'coverage',
      collectCoverageFrom: ['public/**/*.js'],
      setupFilesAfterEnv: ['<rootDir>/tests/utils/setup.js'],
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/$1'
      },
      testEnvironmentOptions: {
        url: 'http://localhost'
      },
      testTimeout: 15000
    }
  ]
};
