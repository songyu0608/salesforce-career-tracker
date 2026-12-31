const { jestConfig } = require('@salesforce/sfdx-lwc-jest/config');

module.exports = {
    ...jestConfig,
    moduleNameMapper: {
        ...jestConfig.moduleNameMapper,
        // 기본 해석기는 JS가 없는 CSS 모듈을 찾지 못한다.
        '^c/careerStyles$': '<rootDir>/force-app/main/default/lwc/careerStyles/careerStyles.css',
        '^lightning/select$': '<rootDir>/test/jest-mocks/lightning/select/select',
        '^lightning/(navigation|platformShowToastEvent)$': '<rootDir>/test/jest-mocks/lightning/$1'
    },
    setupFilesAfterEnv: [...(jestConfig.setupFilesAfterEnv ?? []), '<rootDir>/jest.setup.js'],
    modulePathIgnorePatterns: ['<rootDir>/.localdevserver', '<rootDir>/preview/dist']
};
