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
 * <설명>, ${변수}, 함수 호출처럼 실제 값이 아닌 것은 제외한다.
 */
const CREDENTIAL =
    /(?:(?:access|refresh|session)[_-]?token|client[_-]?secret|auth[_-]?url|password)["']?\s*[:=](?:\s*(["'])(?![<$])(?:\\.|(?!\1)[^\\\n]){4,}\1|[ \t]*[\w+/=!.:-]{8,}[ \t\r]*$)/gim;

/** 의존성 목록에는 패키지 작성자 정보가 들어갈 수 있어 내용 검사에서 뺀다. */
const SKIP_CONTENT = /(^|\/)package-lock\.json$|\.(png|jpe?g|gif|ico|woff2?)$/i;

export function findProblems(file, content) {
    if (FORBIDDEN_FILES.test(file)) {
        return [`${file} 커밋하면 안 되는 파일`];
    }
    if (SKIP_CONTENT.test(file)) {
        return [];
    }
    const found = content
        .split('\n')
        .flatMap((line, index) =>
            PATTERNS.filter(([, pattern]) => pattern.test(line)).map(([name]) => [index + 1, name])
        );
    for (const { index } of content.matchAll(CREDENTIAL)) {
        found.push([content.slice(0, index).split('\n').length, '인증 정보 값']);
    }
    return found.map(([line, name]) => `${file}:${line} ${name}`);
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
