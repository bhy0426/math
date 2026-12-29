import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mergeSections } from './layout-document.mjs';
import { useLayoutConfig } from './useLayoutState';
import './region-options.css';

const versions = { mine: '내 수정본', latest: '최신 저장본' };

export default function SaveReview({ review }) {
    const { summary, validate } = useLayoutConfig();
    const dialog = useRef(null);
    const [choices, setChoices] = useState({});
    const { changes, mine, latest, base, resolve } = review;
    const conflicts = changes.filter((c) => !c.side);
    const ready = conflicts.every((c) => choices[c.name]);
    const keepMine = changes.some((c) => (c.side ?? choices[c.name]) === 'mine');
    useEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);

    return createPortal(
        <dialog
            ref={dialog}
            className="region-dialog save-review"
            aria-labelledby="review-title"
            onCancel={() => resolve(null)}
        >
            <div className="region-dialog-head">
                <strong>페이지 편집</strong>
                <span>저장 전 확인</span>
            </div>
            <div className="review-body">
                <h2 id="review-title">편집 중에 새 버전이 저장됐어요</h2>
                <p>
                    {conflicts.length
                        ? '양쪽에서 수정한 항목이에요. 남길 버전을 하나씩 선택하세요.'
                        : '수정한 항목이 달라 두 버전의 변경을 함께 저장할 수 있어요.'}
                </p>
                {conflicts.map(({ name, keys }) => (
                    <fieldset key={name}>
                        <legend>{name}</legend>
                        <div className="review-choices">
                            {Object.entries(versions).map(([side, label]) => (
                                <label key={side}>
                                    <input
                                        type="radio"
                                        name={name}
                                        value={side}
                                        checked={choices[name] === side}
                                        onChange={() => setChoices({ ...choices, [name]: side })}
                                    />
                                    <strong>{label}</strong>
                                    <span>
                                        {keys[0] === 'popups'
                                            ? review[side].popups?.map((p) => p.name).join(' · ') ||
                                              '없음'
                                            : summary(keys[0], review[side], base)}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                ))}
                {changes
                    .filter((c) => c.side)
                    .map(({ name, side }) => (
                        <div className="review-kept" key={name}>
                            <strong>{name}</strong>
                            <span>{versions[side]} 유지</span>
                        </div>
                    ))}
                <small>편집으로 돌아가면 작성 중인 내용은 그대로 남아요.</small>
            </div>
            <div className="region-dialog-foot">
                <button type="button" onClick={() => resolve(null)}>
                    편집으로 돌아가기
                </button>
                <button
                    type="button"
                    disabled={!ready}
                    onClick={() => resolve(mergeSections(latest, mine, changes, choices, validate))}
                >
                    {!conflicts.length
                        ? '함께 저장'
                        : ready && !keepMine
                          ? '최신본 불러오기'
                          : '선택한 내용 저장'}
                </button>
            </div>
        </dialog>,
        document.body,
    );
}
