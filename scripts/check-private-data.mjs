/**
 * Public 저장소에 개인정보나 인증 정보가 올라가지 않게 추적 중인 파일을 검사한다.
 * 커밋 훅과 CI에서 실행한다. 형식으로 구분되는 값만 찾으므로 실제 기업명이나 메모 내용까지는
 * 걸러 내지 못한다.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const FORBIDDEN_FILES =
    /^(private|data)\/|(^|\/)\.sfd?x?\/|auth-?url|\.(csv|xlsx?|key|pem|p12|jks)$|(^|\/)\.env(\.(?!example$)[^/]+)?$/i;

const PATTERNS = [
    [
        '이메일 주소',
        /[\w.+-]+@(?!example\.(com|org|net)\b|users\.noreply\.github\.com\b)[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/i
    ],
    ['휴대전화 번호', /(\+82[\s-]?0?|\b0)1[016789][\s-]?\d{3,4}[\s-]?\d{4}\b/],
    ['Salesforce 인증 URL', /force:\/\/[^\s'"]+@/],
    ['Salesforce 세션 토큰', /\b00D[A-Za-z0-9]{12,15}![\w.]{20,}/],
    [
        'Salesforce 조직 주소',
        /https:\/\/[\w-]+(\.[\w-]+)*\.(my\.salesforce|lightning\.force)\.com/i
    ],
    ['개인 키', /-----BEGIN [A-Z ]*PRIVATE KEY-----/]
];

/**
 * 토큰이나 비밀번호 키 뒤의 값. JSON은 키와 값 사이에서 줄을 바꿀 수 있어 파일 전체에서 찾는다.
 * JSON 문자열 안에 든 JSON도 찾도록 따옴표 앞의 역슬래시를 허용한다.
 */
const CREDENTIAL_NAME =
    /(?:(?:access|refresh|session)[_-]?token|client[_-]?secret|auth[_-]?url|password)/;
const CREDENTIAL_KEY = new RegExp(`${CREDENTIAL_NAME.source}$`, 'i');
const CREDENTIAL = new RegExp(
    String.raw`${CREDENTIAL_NAME.source}\\*["']?\s*[:=](?:\s*\\*(["'])(?<quoted>(?:\\.|(?!\1)[^\\\n]){4,})\1|[ \t]*(?<bare>[\w+/=!.:$@%&*#^~?-]{8,})[ \t\r]*$)`,
    'gim'
);

/** <설명>, $VARIABLE, ${변수}, ${{ secrets.VARIABLE }}처럼 값 전체가 자리 표시인 경우만 허용한다. */
const PLACEHOLDER =
    /^(?:<[^<>]+>|\$[A-Z_][A-Z0-9_]*|\$\{[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\}|\$\{\{\s*[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\s*\}\})$/;

/** 의존성 목록에는 패키지 작성자 정보가 들어갈 수 있어 내용 검사에서 뺀다. */
const SKIP_CONTENT = /(^|\/)package-lock\.json$|\.(png|jpe?g|gif|ico|woff2?)$/i;

export function findProblems(file, content) {
    if (FORBIDDEN_FILES.test(file)) {
        return [`${file} 커밋하면 안 되는 파일`];
    }
    if (SKIP_CONTENT.test(file)) {
        return [];
    }
    // 이스케이프를 푼 내용도 검사하되 원문 검사를 대신하지는 않는다. 같은 문제는 한 번만 알린다.
    const problems = new Set();
    const textToScan = checkJsonStrings(content, problems);
    for (const text of new Set([textToScan, decodeEscapes(textToScan)])) {
        findInText(text, problems);
    }
    return [...problems].map((problem) => `${file}:${problem}`);
}

/** 찾은 값 자체는 CI 로그에 남지 않도록 줄 번호와 종류만 돌려준다. */
function findInText(text, problems, sourceLine) {
    text.split('\n').forEach((line, index) => {
        for (const [name, pattern] of PATTERNS) {
            if (pattern.test(line)) {
                problems.add(`${sourceLine ?? index + 1} ${name}`);
            }
        }
    });
    for (const { index, groups } of text.matchAll(CREDENTIAL)) {
        if (!PLACEHOLDER.test(groups.quoted ?? groups.bare)) {
            problems.add(`${sourceLine ?? text.slice(0, index).split('\n').length} 인증 정보 값`);
        }
    }
}

/**
 * JSON.parse 결과에는 줄 번호와 중복 키가 남지 않는다. 문법을 확인한 뒤 모든 깊이의
 * 문자열을 원문 순서대로 파싱한다. 콜론 다음이 문자열일 때만 바로 다음 값과 짝짓는다.
 */
function checkJsonStrings(text, problems) {
    if (!/^\s*[{["]/.test(text)) {
        return text;
    }
    try {
        JSON.parse(text);
    } catch {
        // 문법 오류에는 입력이 포함될 수 있다. 오류를 출력하지 않고 원문 검사만 유지한다.
        return text;
    }
    let line = 1;
    let credentialLine;
    const tokens = /\n|("(?:[^"\\]|\\.)*")(\s*:\s*(?="))?/g;
    return text.replace(tokens, (token, quoted, beforeValue) => {
        if (!quoted) {
            line++;
            return token;
        }
        const value = JSON.parse(quoted);
        findInText(value, problems, line);
        const placeholder = credentialLine && PLACEHOLDER.test(value);
        if (credentialLine && value && !placeholder) {
            problems.add(`${credentialLine} 인증 정보 값`);
        }
        credentialLine = beforeValue && CREDENTIAL_KEY.test(value) ? line : undefined;
        if (beforeValue) {
            line += beforeValue.split('\n').length - 1;
        }
        // 원문 검사에서 이스케이프된 자리 표시를 비밀번호로 오인하지 않게 한다.
        return placeholder && token.includes('\\') ? '""' : token;
    });
}

/**
 * JSON의 유니코드 이스케이프와 \/를 푼다. 파싱하지 않고 제자리에서 바꾸므로 줄 번호가 유지되고
 * 문법이 깨진 파일에도 적용된다. 문자열 경계가 달라지는 따옴표, 역슬래시, 제어 문자는 그대로 둔다.
 */
function decodeEscapes(text) {
    return text
        .replace(/\\+u([0-9a-f]{4})/gi, (escaped, code) => {
            const char = String.fromCharCode(parseInt(code, 16));
            return char < ' ' || `"'\\`.includes(char) ? escaped : char;
        })
        .replace(/\\+\//g, '/');
}

function trackedFiles() {
    return execFileSync('git', ['ls-files', '--cached', '-z'], { encoding: 'utf8' })
        .split('\0')
        .filter(Boolean);
}

/** 작업 폴더가 아니라 스테이징된 내용을 읽어야 실제로 커밋될 값을 검사할 수 있다. */
function stagedContent(file) {
    return SKIP_CONTENT.test(file)
        ? ''
        : execFileSync('git', ['show', `:${file}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const problems = trackedFiles().flatMap((file) => findProblems(file, stagedContent(file)));
    if (problems.length > 0) {
        console.error(`공개하면 안 되는 내용이 있습니다.\n${problems.join('\n')}`);
        process.exit(1);
    }
    console.log('개인정보·인증 정보 검사 통과');
}
