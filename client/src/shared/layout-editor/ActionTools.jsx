import { useEffect, useRef } from 'react';
import { useLayoutConfig } from './useLayoutState';
import { editorCommand, listenEditorSave } from '../editor-keys.mjs';
import useEditingGuard from '../page-editor/useEditingGuard';
import { Choices } from '../canvas-editor/BoxDesign';
import { setOption } from '../../../../shared/site-design.mjs';

const modes = { base: '기본', hover: '마우스 올림', active: '누르는 동안' };
const colors = { color: '글자색', bg: '배경색', borderColor: '테두리색' };

function ButtonStyle({ button, update, preview, setPreview, saving }) {
    const { design } = button;
    const state = preview !== 'base';
    const ink = state ? '#393b46' : '#24252d';
    const values = {
        color: '#ffffff',
        bg: ink,
        borderColor: ink,
        radius: 4,
        ...design,
        ...(state && design?.hover),
        ...(state && design?.[preview]),
    };
    function change(key, value) {
        const next = state
            ? setOption(design, preview, setOption(design?.[preview], key, value))
            : setOption(design, key, value);
        update({ ...button, design: next });
    }
    return (
        <fieldset className="action-format" aria-label="관리 버튼 서식" disabled={saving}>
            <Choices label="버튼 상태" choices={modes} current={preview} choose={setPreview} />
            {Object.entries(colors).map(([key, title]) => (
                <label key={key}>
                    {title}
                    <input
                        type="color"
                        aria-label={'버튼 ' + title}
                        value={values[key]}
                        onChange={(e) => change(key, e.target.value)}
                    />
                </label>
            ))}
            <label>
                모서리
                <input
                    type="range"
                    min={0}
                    max={80}
                    aria-label="버튼 모서리"
                    value={values.radius}
                    onChange={(e) => change('radius', Number(e.target.value))}
                />
                <output>{values.radius}px</output>
            </label>
            {state && (
                <button
                    type="button"
                    disabled={!design?.[preview]}
                    onClick={() => update(setOption(button, 'design', setOption(design, preview)))}
                >
                    이 상태 초기화
                </button>
            )}
            <button
                type="button"
                disabled={!design}
                onClick={() => update(setOption(button, 'design'))}
            >
                버튼 서식 초기화
            </button>
        </fieldset>
    );
}

export default function ActionTools({
    back,
    button,
    preview,
    setPreview,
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
                                <button
                                    type="button"
                                    disabled={saving}
                                    aria-expanded={Boolean(preview)}
                                    onClick={() => setPreview(preview ? null : 'base')}
                                >
                                    버튼 서식
                                </button>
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
                    {button && preview && (
                        <ButtonStyle {...{ button, update, preview, setPreview, saving }} />
                    )}
                </>
            )}
        </div>
    );
}
