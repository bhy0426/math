const assert = require('node:assert/strict');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

describe('관리자 편집 중 다른 탭의 세션 확인', function () {
    this.timeout(15000);
    let dom, user, checks;

    async function until(condition) {
        for (let i = 0; i < 200; i++) {
            if (condition()) return;
            await delay(10);
        }
        assert.fail('화면이 예상 상태로 갱신되지 않았습니다.');
    }

    before(async () => {
        const { JSDOM } = await import('jsdom');
        const { build } = await import('vite');
        // 실제 인증 컴포넌트에 작은 편집 폼을 연결한다. 파일 출력과 DB 접속은 없다.
        const bundle = await build({
            configFile: false,
            logLevel: 'silent',
            plugins: [
                {
                    name: 'auth-tab-test',
                    resolveId(id) {
                        if (id.endsWith('auth-tab-test.jsx'))
                            return path.resolve('auth-tab-test.jsx');
                    },
                    load(id) {
                        if (!id.endsWith('auth-tab-test.jsx')) return;
                        return `
                        import { createRoot } from 'react-dom/client';
                        import { MemoryRouter } from 'react-router-dom';
                        import { AuthProvider, useAuth } from './client/src/shared/auth.jsx';
                        function Form() {
                            const { user, loading } = useAuth();
                            return user && !loading ? <input aria-label="초안" data-id={user.id} /> : <p>로그아웃</p>;
                        }
                        const root = createRoot(document.getElementById('root'));
                        root.render(<MemoryRouter><AuthProvider><Form /></AuthProvider></MemoryRouter>);
                        window.stopTest = () => root.unmount();
                    `;
                    },
                },
            ],
            build: {
                write: false,
                minify: false,
                lib: {
                    entry: path.resolve('auth-tab-test.jsx'),
                    formats: ['iife'],
                    name: 'TabTest',
                },
            },
            define: { 'process.env.NODE_ENV': '"production"' },
        });
        dom = new JSDOM('<div id="root"></div>', {
            url: 'https://mathsite.test/',
            runScripts: 'outside-only',
        });
        const win = dom.window;
        Object.assign(win, { TextEncoder, TextDecoder, Request, Response });
        checks = 0;
        user = { id: 1, role: 'admin', canManage: true };
        win.fetch = async (url) => {
            if (url === '/api/auth/status') {
                checks++;
                await delay(10);
                return Response.json({ user });
            }
            assert.equal(url, '/api/auth/fields');
            return Response.json({
                fields: [{ key: 'username' }, { key: 'nickname' }],
                providers: [],
                passwordLoginEnabled: true,
            });
        };
        win.eval(bundle[0].output[0].code);
        await until(() => win.document.querySelector('input'));
    });

    after(() => {
        dom?.window.stopTest?.();
        dom?.window.close();
    });

    it('다른 탭의 최초 조회는 같은 계정의 초안을 유지하고 실제 계정 전환·로그아웃은 반영한다', async () => {
        const win = dom.window;
        const input = () => win.document.querySelector('input');
        // 최초 로그인 상태 확인이 다른 탭에 발행하는 신호 그대로 전달한다.
        const initialSignal = win.localStorage.key(0);
        assert.ok(initialSignal);
        const notify = (key) => win.dispatchEvent(new win.StorageEvent('storage', { key }));
        input().value = '아직 저장하지 않은 초안';
        const before = checks;
        notify(initialSignal);
        await until(() => checks > before);
        await delay(15);
        assert.equal(input()?.value, '아직 저장하지 않은 초안');
        user = { ...user, id: 2 };
        notify(initialSignal);
        await until(() => input()?.dataset.id === '2');
        assert.equal(input().value, '');
        user = null;
        notify('mathsite:session-changed');
        await until(() => !input());
    });
});
