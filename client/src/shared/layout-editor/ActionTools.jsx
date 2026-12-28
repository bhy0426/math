import { useEffect, useRef } from 'react';
import { useLayoutConfig } from './useLayoutState';
import { editorCommand, listenEditorSave } from '../editor-keys.mjs';
import useEditingGuard from '../page-editor/useEditingGuard';

export default function ActionTools({
    back,
    button,
    update,
    changed,
    history,
    reset,
    save,
    saving,
    message,
    ready,
    error,
    reload,
}) {
    const { label, initial, slots } = useLayoutConfig();
    const saveButton = useRef(null);
    useEditingGuard(changed, saving);
    useEffect(() => listenEditorSave(saveButton), []);
    useEffect(() => {
        function shortcut(event) {
            const action = editorCommand(event);
            if (saving || !['undo', 'redo'].includes(action)) return;
            event.preventDefault();
            history[action]?.();
        }
        window.addEventListener('keydown', shortcut);
        return () => window.removeEventListener('keydown', shortcut);
    });
    return (
        <div className="home-tools action-tools" role="group" aria-label="관리 버튼 배치">
            <strong>관리 버튼 배치</strong>
            <button type="button" disabled={saving} onClick={back}>
                영역 배치로 돌아가기
            </button>
            {!ready ? (
                <span role="status">
                    {error || '버튼 배치를 불러오는 중…'}{' '}
                    {error && (
                        <button type="button" onClick={reload}>
                            다시 시도
                        </button>
                    )}
                </span>
            ) : (
                <>
                    <span role="status">
                        {message ||
                            (changed ? '저장 전' : button ? '버튼을 끌어 이동' : '버튼 숨김')}
                    </span>
                    <div className="home-tool-group">
                        <button
                            type="button"
                            disabled={!history.undo || saving}
                            onClick={history.undo}
                        >
                            되돌리기
                        </button>
                        <button
                            type="button"
                            disabled={!history.redo || saving}
                            onClick={history.redo}
                        >
                            다시 실행
                        </button>
                    </div>
                    <div className="home-tool-group">
                        {button && (
                            <>
                                <label>
                                    버튼 위치
                                    <select
                                        aria-label="버튼 위치"
                                        disabled={saving}
                                        value={button.slot}
                                        onChange={(e) =>
                                            update({ ...button, slot: e.target.value })
                                        }
                                    >
                                        {Object.entries(slots).map(([slot, title]) => (
                                            <option key={slot} value={slot}>
                                                {title}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                {button.slot !== 'toolbar' && (
                                    <label>
                                        가로
                                        <input
                                            type="range"
                                            aria-label="가로 위치"
                                            min="0"
                                            max="100"
                                            disabled={saving}
                                            value={button.x}
                                            onChange={(e) =>
                                                update({ ...button, x: Number(e.target.value) })
                                            }
                                        />
                                        <output>{button.x}%</output>
                                    </label>
                                )}
                            </>
                        )}
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => update(button ? null : initial.button)}
                        >
                            {label} 버튼 {button ? '삭제' : '추가'}
                        </button>
                    </div>
                    <div className="home-tool-group">
                        <button type="button" disabled={!changed || saving} onClick={reset}>
                            변경 취소
                        </button>
                        <button
                            type="button"
                            disabled={!changed || saving}
                            className="publish-layout"
                            ref={saveButton}
                            onClick={save}
                        >
                            배치 저장
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
