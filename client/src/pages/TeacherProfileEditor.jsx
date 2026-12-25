import { useEffect, useRef, useState } from 'react';
import {
    defaultTeacherProfile,
    teacherLimits,
    validateTeacherProfile,
} from '../../../shared/teacher-profile.mjs';
import { api } from '../shared/api';
import { Field } from '../shared/components';
import { useAction, useResource } from '../shared/hooks';
import { BoxPhotoPicker } from '../shared/canvas-editor/ImagePicker';
import useEditingGuard from '../shared/page-editor/useEditingGuard';

const tabs = { intro: '소개 문구', photos: '강사 사진', curriculum: '커리큘럼' };
const introLabels = {
    name: '강사 이름',
    subject: '과목',
    grade: '수강 대상',
    slogan: '소개 문구',
    highlight: '강조할 말 (선택)',
    curriculumTitle: '커리큘럼 제목',
    linkLabel: '외부 링크 문구 (선택)',
    linkUrl: '외부 링크 주소 (https://)',
};
const courseLabels = { title: '과정명', topic: '학습 주제', description: '과정 설명' };

function Fields({ labels, item, update }) {
    return (
        <div className="profile-fields">
            {Object.entries(labels).map(([key, label]) => (
                <Field
                    key={key}
                    name={key}
                    label={label}
                    maxLength={teacherLimits[key]}
                    as={key === 'description' ? 'textarea' : 'input'}
                    value={item[key]}
                    onChange={(event) => update({ [key]: event.target.value })}
                />
            ))}
        </div>
    );
}

// 사진과 과정은 같은 순서로 선택·이동·삭제한다. 원본은 저장 전까지 바뀌지 않는다.
function Collection({ kind, items, change, originals, setUploading }) {
    const [index, setIndex] = useState(0);
    const item = items[index];
    const photos = kind === 'photos';
    const label = photos ? '사진' : '과정';
    function update(patch) {
        change(items.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    }
    function move(direction) {
        const next = items.slice();
        next.splice(index, 1);
        next.splice(index + direction, 0, item);
        change(next);
        setIndex(index + direction);
    }
    function add() {
        change([
            ...items,
            photos ? { image: '', alt: '' } : { title: '', topic: '', description: '' },
        ]);
        setIndex(items.length);
    }
    function remove() {
        if (!window.confirm(index + 1 + '번 ' + label + '을 목록에서 뺄까요?')) return;
        change(items.filter((_, i) => i !== index));
        setIndex(Math.min(index, items.length - 2));
    }
    return (
        <>
            <div className="profile-order">
                <select
                    aria-label={label + ' 선택'}
                    value={index}
                    onChange={(event) => setIndex(Number(event.target.value))}
                >
                    {items.map((row, i) => (
                        <option key={i} value={i}>
                            {i + 1}. {row.alt || row.title || label}
                        </option>
                    ))}
                </select>
                <button type="button" disabled={!index} onClick={() => move(-1)}>
                    앞으로
                </button>
                <button type="button" disabled={index === items.length - 1} onClick={() => move(1)}>
                    뒤로
                </button>
                <button type="button" disabled={items.length === 1} onClick={remove}>
                    삭제
                </button>
                <button type="button" disabled={items.length >= teacherLimits[kind]} onClick={add}>
                    {label} 추가
                </button>
            </div>
            {photos ? (
                <div className="portrait-edit">
                    {item.image ? (
                        <img src={originals[item.image]?.src ?? item.image} alt={item.alt} />
                    ) : (
                        <span>사진을 선택하세요.</span>
                    )}
                    <div>
                        <div className="portrait-presets" role="group" aria-label="기본 사진">
                            {defaultTeacherProfile.photos.map((photo) => (
                                <button
                                    key={photo.image}
                                    type="button"
                                    aria-pressed={photo.image === item.image}
                                    onClick={() => update(photo)}
                                >
                                    <img src={originals[photo.image].src} alt={photo.alt} />
                                </button>
                            ))}
                        </div>
                        <BoxPhotoPicker
                            key={index}
                            image={item.image}
                            onSelect={update}
                            setUploading={setUploading}
                        />
                        <Fields labels={{ alt: '사진 설명' }} item={item} update={update} />
                    </div>
                </div>
            ) : (
                <Fields labels={courseLabels} item={item} update={update} />
            )}
        </>
    );
}

export default function TeacherProfileEditor({ originals, onClose, onSaved }) {
    const dialog = useRef(null);
    const { data, error } = useResource('/pages/teacher-profile/edit');
    const [draft, setDraft] = useState(null);
    const [tab, setTab] = useState('intro');
    const [uploading, setUploading] = useState(false);
    const action = useAction();
    const busy = action.busy || uploading;
    const dirty = useEditingGuard(draft && JSON.stringify(draft) !== data?.content, busy);

    useEffect(() => {
        const modal = dialog.current;
        modal.showModal();
        return () => modal.close();
    }, []);
    useEffect(() => {
        if (data) setDraft(JSON.parse(data.content));
    }, [data]);

    function changeIntro(patch) {
        const next = { ...draft, ...patch };
        // 문구를 통째로 바꿔도 사라진 강조 단어 때문에 저장이 막히지 않는다.
        if (patch.slogan !== undefined && !next.slogan.includes(next.highlight))
            next.highlight = '';
        setDraft(next);
    }

    function cancel() {
        if (
            !busy &&
            (!dirty.current || window.confirm('저장하지 않은 강사 소개 수정을 취소할까요?'))
        )
            onClose();
    }
    function save() {
        action.run(async () => {
            const profile = validateTeacherProfile(draft);
            return api('PUT', '/pages/teacher-profile', {
                slug: data.slug,
                title: data.title,
                status: 'publish',
                revision: data.revision,
                content: JSON.stringify(profile),
            });
        }, onSaved);
    }
    return (
        <dialog
            className="teacher-editor"
            ref={dialog}
            aria-labelledby="profile-edit-title"
            onCancel={(event) => {
                event.preventDefault();
                cancel();
            }}
        >
            <h2 id="profile-edit-title">강사 소개 편집</h2>
            {!draft && !error && <p role="status">강사 소개를 불러오는 중…</p>}
            {draft && (
                <fieldset disabled={busy}>
                    <div className="profile-tabs">
                        {Object.entries(tabs).map(([key, label]) => (
                            <button
                                type="button"
                                key={key}
                                aria-pressed={tab === key}
                                onClick={() => setTab(key)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    {tab === 'intro' ? (
                        <Fields labels={introLabels} item={draft} update={changeIntro} />
                    ) : (
                        <Collection
                            key={tab}
                            kind={tab}
                            items={draft[tab]}
                            change={(items) => setDraft({ ...draft, [tab]: items })}
                            originals={originals}
                            setUploading={setUploading}
                        />
                    )}
                </fieldset>
            )}
            <div className="profile-save">
                <span role="status">{error || action.message}</span>
                <button type="button" disabled={busy} onClick={cancel}>
                    취소
                </button>
                <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!draft || busy}
                    onClick={save}
                >
                    저장
                </button>
            </div>
        </dialog>
    );
}
