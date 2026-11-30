module.exports = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: ".",
  testRegex: ".*\\.spec\\.ts$",
  transform: { "^.+\\.(t|j)s$": "ts-jest" },
  collectCoverageFrom: ["src/**/*.ts"],
  coverageDirectory: "./coverage",
  testEnvironment: "node",
  moduleNameMapper: {
    "^@mindeye/shared$": "<rootDir>/../../packages/shared/src/index.ts",
    "^@mindeye/database$": "<rootDir>/../../packages/database/src/index.ts",
  },
};
