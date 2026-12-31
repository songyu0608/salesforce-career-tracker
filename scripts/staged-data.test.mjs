import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { findProblems } from './check-private-data.mjs';

const tickets = readFileSync('lab/tickets.csv', 'utf8');
const marker = 'synthetic-test-only';
const key = ['api', 'Key'].join('');

test('accepts only the unchanged learning CSV at its exact path', () => {
    assert.deepEqual(findProblems('lab/tickets.csv', tickets), []);
    assert.equal(findProblems('lab/tickets.csv', tickets.replace('T01', 'T99')).length, 1);
    for (const file of ['lab/copy.csv', 'tickets.csv', 'Lab/tickets.csv', 'lab/tickets.CSV']) {
        assert.equal(findProblems(file, tickets).length, 1);
    }
});

test('blocks CLI files, secret assignments, authentication headers and lockfile URLs', () => {
    for (const file of [
        '.npmrc',
        'pkg/deploy-options.json',
        'cert.pfx',
        'key.crt',
        'lab/private/info.txt'
    ]) {
        assert.equal(findProblems(file, '').length, 1);
    }
    for (const field of [key, 'SF_SESSION_ID', '_authToken']) {
        assert.equal(findProblems('config.yml', field + ': ' + marker + ' # comment').length, 1);
        assert.equal(findProblems('config.json', JSON.stringify({ [field]: marker })).length, 1);
    }
    for (const value of ['Bearer ' + marker, 'https://demo:' + marker + '@example.com/']) {
        assert.ok(findProblems('package-lock.json', JSON.stringify({ value })).length);
    }
});

test('pre-commit reads the index and never echoes a rejected value', (t) => {
    // 별도의 인덱스와 객체 폴더를 써서 실제 파일과 Git 기록을 건드리지 않는다.
    const dir = mkdtempSync(join(tmpdir(), 'tracker-index-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index'), GIT_OBJECT_DIRECTORY: dir };
    const git = (args, input) => execFileSync('git', args, { env, input, encoding: 'utf8' }).trim();
    const runHook = (file, input) => {
        git(['read-tree', '--empty']);
        const id = git(['hash-object', '-w', '--stdin'], input);
        git(['update-index', '--add', '--cacheinfo', '100644', id, file]);
        const { status, stdout, stderr } = spawnSync('sh', ['.githooks/pre-commit'], {
            env,
            encoding: 'utf8'
        });
        assert.ok(!(stdout + stderr).includes(marker));
        return status;
    };
    assert.equal(runHook('lab/tickets.csv', tickets), 0);
    assert.equal(runHook('lab/tickets.csv', tickets + marker), 1);
    assert.equal(runHook('package-lock.json', JSON.stringify({ [key]: marker })), 1);
    assert.equal(runHook('docs/images/board-desktop.png', marker), 1);
    assert.equal(runHook('config.txt', Buffer.from([0xff, 0xfe, 0])), 1);
    assert.equal(runHook('config.txt', 'synthetic'), 0);
});
