import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findProblems } from './check-private-data.mjs';

// 검사기가 이 파일 자체를 잡지 않도록 문제 값은 조각을 이어 만든다.
const join = (...parts) => parts.join('');

test('allows fictional values', () => {
    const content = 'contact: demo@example.com\nurl: https://example.com/jobs\ntel: 000-0000-0000';
    assert.deepEqual(findProblems('README.md', content), []);
});

test('reports the line of a real-looking email address', () => {
    const content = `first line\n${join('someone', '@', 'gmail.com')}`;
    assert.deepEqual(findProblems('notes.md', content), ['notes.md:2 이메일 주소']);
});

test('reports phone numbers', () => {
    assert.equal(findProblems('a.txt', join('010', '-1234-', '5678')).length, 1);
    assert.equal(findProblems('a.txt', join('+82 10', ' 1234 ', '5678')).length, 1);
});

test('reports Salesforce credentials and org addresses', () => {
    const values = [
        join('force', '://PlatformCLI::token@example'),
        join('00D000000000001', '!AQEAQFakeSessionToken1234567890'),
        join('https://my-company', '.my.salesforce.com'),
        join('https://abc-dev-ed', '.develop.lightning.force.com'),
        join('-----BEGIN RSA ', 'PRIVATE KEY-----')
    ];
    for (const value of values) {
        assert.equal(findProblems('config.json', value).length, 1, value);
    }
});

test('reports files that belong in the private folder', () => {
    for (const file of ['private/apps.json', 'data/Company__c.json', 'export.csv', '.env']) {
        assert.equal(findProblems(file, '').length, 1, file);
    }
    assert.deepEqual(findProblems('.env.example', ''), []);
});

test('reports token values stored under a credential key', () => {
    const lines = [
        join('"refresh', 'Token": "dummy-value"'),
        join('"access', '_token" : "dummy-value"'),
        join('client', "Secret: 'dummy-value'"),
        join('SF_REFRESH', '_TOKEN=dummy-value'),
        join('export SFDX_AUTH', '_URL=dummy-value')
    ];
    for (const line of lines) {
        assert.deepEqual(findProblems('config.json', line), ['config.json:1 인증 정보 값'], line);
    }
});

test('reports a token no matter how the JSON is laid out', () => {
    const key = join('"refresh', 'Token"');
    const layouts = [
        `{${key}:"dummy-value"}`,
        `{\n  ${key}:\n    "dummy-value"\n}`,
        `{\r\n  ${key}\r\n  :\r\n  "dummy-value"\r\n}`,
        `{\n  ${key}: "d'ummy \\"value\\""\n}`
    ];
    for (const content of layouts) {
        const line = content.slice(0, content.indexOf(key)).split('\n').length;
        assert.deepEqual(
            findProblems('config.json', content),
            [`config.json:${line} 인증 정보 값`],
            content
        );
    }
});

test('allows credential keys without a real value', () => {
    const lines = [
        '"refreshToken": ""',
        '"accessToken": "<발급받은 값>"',
        'SFDX_AUTH_URL=${{ secrets.AUTH_URL }}',
        'const accessToken = readToken();',
        '"refreshToken":\n    ""',
        'password:\n    description: 가상 값'
    ];
    for (const line of lines) {
        assert.deepEqual(findProblems('README.md', line), [], line);
    }
});

test('reports Salesforce CLI credential files', () => {
    const files = [
        '.sf/config.json',
        'backup/.sfdx/user.json',
        'authUrl.txt',
        'sfdx-auth-url.json'
    ];
    for (const file of files) {
        assert.equal(findProblems(file, '').length, 1, file);
    }
});
