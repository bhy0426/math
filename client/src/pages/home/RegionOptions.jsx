import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    audiences,
    regionTags,
    scrollModes,
    entranceEffects,
} from '../../../../shared/region-options.mjs';
import { useResource } from '../../shared/hooks';
import GroupPicker from '../../shared/GroupPicker';
import { regionName } from './regions.mjs';
import './region-options.css';

const tabs = ['표시 대상', '시맨틱 태그', '동작 효과'];
const labels = {
    all: '모든 방문자',
    members: '로그인 회원',
    groups: '선택한 그룹',
    div: '기본 영역',
    header: '머리말',
    nav: '탐색 메뉴',
    section: '주제별 구역',
    article: '독립된 글',
    aside: '보조 정보',
    footer: '꼬리말',
    flow: '본문과 함께 이동',
    pin: '상단에 고정',
    reveal: '올릴 때 다시 표시',
    none: '없음',
    fade: '서서히',
    rise: '아래에서',
    slide: '왼쪽에서',
    zoom: '확대',
    wipe: '펼치기',
};

function Choices({ label, options, value, select, tags }) {
    return (
        <fieldset className="region-choices">
            <legend>{label}</legend>
            <div>
                {options.map((key) => (
                    <button
                        type="button"
                        key={key}
                        aria-pressed={value === key}
                        onClick={() => select(key)}
                    >
                        {tags && <code>{'<' + key + '>'}</code>}
                        {labels[key]}
                    </button>
                ))}
            </div>
        </fieldset>
    );
}

function GroupTargets({ ids, select, resource }) {
    const { data, error, reload } = resource;
    if (error)
        return (
            <p role="alert">
                {error} <button onClick={reload}>다시 시도</button>
            </p>
        );
    if (!data) return <p role="status">회원 그룹을 불러오는 중…</p>;
    return (
        <>
            <GroupPicker groups={data.groups} label="표시할 그룹" value={ids} onChange={select} />
            <p>
                선택한 그룹 중 한 곳에라도 속한 회원에게 표시합니다. 그룹은 학원 관리에서 만들 수
                있습니다.
            </p>
        </>
    );
}

function MotionOptions({ draft, patch, header, setHeader }) {
    const { scroll = 'flow', gap = 0, effect = 'none', duration = 500 } = draft;
    const [replay, setReplay] = useState(0);
    return (
        <>
            <Choices
                label="선택 영역 스크롤"
                options={scrollModes}
                value={scroll}
                select={(scroll) => patch({ scroll })}
            />
            {scroll !== 'flow' && (
                <label className="motion-slider">
                    상단 간격
                    <input
                        type="range"
                        min="0"
                        max="240"
                        step="4"
                        value={gap}
                        onChange={(e) => patch({ gap: e.target.valueAsNumber })}
                    />
                    <output>{gap}px</output>
                </label>
            )}
            <p>
                영역이 화면 상단에 닿으면 고정됩니다. ‘올릴 때 다시 표시’는 아래로 읽을 때 숨고 위로
                스크롤하면 나타납니다.
            </p>
            <Choices
                label="화면에 들어올 때"
                options={entranceEffects}
                value={effect}
                select={(effect) => patch({ effect })}
            />
            {effect !== 'none' && (
                <>
                    <label className="motion-slider">
                        재생 시간
                        <input
                            type="range"
                            min="150"
                            max="2000"
                            step="50"
                            value={duration}
                            onChange={(e) => patch({ duration: e.target.valueAsNumber })}
                        />
                        <output>{(duration / 1000).toFixed(2)}초</output>
                    </label>
                    <div className="motion-sample">
                        <div
                            key={[effect, duration, replay].join('-')}
                            data-effect={effect}
                            data-entered=""
                            style={{ '--entry-time': duration + 'ms' }}
                        >
                            <div className="motion-tile">
                                Aa <span />
                            </div>
                        </div>
                        <button type="button" onClick={() => setReplay(replay + 1)}>
                            효과 다시 보기
                        </button>
                    </div>
                </>
            )}
            <hr />
            <Choices
                label="메인 페이지 상단 메뉴 · 공통 설정"
                options={scrollModes}
                value={header ?? 'flow'}
                select={setHeader}
            />
            <p>
                로고와 로그인 메뉴가 있는 상단 전체에 적용됩니다. 실제 움직임은 미리보기에서
                확인하세요.
            </p>
        </>
    );
}

// 변경을 한 번에 기록한다. 취소하면 편집 이력에 남기지 않는다.
function SettingsDialog({ item, headerScroll, initial, apply, close }) {
    const dialog = useRef(null);
    const [tab, setTab] = useState(initial);
    const [draft, setDraft] = useState(item);
    const [header, setHeader] = useState(headerScroll);
    const audience = draft.audience ?? 'all';
    const groups = useResource(audience === 'groups' ? '/manager/groups' : null);
    const invalid =
        audience === 'groups' &&
        (!draft.groupIds?.length ||
            !groups.data ||
            draft.groupIds.some((id) => !groups.data.groups.some((g) => g.id === id)));
    const patch = (values) => setDraft((prev) => ({ ...prev, ...values }));
    useEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);
    function submit() {
        const next = { ...draft };
        if (audience !== 'groups') delete next.groupIds;
        if (next.scroll === 'flow') delete next.gap;
        if (next.effect === 'none') delete next.duration;
        if (JSON.stringify(next) !== JSON.stringify(item) || header !== headerScroll)
            apply(next, header);
        close();
    }
    return createPortal(
        <dialog ref={dialog} className="region-dialog" aria-label="영역 설정" onCancel={close}>
            <div className="region-dialog-head">
                <strong>영역 설정</strong>
                <span>{regionName(item)}</span>
                <button type="button" aria-label="설정 닫기" onClick={close}>
                    ×
                </button>
            </div>
            <div className="region-dialog-tabs">
                {tabs.map((name, i) => (
                    <button
                        type="button"
                        key={name}
                        aria-pressed={tab === i}
                        onClick={() => setTab(i)}
                    >
                        {name}
                    </button>
                ))}
            </div>
            <div className="region-dialog-body" key={tab}>
                {tab === 0 && (
                    <>
                        <Choices
                            label="이 영역을 볼 수 있는 사람"
                            options={audiences}
                            value={audience}
                            select={(audience) => patch({ audience })}
                        />
                        {audience === 'groups' && (
                            <GroupTargets
                                resource={groups}
                                ids={draft.groupIds ?? []}
                                select={(groupIds) => patch({ groupIds })}
                            />
                        )}
                        <p>
                            원장은 편집을 위해 모든 영역을 볼 수 있습니다. 영역 표시와 강의 시청
                            권한은 따로 관리됩니다.
                        </p>
                        {(item.source ?? item.id) === 'courses' && (
                            <p>
                                전체 공개 시 방문자에게는 공개 강좌의 제목, 강사, 소개만 보입니다.
                            </p>
                        )}
                        {(item.source ?? item.id) === 'boards' && (
                            <p>전체 공개 시에도 공지 내용은 로그인 후에만 볼 수 있습니다.</p>
                        )}
                    </>
                )}
                {tab === 1 && (
                    <>
                        <Choices
                            label="HTML에서 이 영역의 역할"
                            tags
                            options={regionTags}
                            value={draft.tag ?? 'div'}
                            select={(tag) => patch({ tag })}
                        />
                        <p>
                            페이지 안에서 이 영역을 감싸는 HTML 태그를 바꿉니다. 위치와 스크롤은
                            별도로 설정합니다.
                        </p>
                        <div className="region-tag-sample">
                            <code>{'<' + (draft.tag ?? 'div') + '>'}</code> {regionName(item)}{' '}
                            <code>{'</' + (draft.tag ?? 'div') + '>'}</code>
                        </div>
                    </>
                )}
                {tab === 2 && (
                    <MotionOptions
                        draft={draft}
                        patch={patch}
                        header={header}
                        setHeader={setHeader}
                    />
                )}
            </div>
            <div className="region-dialog-foot">
                <small role="status">
                    {invalid ? '표시할 그룹을 확인해 주세요.' : '적용한 뒤 배치를 저장하세요.'}
                </small>
                <button type="button" onClick={close}>
                    취소
                </button>
                <button type="button" disabled={invalid} onClick={submit}>
                    적용
                </button>
            </div>
        </dialog>,
        document.body,
    );
}

export default function RegionOptions(props) {
    const [initial, open] = useState(null);
    return (
        <div className="home-tool-group region-options" role="group" aria-label="영역별 설정">
            {tabs.map((name, i) => (
                <button type="button" key={name} aria-haspopup="dialog" onClick={() => open(i)}>
                    {i === 0 ? '영역 설정' : name}
                </button>
            ))}
            {initial !== null && (
                <SettingsDialog {...props} initial={initial} close={() => open(null)} />
            )}
        </div>
    );
}
