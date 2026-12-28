import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CanvasView from '../canvas-editor/CanvasView';
import { useLibrary } from '../EditorLibrary';
import { regionOptions } from '../../../../shared/region-options.mjs';
import { categories, templates } from './catalog.mjs';
import './region-templates.css';

const paths = {
    original: 'M3 4h18v16H3zM3 9h18M10 9v11',
    cited: 'M3 5l9-2 9 2v15l-9-2-9 2zM12 3v15',
    event: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM15 6v2m0 3v2m0 3v2',
    teacher: 'M3 20a7 7 0 0 1 14 0M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 9l2 2 3-4',
    plan: 'M3 6l2 2 4-4m3 2h9M3 13l2 2 4-4m3 2h9M3 20l2 2 4-4m3 2h9',
    all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    saved: 'M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5z',
    current: 'M3 3h18v18H3zM3 9h18M11 9v12',
    archived: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    special: 'M3 10h4l13-6v16L7 14H3zM7 10v4l2 6h3l-2-5',
    course: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
    calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h1M12 14h1M16 14h1M8 17h1M12 17h1',
    notice: 'M5 4h16v14a3 3 0 0 1-3 3H5a2 2 0 0 1-2-2V9h2M5 4v14M9 9h8M9 13h8M9 17h5',
    study: 'M3 6h7l2 3h9v11H3zM3 10h18',
    question: 'M3 4h18v13H10l-6 4v-4H3zM8 11h.1M12 11h.1M16 11h.1',
    add: 'M12 4v16M4 12h16',
    close: 'M5 5l14 14M19 5 5 19',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
    expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
    back: 'M4 12h16M11 5l-7 7 7 7',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
};

function Icon({ name }) {
    return (
        <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            strokeLinecap="round"
        >
            <path d={paths[name]} />
        </svg>
    );
}

function Sample({ entry }) {
    return (
        <div className="rt-sample" aria-hidden="true" data-frame={entry.frame}>
            <CanvasView boxes={entry.boxes} preview />
        </div>
    );
}

// 스크롤 위치에 가까운 캔버스만 그린다. 검색과 키보드 이동에는 전체 목록을 쓴다.
function Thumbnail({ entry }) {
    const ref = useRef(null);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const node = ref.current;
        const observer = new IntersectionObserver(([item]) => setVisible(item.isIntersecting), {
            root: node.closest('.rt-list'),
            rootMargin: '260px 0px',
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    return (
        <div ref={ref} className="rt-thumbnail">
            {visible && <Sample entry={entry} />}
        </div>
    );
}

const Tile = memo(function Tile({ entry, choose, index, lastTile, setDetail }) {
    const title = entry.collection ? entry.collection + ' · ' + entry.name : entry.name;
    return (
        <article className="rt-tile">
            <Thumbnail entry={entry} />
            <div className="rt-legend">
                <button
                    type="button"
                    className="rt-choose"
                    title={title}
                    aria-label={title + ' 사용'}
                    onClick={() => choose(entry)}
                >
                    {title}
                </button>
                <button
                    type="button"
                    className="rt-expand"
                    title="크게 보기"
                    aria-label={title + ' 크게 보기'}
                    onClick={(e) => {
                        lastTile.current = e.currentTarget;
                        setDetail(index);
                    }}
                >
                    <Icon name="expand" />
                </button>
            </div>
        </article>
    );
});

const cited = templates.filter((t) => t.reference);
const original = templates.filter((t) => !t.reference);
const groups = Object.fromEntries(
    Object.keys(categories).map((key) => [key, templates.filter((t) => t.category === key)]),
);

// 보관해 둔 페이지에서 자유 영역만 꺼낸다. 기존 배치와 다른 영역은 그대로 둔다.
function archivedRegions(layouts = []) {
    return layouts.flatMap(({ name, layout }) =>
        layout
            .filter((item) => item.boxes)
            .map((item) => ({
                collection: name,
                options: regionOptions(item),
                name: item.label || '자유 영역 ' + item.id.slice('custom-'.length),
                boxes: item.boxes,
                frame: item.frame,
            })),
    );
}

function matchesQuery(entry, query) {
    const terms = [
        entry.name,
        entry.collection,
        entry.reference?.title,
        entry.reference?.note,
        categories[entry.category],
        ...entry.boxes.map((box) => box.text ?? box.alt),
    ];
    return terms.join(' ').toLowerCase().includes(query);
}

// 페이지 데이터와 좌표는 호출한 쪽에서 처리한다. 선택 창은 상자 묶음만 돌려준다.
export default function RegionTemplates({ archive, regions = [], onSelect, onClose }) {
    const modal = useRef(null);
    const list = useRef(null);
    const lastTile = useRef(null);
    const [tab, setTab] = useState('all');
    const [query, setQuery] = useState('');
    const [detail, setDetail] = useState(null);
    const { library, message, reload } = useLibrary(archive);
    const archived = archivedRegions(library?.layouts);
    const tabs = {
        all: '전체 템플릿',
        cited: '공개 시안 참고',
        original: '기존 템플릿',
        ...categories,
        current: '현재 페이지',
        saved: '저장한 프레임',
        ...(archived.length > 0 && { archived: '보관한 배치' }),
    };
    const entries = {
        all: templates,
        cited,
        original,
        ...groups,
        current: regions,
        saved: library?.frames ?? [],
        archived,
    };
    const term = query.trim().toLowerCase();
    const matches = term ? entries[tab].filter((entry) => matchesQuery(entry, term)) : entries[tab];
    const shown = matches[detail];
    useEffect(() => {
        const dialog = modal.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    function changeTab(key) {
        setTab(key);
        setQuery('');
        list.current.scrollTop = 0;
    }
    function goBack() {
        if (!shown) return onClose();
        setDetail(null);
        requestAnimationFrame(() => lastTile.current?.focus({ preventScroll: true }));
    }
    function step(n) {
        setDetail((detail + n + matches.length) % matches.length);
    }
    function navItem(key) {
        const count = key === 'saved' && !library ? '' : entries[key].length;
        return (
            <button
                key={key}
                type="button"
                onClick={() => changeTab(key)}
                aria-pressed={tab === key}
            >
                <Icon name={key} />
                {tabs[key]}
                <span>{count}</span>
            </button>
        );
    }
    return createPortal(
        <dialog
            ref={modal}
            className="region-templates"
            aria-labelledby="rt-title"
            onCancel={(e) => {
                e.preventDefault();
                goBack();
            }}
            onClick={(e) => {
                if (e.target === modal.current) goBack();
            }}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (shown && e.key === 'ArrowRight') step(1);
                if (shown && e.key === 'ArrowLeft') step(-1);
            }}
        >
            <div className="rt-shell">
                <div className="rt-bar">
                    <Icon name="current" />
                    <h2 id="rt-title">영역 추가</h2>
                    <span>프레임 템플릿</span>
                    <button type="button" aria-label="영역 추가 닫기" onClick={onClose}>
                        <Icon name="close" />
                    </button>
                </div>
                <div className="rt-body" hidden={!!shown}>
                    <div className="rt-nav">
                        <button
                            type="button"
                            className="rt-blank"
                            onClick={() => onSelect({ boxes: [] })}
                        >
                            <Icon name="add" />빈 영역으로 시작
                        </button>
                        <select
                            className="rt-select"
                            aria-label="템플릿 분류"
                            value={tab}
                            onChange={(e) => changeTab(e.target.value)}
                        >
                            {Object.entries(tabs).map(([key, label]) => (
                                <option key={key} value={key}>
                                    {label} ({entries[key].length})
                                </option>
                            ))}
                        </select>
                        <div className="rt-tabs" role="group" aria-label="템플릿 분류">
                            {navItem('all')}
                            {navItem('cited')}
                            {navItem('original')}
                            <strong>용도별</strong>
                            {Object.keys(categories).map(navItem)}
                            <strong>내 영역</strong>
                            {navItem('current')}
                            {navItem('saved')}
                            {archived.length > 0 && navItem('archived')}
                        </div>
                    </div>
                    <div className="rt-collection">
                        <div className="rt-tools">
                            <h3>
                                {tabs[tab]} <small>{matches.length}</small>
                            </h3>
                            <label>
                                <Icon name="search" />
                                <input
                                    type="search"
                                    aria-label="템플릿 검색"
                                    placeholder="이름이나 문구 검색"
                                    value={query}
                                    onChange={(e) => {
                                        setQuery(e.target.value);
                                        list.current.scrollTop = 0;
                                    }}
                                />
                            </label>
                        </div>
                        <div className="rt-list" ref={list}>
                            {matches.map((entry, index) => (
                                <Tile
                                    key={tab + index + entry.name}
                                    entry={entry}
                                    choose={onSelect}
                                    index={index}
                                    lastTile={lastTile}
                                    setDetail={setDetail}
                                />
                            ))}
                            {!matches.length && (
                                <div className="rt-empty" role="status">
                                    {tab === 'saved' && !library ? (
                                        message ? (
                                            <>
                                                {message}{' '}
                                                <button type="button" onClick={reload}>
                                                    다시 시도
                                                </button>
                                            </>
                                        ) : (
                                            '프레임을 불러오는 중…'
                                        )
                                    ) : query ? (
                                        '검색 결과가 없습니다.'
                                    ) : tab === 'saved' ? (
                                        '영역 편집에서 프레임 보관함에 저장한 글과 사진이 여기에 표시됩니다.'
                                    ) : (
                                        '이 페이지에 만든 자유 영역이 여기에 표시됩니다.'
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="rt-note">
                            확대하면 참고 디자인과 배치 설명을 볼 수 있어요. 강사명과 일정은
                            예시입니다.
                        </div>
                    </div>
                </div>
                {shown && (
                    <div className="rt-detail">
                        <div className="rt-controls">
                            <button type="button" onClick={goBack} autoFocus>
                                <Icon name="back" />
                                목록으로
                            </button>
                            <strong>{shown.name}</strong>
                            <span>
                                {detail + 1} / {matches.length}
                            </span>
                            <button
                                type="button"
                                aria-label="이전 템플릿"
                                disabled={matches.length === 1}
                                onClick={() => step(-1)}
                            >
                                <Icon name="left" />
                            </button>
                            <button
                                type="button"
                                aria-label="다음 템플릿"
                                disabled={matches.length === 1}
                                onClick={() => step(1)}
                            >
                                <Icon name="right" />
                            </button>
                        </div>
                        <div className="rt-zoom">
                            <div className="rt-preview">
                                <Sample entry={shown} />
                                {shown.reference && (
                                    <div className="rt-source">
                                        <a
                                            href={shown.reference.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            참고 디자인 · {shown.reference.title}
                                        </a>
                                        <span>{shown.reference.note}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="rt-confirm">
                            <span>
                                글상자 {shown.boxes.filter((box) => box.kind === 'text').length}개 ·
                                그림 및 도형{' '}
                                {shown.boxes.filter((box) => box.kind === 'image').length}개
                            </span>
                            <button type="button" onClick={() => onSelect(shown)}>
                                이 템플릿 사용
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </dialog>,
        document.body,
    );
}
