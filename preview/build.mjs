/**
 * Salesforce 조직 없이 LWC 화면을 띄운다. 화면 코드는 force-app의 것을 그대로 쓰고,
 * Apex와 플랫폼 모듈만 preview/platform의 가상 구현으로 바꾼다.
 *
 *   npm run preview        빌드 후 http://127.0.0.1:3333 에서 실행
 *   npm run preview:build  preview/dist에 빌드만 한다
 */
import { createReadStream } from 'node:fs';
import { copyFile, cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import lwc from '@lwc/rollup-plugin';
import replace from '@rollup/plugin-replace';
import { rollup } from 'rollup';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.dirname(ROOT);
const DIST = path.join(ROOT, 'dist');
const SLDS = path.join(PROJECT, 'node_modules/@salesforce-ux/design-system/assets');
const COMPONENTS = path.join(PROJECT, 'force-app/main/default/lwc');
const PORT = 3333;

const PLATFORM = {
    'lightning/navigation': 'navigation.js',
    'lightning/platformShowToastEvent': 'toast.js',
    'lightning/uiRecordApi': 'records.js',
    'lightning/uiObjectInfoApi': 'records.js',
    '@salesforce/apex': 'records.js'
};
/** 기본 컴포넌트의 날짜 표시를 한국어 조직과 같게 한다. */
const LOCALE = {
    '@salesforce/i18n/lang': 'ko',
    '@salesforce/i18n/locale': 'ko-KR',
    '@salesforce/i18n/timeZone': 'Asia/Seoul'
};
const VIRTUAL = '\0career-tracker:';

/** 조직에서만 존재하는 모듈을 가상 구현에 연결한다. */
function platformModules() {
    const server = JSON.stringify(path.join(ROOT, 'platform/server.js'));
    return {
        name: 'platform-modules',
        resolveId(id) {
            if (PLATFORM[id]) {
                return path.join(ROOT, 'platform', PLATFORM[id]);
            }
            return LOCALE[id] || /^@salesforce\/(apex|schema)\//.test(id) ? VIRTUAL + id : null;
        },
        load(id) {
            if (!id.startsWith(VIRTUAL)) {
                return null;
            }
            const module = id.slice(VIRTUAL.length);
            if (LOCALE[module]) {
                return `export default ${JSON.stringify(LOCALE[module])};`;
            }
            const [, kind, name] = module.split('/');
            const [first, second] = name.split('.');
            return kind === 'apex'
                ? `export { ${second} as default } from ${server};`
                : `export default ${JSON.stringify({ objectApiName: first, fieldApiName: second })};`;
        }
    };
}

/** 'c/이름'을 force-app의 컴포넌트에 연결한다. JS가 없는 폴더는 공용 CSS 모듈이다. */
async function componentModules() {
    const entries = await readdir(COMPONENTS, { withFileTypes: true });
    return Promise.all(
        entries
            .filter((entry) => entry.isDirectory())
            .map(async ({ name }) => {
                const script = path.join(COMPONENTS, name, `${name}.js`);
                const hasScript = await stat(script).catch(() => null);
                return {
                    name: `c/${name}`,
                    path: hasScript ? script : path.join(COMPONENTS, name, `${name}.css`)
                };
            })
    );
}

async function build() {
    await rm(DIST, { recursive: true, force: true });
    await mkdir(DIST, { recursive: true });
    const bundle = await rollup({
        input: path.join(ROOT, 'main.js'),
        plugins: [
            platformModules(),
            replace({
                preventAssignment: true,
                values: {
                    'process.env.NODE_ENV': JSON.stringify('production'),
                    'import.meta.env.SSR': 'false'
                }
            }),
            lwc({
                rootDir: ROOT,
                modules: [...(await componentModules()), { npm: 'lightning-base-components' }],
                enableDynamicComponents: true,
                disableSyntheticShadowSupport: false
            })
        ],
        onwarn(warning) {
            if (!warning.id?.includes('node_modules') && warning.code !== 'CIRCULAR_DEPENDENCY') {
                console.warn(warning.message);
            }
        }
    });
    await bundle.write({
        file: path.join(DIST, 'main.js'),
        format: 'iife',
        inlineDynamicImports: true
    });
    await bundle.close();
    await copyFile(path.join(ROOT, 'index.html'), path.join(DIST, 'index.html'));
    await cp(path.join(SLDS, 'styles'), path.join(DIST, 'assets/styles'), { recursive: true });
    await cp(path.join(SLDS, 'icons'), path.join(DIST, 'assets/icons'), { recursive: true });
}

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml'
};

function serve() {
    createServer(async (request, response) => {
        const { pathname } = new URL(request.url, 'http://localhost');
        const file = path.join(DIST, pathname === '/' ? 'index.html' : pathname);
        const exists =
            file.startsWith(DIST) && (await stat(file).catch(() => null))?.isFile() === true;
        if (!exists) {
            response.writeHead(404).end();
            return;
        }
        response.writeHead(200, {
            'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream'
        });
        createReadStream(file).pipe(response);
    }).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}/`));
}

await build();
if (process.argv.includes('--serve')) {
    serve();
}
