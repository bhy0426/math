import { useEffect, useRef, useState } from 'react';
import { globalLayout } from '../../../../shared/page-layouts.mjs';
import { maxSideMargin } from '../../../../shared/region-layout.mjs';
import { api } from '../api';
import { layoutPath, layoutRequest } from './layout-document.mjs';
import { setOption } from '../../../../shared/site-design.mjs';

// 이 대화상자는 페이지 배치와 다른 버전을 사용한다. 열린 동안의 변경은 저장 전까지 적용하지 않는다.
export default function SiteMargins({ document, refresh, onClose }) {
    const ref = useRef(null);
    const field = 'margins';
    const title = '공통 여백';
    const initial = document.sections[field];
    const [value, setValue] = useState(initial);
    const [linked, setLinked] = useState(initial?.left === initial?.right);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    function input(edge, next) {
        const n = next === '' ? '' : Number(next);
        setValue(linked ? { left: n, right: n } : { ...value, [edge]: n });
    }
    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
            const sections = setOption(document.sections, field, value);
            const request = layoutRequest(globalLayout, sections, document.revision);
            await api('PUT', layoutPath(globalLayout), request);
            refresh();
            onClose('사이트 ' + title + ' 설정을 저장했습니다.');
        } catch (err) {
            if (err.status === 409) {
                refresh();
                onClose('다른 관리자가 사이트 공통 설정을 변경했습니다. 다시 열어 확인해 주세요.');
            } else setError(err.message);
        } finally {
            setBusy(false);
        }
    }
    return (
        <dialog
            className="site-margins"
            aria-labelledby="site-margins-title"
            ref={ref}
            data-editor-shortcuts=""
            onCancel={(e) => {
                e.preventDefault();
                if (!busy) onClose();
            }}
        >
            <form
                onSubmit={submit}
                onKeyDown={(event) => {
                    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS') {
                        event.preventDefault();
                        if (!event.repeat)
                            event.currentTarget.querySelector('[type="submit"]').click();
                    }
                }}
            >
                <h2 id="site-margins-title">사이트 {title}</h2>
                <p>PC 본문의 기본 여백입니다. 이 페이지에서 따로 지정한 좌우 여백이 우선합니다.</p>
                <fieldset disabled={busy}>
                    <label>
                        <input
                            type="checkbox"
                            checked={value === null}
                            onChange={(e) =>
                                setValue(
                                    e.target.checked ? null : (initial ?? { left: 40, right: 40 }),
                                )
                            }
                        />
                        기존 화면 너비에 맞추기
                    </label>
                    {value && (
                        <>
                            <label>
                                <input
                                    type="checkbox"
                                    checked={linked}
                                    onChange={(e) => {
                                        setLinked(e.target.checked);
                                        if (e.target.checked)
                                            setValue({ ...value, right: value.left });
                                    }}
                                />
                                좌우 함께 조절
                            </label>
                            <div className="margin-fields">
                                {['left', 'right'].map((edge, i) => (
                                    <label key={edge}>
                                        {i ? '오른쪽' : '왼쪽'} (px)
                                        <input
                                            type="number"
                                            required
                                            min={0}
                                            max={maxSideMargin}
                                            value={value[edge]}
                                            onChange={(e) => input(edge, e.target.value)}
                                        />
                                    </label>
                                ))}
                            </div>
                        </>
                    )}
                    {error && <p role="alert">{error}</p>}
                    <footer>
                        <button type="button" className="btn" onClick={() => onClose()}>
                            취소
                        </button>
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={JSON.stringify(initial) === JSON.stringify(value)}
                        >
                            {title} 저장
                        </button>
                    </footer>
                </fieldset>
            </form>
        </dialog>
    );
}
