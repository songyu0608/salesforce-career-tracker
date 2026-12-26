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

test('accepts exact environment and secret references across JSON and quoted YAML', () => {
    const key = join('pass', 'word');
    for (const ref of ['${env:ORG_PASSWORD}', "${{ secrets['ORG_PASSWORD'] }}"]) {
        const inner = JSON.stringify({ [key]: ref });
        const outer = JSON.stringify({ body: inner });
        for (const document of [inner, outer, JSON.stringify([outer])]) {
            assert.deepEqual(findProblems('a.json', document), []);
        }
        const yaml = [`${key}: "${ref}"`, `${key}: '${ref.replaceAll("'", "''")}'`].join('\n');
        assert.deepEqual(findProblems('a.yml', yaml), []);
    }
    for (const value of [
        '${env:ORG_PASSWORD:-dummy}',
        '${env:ORG_PASSWORD}suffix',
        '${env:}',
        "${{ secrets['ORG_PASSWORD'] || 'dummy' }}",
        "${{ secrets['bad name'] }}",
        '$!'
    ]) {
        assert.deepEqual(findProblems('a.json', JSON.stringify({ [key]: value })), [
            'a.json:1 인증 정보 값'
        ]);
        assert.deepEqual(findProblems('a.yml', `${key}: "${value}"`), ['a.yml:1 인증 정보 값']);
    }
});

test('allows only exact display and state keys across case and separator variants', () => {
    for (const [key, value] of [
        ['hasPassword', 'N'],
        ['has_password', 'N'],
        ['HAS-PASSWORD', 'N'],
        ['showPassword', '보기'],
        ['show_password', '보기'],
        ['Show.Password', '보기'],
        ['hasAccessToken', 'false'],
        ['HAS_ACCESS_TOKEN', 'false'],
        ['passwordLabel', 'Password']
    ]) {
        const json = JSON.stringify({ [key]: value });
        assert.deepEqual(findProblems('a.json', json), [], key);
        assert.deepEqual(findProblems('a.json', JSON.stringify([json])), [], key);
        assert.deepEqual(findProblems('a.yml', `${key}: "${value}"`), [], key);
    }
});

test('checks credential suffixes with arbitrary prefixes, including prefixes before state keys', () => {
    for (const key of [
        'password',
        'currentPassword',
        'newPassword',
        'oldPassword',
        'keystorePassword',
        'connectedAppClientSecret',
        'hasCurrentPassword',
        'showKeystorePassword',
        'customHasPassword',
        'custom_show_password',
        'sfPassword',
        'dbPassword',
        'org.password',
        'SF_REFRESH_TOKEN',
        'SFDX_AUTH_URL',
        'clientSecret',
        'customAccessToken',
        'customSessionToken',
        'customRefreshToken',
        'customAuthUrl'
    ]) {
        const json = JSON.stringify({ [key]: 'x' });
        for (const content of [json, JSON.stringify([json]), `{"${escapeAll(key)}":"$!"}`]) {
            assert.deepEqual(findProblems('a.json', content), ['a.json:1 인증 정보 값'], key);
        }
        assert.deepEqual(findProblems('a.yml', `${key}: "x"`), ['a.yml:1 인증 정보 값'], key);
        assert.deepEqual(
            findProblems('a.txt', `${key}=dummy-value`),
            ['a.txt:1 인증 정보 값'],
            key
        );
        const ref = JSON.stringify({ [key]: '${env:ORG_PASSWORD}' });
        assert.deepEqual(findProblems('a.json', JSON.stringify([ref])), [], key);
    }
});

test('finds a short credential in twice-encoded JSON and limits further decoding', () => {
    const inner = `{"${escapeAll('accessToken')}":"!"}`;
    const wrapped = `{"text":"${escapeAll(inner)}"}`;
    const twice = JSON.stringify([wrapped]);
    assert.deepEqual(findProblems('a.json', twice), ['a.json:1 인증 정보 값']);
    const ref = JSON.stringify({ password: '${env:ORG_PASSWORD}' });
    assert.deepEqual(findProblems('a.json', JSON.stringify([`{"text":"${escapeAll(ref)}"}`])), []);
    assert.deepEqual(findProblems('a.json', JSON.stringify([twice])), [
        'a.json 검사 중단 (내장 JSON 깊이 초과)'
    ]);
});

test('scans large strings without regex stack overflow and reports only the field location', () => {
    const large = 'x '.repeat(4_375_016);
    const safe = JSON.stringify({ msg: large });
    assert.equal(Buffer.byteLength(safe), 8_750_042);
    assert.deepEqual(findProblems('a.json', safe), []);
    const longUrl = join('force', '://', 'x'.repeat(7000), '@mock');
    assert.deepEqual(findProblems('a.txt', longUrl), ['a.txt:1 Salesforce 인증 URL']);
    assert.deepEqual(findProblems('a.json', JSON.stringify({ password: large })), [
        'a.json:1 인증 정보 값'
    ]);
    assert.deepEqual(findProblems('a.json', safe.slice(0, -1)), [
        'a.json 검사 중단 (JSON 파싱 실패)'
    ]);
});

test('bounds JSON size, depth and width before parsing without echoing input', () => {
    const nest = (n) => '['.repeat(n) + '"dummy"' + ']'.repeat(n);
    assert.deepEqual(findProblems('a.json', nest(128)), []);
    assert.deepEqual(findProblems('a.json', nest(100_000)), ['a.json 검사 중단 (JSON 깊이 초과)']);
    assert.deepEqual(findProblems('a.json', '[' + '1,'.repeat(250_000) + '2]'), [
        'a.json 검사 중단 (JSON 구조 기호 수 초과)'
    ]);
    assert.deepEqual(findProblems('a.json', '"' + 'x'.repeat(16 * 1024 * 1024) + '"'), [
        'a.json 검사 중단 (파일 크기 초과)'
    ]);
});
