/**
 * Public 저장소에 개인정보나 인증 정보가 올라가지 않게 추적 중인 파일을 검사한다.
 * 커밋 훅과 CI에서 실행한다. 형식으로 구분되는 값만 찾으므로 실제 기업명이나 메모 내용까지는
 * 걸러 내지 못한다.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const FORBIDDEN_FILES =
    /(^|\/)(private|data|\.sf|\.sfdx)\/|auth-?url|\.(csv|xlsx?|key|pem|crt|p12|pfx|jks)$|(^|\/)(\.npmrc|deploy-options\.json|\.env(\.(?!example$)[^/]+)?)$/i;

// 원본 합성 대기표만 예외로 둔다. 같은 경로의 교체 파일도 차단한다.
const TICKETS_SHA256 = '7f5ad88cd7465709827c0174ece7f604a90246998041bc1d714110fedfe8e526';

// 직접 확인한 합성 화면만 바이너리로 허용한다. 교체 시 이미지와 해시를 함께 검토한다.
const SCREENSHOTS = new Map([
    [
        'docs/images/board-desktop.png',
        'c63504a81170cf33aac28ada49503234c18bb9991e7e98d6996d9ca64db67778'
    ],
    [
        'docs/images/dashboard-desktop.png',
        '4229107cf4ee642265a9c5714f45beba271d18c5ee8e60aeb23743a96356a49c'
    ],
    [
        'docs/images/dashboard-mobile.png',
        '686c46de3fd1ca2d6e3d606c1c8a29b516e3bb9f00d04d6d751648d517bcb7ae'
    ],
    [
        'docs/images/prep-desktop.png',
        '237b4be57e126960ead81ae83775e43d48e7eaf0a2a3fe87e036d7c9aa299df3'
    ]
]);

const PATTERNS = [
    [
        '이메일 주소',
        /[\w.+-]@(?!example\.(com|org|net)\b|users\.noreply\.github\.com\b)[\w-]+(?:\.[\w-]+){0,126}\.[a-z]{2,}\b/i
    ],
    ['휴대전화 번호', /(\+82[\s-]?0?|\b0)1[016789][\s-]?\d{3,4}[\s-]?\d{4}\b/],
    ['Salesforce 세션 토큰', /\b00D[A-Za-z0-9]{12,15}![\w.]{20,}/],
    ['인증 헤더', /\bBearer\s+[a-z\d._~+/-]{8,}/i],
    ['인증 정보가 포함된 주소', /https?:\/\/[^/\s:@]+:[^/\s@]+@/i],
    [
        'Salesforce 조직 주소',
        /https:\/\/[\w-]+(?:\.[\w-]+){0,126}\.(my\.salesforce|lightning\.force)\.com/i
    ],
    ['개인 키', /-----BEGIN [A-Z ]*PRIVATE KEY-----/]
];

// 긴 문자열의 각 위치에서 다시 시작하는 값 정규식 대신 키와 구분자까지만 찾는다.
const ASSIGNMENT = /(?<![\p{L}\p{N}_.-])([\p{L}\p{N}_.-]+)\\*["']?\s*[:=]/gu;
const BARE_VALUE = /[ \t]*(\$\{[^\r\n,]*|[\w+/=!.:$@%&*#^~?-]+)[ \t\r]*/y;

// 인증 키는 접미사로 찾되, 표시·상태용 예외는 대소문자와 구분자만 달라진 전체 키에 한정한다.
const CREDENTIAL_SUFFIX =
    /(?:(?:access|refresh|session|auth)[_.-]?token|session[_.-]?id|api[_.-]?key|client[_.-]?secret|auth[_.-]?url|password)$/i;
const DISPLAY_KEY = /^(?:(?:has|show)[_.-]?password|has[_.-]?access[_.-]?token)$/i;

function isCredentialKey(key) {
    return CREDENTIAL_SUFFIX.test(key) && !DISPLAY_KEY.test(key);
}

// 값 전체가 참조여야 한다. 기본값·연산식·추가 문자가 있으면 실제 값으로 처리한다.
function isPlaceholder(value) {
    return (
        value.length <= 512 &&
        (/^(?:<[^<>]+>|\$[A-Z_][A-Z0-9_]*)$/.test(value) ||
            /^\$\{(?:env:[A-Za-z_]\w*|[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\}$/.test(value) ||
            /^\$\{\{\s*(?:[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*|secrets\['[A-Za-z_]\w*'\])\s*\}\}$/.test(
                value
            ))
    );
}

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_INVALID_BYTES = 1024 * 1024;
const MAX_DEPTH = 128;
const MAX_MARKERS = 250_000;
const MAX_EMBEDDED = 2;
class ScanLimit extends Error {}

export function findProblems(file, content) {
    const tickets = file === 'lab/tickets.csv';
    if (!tickets && FORBIDDEN_FILES.test(file)) {
        return [`${file} 커밋하면 안 되는 파일`];
    }
    const problems = new Set();
    try {
        if (Buffer.byteLength(content) > MAX_BYTES) {
            throw new ScanLimit('파일 크기 초과');
        }
        if (tickets && createHash('sha256').update(content).digest('hex') !== TICKETS_SHA256) {
            throw new ScanLimit('승인된 합성 대기표와 다름');
        }
        scan(content, problems, undefined, 0, /\.json$/i.test(file));
    } catch (error) {
        if (!(error instanceof ScanLimit)) throw error;
        return [`${file} 검사 중단 (${error.message})`];
    }
    return [...problems].map((problem) => `${file}:${problem}`);
}

function addProblem(problems, line, kind) {
    problems.add(`${line} ${kind}`);
    if (problems.size > 100) throw new ScanLimit('검출 건수 초과');
}

function skipSpace(text, offset) {
    while (offset < text.length && /\s/.test(text[offset])) offset++;
    return offset;
}

/** 역슬래시로 이스케이프한 글자는 건너뛴다. 닫히지 않은 따옴표는 줄 끝에서 멈춘다. */
function quoteEnd(text, start) {
    const quote = text[start];
    for (let i = start + 1; i < text.length; i++) {
        if (text[i] === '\\') i++;
        else if (quote === "'" && text[i] === "'" && text[i + 1] === "'") i++;
        else if (text[i] === '\n' || text[i] === quote) return i;
    }
    return text.length;
}

/** 파싱 전에 구조의 깊이와 항목 수를 제한한다. 문자열 안의 괄호와 쉼표는 세지 않는다. */
function checkStructure(text) {
    let depth = 0;
    let markers = 0;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '"') {
            i = quoteEnd(text, i);
            continue;
        }
        if (ch === '[' || ch === '{') {
            if (++depth > MAX_DEPTH) throw new ScanLimit('JSON 깊이 초과');
        } else if (ch === ']' || ch === '}') {
            depth--;
        } else if (ch !== ',' && ch !== ':') {
            continue;
        }
        if (++markers > MAX_MARKERS) throw new ScanLimit('JSON 구조 기호 수 초과');
    }
}

function scan(text, problems, sourceLine, level, jsonFile = false) {
    const first = text[skipSpace(text, 0)];
    const closing = { '[': ']', '{': '}', '"': '"' }[first];
    if (jsonFile || (closing && (!level || text.trimEnd().endsWith(closing)))) {
        checkStructure(text);
        try {
            JSON.parse(text);
        } catch (error) {
            // 오류에 원문이 포함될 수 있다. 작은 문법 오류에만 기존 텍스트 검사를 적용한다.
            if (!(error instanceof SyntaxError) || Buffer.byteLength(text) > MAX_INVALID_BYTES) {
                throw new ScanLimit('JSON 파싱 실패');
            }
            scanText(text, problems, sourceLine);
            return;
        }
        if (level > MAX_EMBEDDED) throw new ScanLimit('내장 JSON 깊이 초과');
        scanPatterns(text, problems, sourceLine);
        scanJsonStrings(text, problems, sourceLine, level);
        return;
    }
    scanText(text, problems, sourceLine);
}

/** 검증한 JSON을 원문 순서대로 읽어 중복 키와 줄 번호를 보존한다. 내장 JSON만 제한적으로 다시 검사한다. */
function scanJsonStrings(text, problems, sourceLine, level) {
    let line = 1;
    let credentialLine;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '\n') line++;
        if (text[i] !== '"') continue;
        const end = quoteEnd(text, i);
        const value = JSON.parse(text.slice(i, end + 1));
        const position = sourceLine ?? line;
        if (credentialLine && value && !isPlaceholder(value)) {
            addProblem(problems, credentialLine, '인증 정보 값');
        }
        const colon = skipSpace(text, end + 1);
        const hasStringValue = text[colon] === ':' && text[skipSpace(text, colon + 1)] === '"';
        credentialLine = hasStringValue && isCredentialKey(value) ? position : undefined;
        scan(value, problems, position, level + 1);
        i = end;
    }
}

/** 일반 텍스트·깨진 JSON과 디코딩한 키·값에 기존 원문 검사를 적용한다. */
function scanText(text, problems, sourceLine) {
    for (const input of new Set([text, decodeEscapes(text)])) {
        scanPatterns(input, problems, sourceLine);
        scanAssignments(input, problems, sourceLine);
    }
}

function scanPatterns(input, problems, sourceLine) {
    let line = 1;
    let start = 0;
    while (start < input.length) {
        const end = input.indexOf('\n', start);
        const row = input.slice(start, end < 0 ? input.length : end);
        // 같은 구간에 접두사가 반복돼도 긴 인증 URL을 한 번만 읽는다.
        if (row.includes('force://')) {
            for (const [url] of row.matchAll(/force:\/\/[^\s'"]+/g)) {
                if (url.lastIndexOf('@') > 'force://'.length) {
                    addProblem(problems, sourceLine ?? line, 'Salesforce 인증 URL');
                    break;
                }
            }
        }
        for (const [kind, pattern] of PATTERNS) {
            if (pattern.test(row)) addProblem(problems, sourceLine ?? line, kind);
        }
        if (end < 0) break;
        start = end + 1;
        line++;
    }
}

function scanAssignments(text, problems, sourceLine) {
    let line = 1;
    let offset = 0;
    ASSIGNMENT.lastIndex = 0;
    let match;
    while ((match = ASSIGNMENT.exec(text))) {
        if (!isCredentialKey(match[1])) continue;
        while (offset < match.index) {
            if (text[offset++] === '\n') line++;
        }
        let start = skipSpace(text, ASSIGNMENT.lastIndex);
        while (text[start] === '\\') start++;
        let value;
        if (text[start] === '"' || text[start] === "'") {
            const end = quoteEnd(text, start);
            value = text.slice(start + 1, end);
            if (text[start] === "'" && value.length <= 1024) value = value.replaceAll("''", "'");
            ASSIGNMENT.lastIndex = end + 1;
        } else {
            BARE_VALUE.lastIndex = ASSIGNMENT.lastIndex;
            const bare = BARE_VALUE.exec(text);
            if (bare) {
                ASSIGNMENT.lastIndex = BARE_VALUE.lastIndex;
                if (
                    ASSIGNMENT.lastIndex === text.length ||
                    text[ASSIGNMENT.lastIndex] === '\n' ||
                    (text[ASSIGNMENT.lastIndex] === '#' &&
                        /\s/.test(text[ASSIGNMENT.lastIndex - 1]))
                ) {
                    value = bare[1].trimEnd();
                }
            }
        }
        if (value && !isPlaceholder(value))
            addProblem(problems, sourceLine ?? line, '인증 정보 값');
    }
}

/**
 * JSON의 유니코드 이스케이프와 \/를 푼다. 파싱하지 않고 제자리에서 바꾸므로 줄 번호가 유지되고
 * 문법이 깨진 파일에도 적용된다. 문자열 경계가 달라지는 따옴표, 역슬래시, 제어 문자는 그대로 둔다.
 */
function decodeEscapes(text) {
    if (!/\\(?:u[0-9a-f]{4}|\/)/i.test(text)) return text;
    let offset = 0;
    const parts = [];
    for (const match of text.matchAll(/\\+(?:u([0-9a-f]{4})|(\/))?/gi)) {
        if (!match[1] && !match[2]) continue;
        const char = match[2] ?? String.fromCharCode(parseInt(match[1], 16));
        if (char < ' ' || `"'\\`.includes(char)) continue;
        if (parts.length >= 2 * MAX_MARKERS) throw new ScanLimit('이스케이프 수 초과');
        parts.push(text.slice(offset, match.index), char);
        offset = match.index + match[0].length;
    }
    parts.push(text.slice(offset));
    return parts.join('');
}

function trackedFiles() {
    return execFileSync('git', ['ls-files', '--cached', '-z'], { encoding: 'utf8' })
        .split('\0')
        .filter(Boolean);
}

/** 작업 폴더가 아니라 스테이징된 내용을 읽어야 실제로 커밋될 값을 검사할 수 있다. */
function stagedContent(file) {
    const bytes = execFileSync('git', ['show', `:${file}`], {
        maxBuffer: MAX_BYTES,
        stdio: ['ignore', 'pipe', 'pipe']
    });
    if (SCREENSHOTS.has(file)) {
        if (createHash('sha256').update(bytes).digest('hex') !== SCREENSHOTS.get(file)) {
            throw new Error('미검토 이미지');
        }
        return '';
    }
    if (bytes.includes(0)) throw new Error('바이너리 파일');
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const problems = trackedFiles().flatMap((file) => {
        try {
            return findProblems(file, stagedContent(file));
        } catch (error) {
            // git 오류 객체에 스테이징된 원문이 포함될 수 있어 출력하지 않는다.
            const reason = error.code === 'ENOBUFS' ? '파일 크기 초과' : '파일 검사 실패';
            return [`${file} 검사 중단 (${reason})`];
        }
    });
    if (problems.length > 0) {
        console.error(`공개하면 안 되는 내용이 있습니다.\n${problems.join('\n')}`);
        process.exit(1);
    }
    console.log('개인정보·인증 정보 검사 통과');
}
