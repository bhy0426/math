import HelpTip from '../../shared/HelpTip';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { sealRequest } from '../../../../shared/key-envelope.mjs';
import { api } from '../../shared/api';
import { Field, Form } from '../../shared/components';
import './social-keys.css';

const revealDuration = 20_000;

function sealForm(publicKey, provider, action, data) {
    const password = data.get('password');
    const payload =
        action === 'reveal'
            ? { password }
            : {
                  password,
                  clientId: data.get('clientId'),
                  clientSecret: data.get('clientSecret'),
                  revision: provider.revision,
              };
    return sealRequest(publicKey, provider.key, action, payload);
}

export default function SocialKeys({ access, providers, refresh }) {
    const [task, setTask] = useState(null);
    const [message, setMessage] = useState('');
    const close = useCallback(() => setTask(null), []);

    function start(key, action) {
        setMessage('');
        setTask({ key, action });
    }

    async function saved(label) {
        close();
        setMessage(`${label} 키를 저장했습니다.`);
        try {
            await refresh();
        } catch {
            setMessage('키를 저장했습니다. 로그인 설정을 다시 불러오려면 새로고침하세요.');
        }
    }

    return (
        <section className="social-keys">
            <h3>
                소셜 로그인 키 관리
                <HelpTip label="소셜 로그인 키 관리">
                    조회·저장할 때마다 마스터 비밀번호가 필요합니다. 키 등록과 로그인 사용 여부는
                    별개입니다.
                </HelpTip>
            </h3>
            <p role="status">{message}</p>
            {providers.map((provider) => {
                const { key, label, revision, configured } = provider;
                return (
                    <div className="social-key-row" key={key}>
                        <div className="social-key-heading">
                            <div>
                                <strong>{label}</strong> · {configured ? '등록됨' : '미등록'}
                                <div>
                                    리디렉션 URI <code>{access.callbacks[key]}</code>
                                </div>
                            </div>
                            <div>
                                <button
                                    className="btn"
                                    type="button"
                                    disabled={!configured}
                                    onClick={() => start(key, 'reveal')}
                                >
                                    {label} 키 조회
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => start(key, 'save')}
                                >
                                    {label} 키 {configured ? '수정' : '등록'}
                                </button>
                            </div>
                        </div>
                        {task?.key === key && (
                            <KeyForm
                                key={task.action + revision}
                                provider={provider}
                                action={task.action}
                                publicKey={access.publicKey}
                                close={close}
                                saved={saved}
                            />
                        )}
                    </div>
                );
            })}
        </section>
    );
}

function KeyForm({ provider, action, publicKey, close, saved }) {
    const { key, label } = provider;
    const reveal = action === 'reveal';
    const formRef = useRef(null);
    const pending = useRef(null);
    const timer = useRef(null);
    const [busy, setBusy] = useState(false);
    const [shown, setShown] = useState(false);
    const [error, setError] = useState('');

    // 닫힌 화면으로 늦은 응답이 돌아와도 값을 다시 표시하지 않는다.
    useLayoutEffect(() => {
        const form = formRef.current;
        function clear() {
            pending.current?.abort();
            clearTimeout(timer.current);
            form.reset();
        }
        function dismiss() {
            clear();
            close();
        }
        function onVisibility() {
            if (document.hidden) dismiss();
        }
        window.addEventListener('pagehide', dismiss);
        if (reveal) {
            window.addEventListener('blur', dismiss);
            document.addEventListener('visibilitychange', onVisibility);
        }
        return () => {
            clear();
            window.removeEventListener('pagehide', dismiss);
            window.removeEventListener('blur', dismiss);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [close, reveal]);

    async function submit(data, form) {
        if (busy || shown) return;
        setBusy(true);
        setError('');
        const controller = new AbortController();
        pending.current = controller;
        const { signal } = controller;
        const options = { signal, privateRequest: true };
        const path = '/manager/social-keys/' + key;
        const expiresAt = Date.now() + revealDuration;
        if (reveal) timer.current = setTimeout(close, revealDuration);
        form.reset();
        try {
            const { body, open } = await sealForm(publicKey, provider, action, data);
            if (signal.aborted) return;
            if (reveal) {
                const response = await api('POST', path + '/reveal', body, options);
                if (signal.aborted) return;
                const keys = await open(response);
                if (signal.aborted || document.hidden || Date.now() >= expiresAt) return;
                // 조회한 원문은 이 폼의 읽기 전용 칸에만 잠깐 표시한다.
                form.elements.savedId.value = keys.clientId;
                form.elements.savedSecret.value = keys.clientSecret;
                setShown(true);
            } else {
                await api('PUT', path, body, options);
                if (!signal.aborted) saved(label);
            }
        } catch (err) {
            if (signal.aborted) return;
            clearTimeout(timer.current);
            setError(
                err.status
                    ? err.message
                    : '요청을 처리하지 못했습니다. 연결 상태를 확인하고 다시 입력하세요.',
            );
        } finally {
            if (!signal.aborted) setBusy(false);
        }
    }

    return (
        <div className="social-key-editor">
            <Form ref={formRef} autoComplete="off" method="post" busy={busy} onSubmit={submit}>
                <fieldset disabled={shown} hidden={shown}>
                    {reveal ? (
                        <p>
                            조회한 키는 최대 20초 동안 보입니다. 다른 창이나 탭으로 이동하면 즉시
                            닫힙니다.
                        </p>
                    ) : (
                        <>
                            <p>두 값을 함께 입력하세요. 저장하면 기존 키를 대체합니다.</p>
                            <Field
                                label={label + ' 새 Client ID'}
                                name="clientId"
                                autoComplete="off"
                                required
                            />
                            <Field
                                label={label + ' 새 Client Secret'}
                                name="clientSecret"
                                type="password"
                                autoComplete="off"
                                required
                            />
                        </>
                    )}
                    <Field
                        label={label + ' 마스터 비밀번호'}
                        name="password"
                        type="password"
                        autoComplete="off"
                        required
                    />
                    <button className="btn btn-primary" type="submit">
                        {label} 키 {reveal ? '확인' : '저장'}
                    </button>
                </fieldset>
                {reveal && (
                    <div hidden={!shown}>
                        <p role="status">잠시 후 키가 자동으로 숨겨집니다.</p>
                        <Field label={label + ' Client ID'} name="savedId" readOnly />
                        <Field label={label + ' Client Secret'} name="savedSecret" readOnly />
                    </div>
                )}
            </Form>
            {error && <p role="alert">{error}</p>}
            <button className="btn" type="button" onClick={close}>
                닫기
            </button>
        </div>
    );
}
