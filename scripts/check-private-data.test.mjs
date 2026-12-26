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

/** JSON.parse 결과는 같고 표기만 다른 문자열을 만든다. */
const escapeAll = (text) =>
    [...text]
        .map((char) => join('\\', 'u', char.charCodeAt(0).toString(16).padStart(4, '0')))
        .join('');

test('reports the same problems when JSON strings are escaped', () => {
    const token = join('refresh', 'Token');
    const email = join('someone', '@', 'gmail.com');
    const org = join('https://my-company', '.my.salesforce.com');
    const plain = `{\n"${token}": "dummy-value",\n"contact": ["${email}"],\n"org": "${org}"\n}`;
    const escaped = `{\n"${escapeAll(token)}": "${escapeAll('dummy-value')}",\n"contact": ["${escapeAll(email)}"],\n"org": "${org.replaceAll('/', '\\/')}"\n}`;
    assert.deepEqual(JSON.parse(escaped), JSON.parse(plain));

    const problems = findProblems('config.json', plain);
    assert.equal(problems.length, 3);
    assert.deepEqual(findProblems('config.json', escaped).sort(), problems.sort());
});

test('reports a token inside JSON stored as a string', () => {
    const inner = JSON.stringify({ [join('access', 'Token')]: 'dummy-value' });
    const content = JSON.stringify({ body: inner });
    assert.deepEqual(findProblems('log.json', content), ['log.json:1 인증 정보 값']);
});

test('checks decoded keys and strings throughout JSON and keeps source lines', () => {
    const key = escapeAll('password');
    const phone = join('010', '\t1234', '\t5678');
    const email = join('synth', '@', 'example.invalid');
    const body = JSON.stringify({ [join('access', 'Token')]: 'dummy-value' });
    const content = [
        '[',
        `  {"${key}":`,
        '    "$!"},',
        `  {"notes": ["${escapeAll(phone)}", "\\n${escapeAll(body)}"]},`,
        `  {"${escapeAll(email)}": null}`,
        ']'
    ].join('\r\n');
    assert.doesNotThrow(() => JSON.parse(content));
    assert.deepEqual(findProblems('a.json', content).sort(), [
        'a.json:2 인증 정보 값',
        'a.json:4 인증 정보 값',
        'a.json:4 휴대전화 번호',
        'a.json:5 이메일 주소'
    ]);
});

test('only exempts complete placeholders in JSON credential strings', () => {
    const key = join('pass', 'word');
    for (const value of ['$!', '$2!', '$ecretvalue', '${dummy-literal!}', '${VAR}suffix', '${}']) {
        for (const encoded of [value, escapeAll(value)]) {
            assert.deepEqual(findProblems('a.json', `{"${key}":"${encoded}"}`), [
                'a.json:1 인증 정보 값'
            ]);
        }
    }
    for (const value of [
        '',
        '<비밀번호>',
        '$ORG_PASSWORD',
        '${orgPassword}',
        '${{ secrets.ORG_PASSWORD }}',
        '${{\tsecrets.ORG_PASSWORD\t}}'
    ]) {
        for (const encoded of [JSON.stringify(value).slice(1, -1), escapeAll(value)]) {
            assert.deepEqual(findProblems('a.json', `{"${key}":"${encoded}"}`), []);
        }
    }
});

test('keeps duplicate keys and does not pair unrelated strings', () => {
    const key = escapeAll('password');
    const duplicate = `{"${key}":"$!", "${key}":""}`;
    assert.deepEqual(findProblems('a.json', duplicate), ['a.json:1 인증 정보 값']);
    const unrelated = `[{"${key}":null},{"${key}":["label"]},"${key}","label"]`;
    assert.deepEqual(findProblems('a.json', unrelated), []);
});

test('keeps raw checks on invalid JSON and non-JSON without leaking parser input', () => {
    const content = `{"${escapeAll('refreshToken')}":"dummy-value",`;
    for (const file of ['partial.json', 'notes.md']) {
        assert.deepEqual(findProblems(file, content), [`${file}:1 인증 정보 값`]);
        assert.deepEqual(findProblems(file, '{"note":"dummy-value",'), []);
    }
});

test('reports passwords that start with a dollar sign', () => {
    const key = join('pass', 'word');
    for (const line of [
        `"${key}": "$ecret-value"`,
        `"${key}": "$ecretvalue"`,
        `${key}=$ecret!value`
    ]) {
        assert.deepEqual(findProblems('a.txt', line), ['a.txt:1 인증 정보 값'], line);
    }
});

test('allows variable references as credential values', () => {
    const key = join('pass', 'word');
    for (const value of [
        '$ORG_PASSWORD',
        '${orgPassword}',
        '${{ secrets.ORG_PASSWORD }}',
        '<비밀번호>'
    ]) {
        assert.deepEqual(findProblems('a.yml', `${key}: "${value}"\n${key}: ${value}`), [], value);
    }
});

test('never prints the detected value', () => {
    const value = 'dummy-value';
    const content = `"${join('refresh', 'Token')}": "${value}" ${join('someone', '@', 'gmail.com')}`;
    const report = findProblems('a.json', content).join('\n');
    assert.ok(report.length > 0);
    assert.ok(!report.includes(value) && !report.includes('someone'));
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
