import { editorCommand } from '../editor-keys.mjs';
import { useEffect, useRef, useState } from 'react';
import { studyDefaults, blockDefaults } from '../../../../shared/site-objects.mjs';
import { setOption } from '../../../../shared/site-design.mjs';
import { headerStyle } from '../site-design';
import { IntroMenu, SiteSurface, BrandRow, FooterRow, StudyMenu } from '../SharedObjects';
import { SurfaceCanvas } from './SurfaceCanvas';
import CanvasStudio from '../canvas-editor/CanvasStudio';
import CanvasView from '../canvas-editor/CanvasView';
import { textBox } from '../canvas-editor/presets.mjs';
import { ColorField } from '../DesignFields';
import HeaderSettings from './HeaderSettings';
import { NavigationOptions, PlacementOptions } from './GlobalOptions';
import './global-editor.css';

const names = {
    brand: '헤더',
    dropdown: '소개 드롭다운',
    footer: '푸터',
    study: '학습 메뉴',
    blocks: '공유 객체',
};
function SurfaceEditor({ pos, kind, draft, item, change, preview, busy, setUploading }) {
    const [open, setOpen] = useState(false);
    const header = draft.header;
    const studio = { title: names[kind], busy, setUploading };
    if (kind === 'blocks')
        return preview ? (
            <div
                style={{
                    backgroundColor: item.background,
                    width: pos.width + '%',
                    marginLeft: pos.x + '%',
                    marginTop: pos.top,
                }}
            >
                <CanvasView boxes={item.boxes} preview />
            </div>
        ) : (
            <CanvasStudio {...studio} boxes={item.boxes} onChange={(boxes) => change({ boxes })} />
        );
    const edit = (props) => <SurfaceCanvas {...props} {...{ studio, item, change }} />;
    return (
        <SiteSurface value={item} editor={preview ? null : edit}>
            {kind === 'brand' ? (
                <div
                    className="site-header"
                    style={headerStyle(header)}
                    data-designed={header ? '' : undefined}
                >
                    <BrandRow
                        header={header}
                        menu={draft.objects?.menu}
                        dropdown={draft.objects?.dropdown}
                        preview
                        menuOpen={open || !preview}
                        setMenuOpen={setOpen}
                    />
                </div>
            ) : kind === 'dropdown' ? (
                <div className="site-header">
                    <div className="site-nav">
                        <div
                            className="menu-dropdown-panel"
                            style={{ backgroundColor: item.background }}
                        >
                            <IntroMenu menu={draft.objects?.menu} header={header} />
                        </div>
                    </div>
                </div>
            ) : kind === 'footer' ? (
                <footer className="site-footer" style={{ backgroundColor: item.background }}>
                    <FooterRow />
                </footer>
            ) : (
                <aside
                    className="site-sidebar"
                    style={{ width: pos.width, backgroundColor: item.background }}
                >
                    <StudyMenu />
                </aside>
            )}
        </SiteSurface>
    );
}

export default function GlobalEditor({ base, close, apply, initial, screen }) {
    const ref = useRef(null);

    const [draft, setDraft] = useState(base.sections);
    const [kind, setKind] = useState(initial.kind);
    const [current, pick] = useState(initial.id || '');
    const [preview, setPreview] = useState(false);
    const [uploading, setUploading] = useState(false);
    const objects = draft.objects ?? {},
        blocks = objects.blocks ?? [];
    const custom = kind === 'blocks',
        study = kind === 'study';
    const item = custom
        ? (blocks.find((b) => b.id === current) ?? blocks[0])
        : (objects[kind] ?? (study ? studyDefaults : {}));
    const [picked, select] = useState(initial.id ? screen : '');
    const raw = item?.pages?.includes(picked)
        ? (item.positions?.[picked] ?? item.place)
        : item?.place;
    const pos =
        raw?.slot === 'free'
            ? study
                ? {
                      ...studyDefaults.place,
                      width: Math.round((raw.width * document.documentElement.clientWidth) / 10000),
                  }
                : { ...blockDefaults.place, width: raw.width / 100, x: raw.x / 100 }
            : raw;
    const dirty = JSON.stringify(base.sections) !== JSON.stringify(draft);
    const locked = uploading;
    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    function cancel() {
        if (!locked && (!dirty || confirm('저장하지 않은 전역 변경사항을 버릴까요?'))) close();
    }
    function put(key, value) {
        setDraft({ ...draft, objects: setOption(objects, key, value) ?? {} });
    }
    function change(patch) {
        const next = { ...item, ...patch };
        for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
        if (custom)
            put(
                'blocks',
                blocks.map((b) => (b === item ? next : b)),
            );
        else put(kind, next);
    }
    function add() {
        const id = 'block-' + crypto.randomUUID();
        const name = '공유 객체 ' + (blocks.length + 1);
        put('blocks', [
            ...blocks,
            {
                ...blockDefaults,
                pages: [screen || 'home'],
                id,
                name,
                boxes: [textBox(name, 80, 150, 960, 100, 54)],
            },
        ]);
        select('');
        pick(id);
    }
    function reset() {
        if (
            !confirm(
                custom
                    ? '선택한 객체를 모든 페이지에서 삭제할까요?'
                    : names[kind] + ' 설정을 초기화할까요?',
            )
        )
            return;
        if (custom)
            put(
                'blocks',
                blocks.filter((b) => b !== item),
            );
        else if (kind === 'brand')
            setDraft({
                ...setOption(draft, 'header'),
                objects: setOption(setOption(objects, 'brand'), 'menu') ?? {},
            });
        else put(kind, undefined);
    }
    function save() {
        if (!locked && dirty) apply(draft, custom ? item?.id : kind);
    }
    return (
        <dialog
            className="global-editor"
            aria-label="전역 페이지 편집"
            data-editor-shortcuts=""
            ref={ref}
            onCancel={(e) => {
                e.preventDefault();
                cancel();
            }}
            onKeyDown={(e) => {
                if (editorCommand(e) === 'save') {
                    e.preventDefault();
                    if (!e.repeat) save();
                }
            }}
        >
            <div className="global-head">
                <strong>전역 페이지 편집</strong>
                <div className="global-tabs">
                    {Object.entries(names).map(([id, name]) => (
                        <button
                            key={id}
                            disabled={locked}
                            aria-pressed={kind === id}
                            onClick={() => {
                                select('');
                                setKind(id);
                                setPreview(false);
                            }}
                        >
                            {name}
                        </button>
                    ))}
                </div>
                <div className="global-row">
                    <button disabled={locked || !item} onClick={() => setPreview(!preview)}>
                        {preview ? '편집으로' : '미리보기'}
                    </button>
                    <button disabled={locked} onClick={cancel}>
                        닫기
                    </button>
                    <button className="save-global" disabled={locked || !dirty} onClick={save}>
                        배치에 적용
                    </button>
                </div>
            </div>
            <div className="global-body" key={kind}>
                {!preview && (
                    <fieldset className="global-config" disabled={locked}>
                        <div className="global-row">
                            {custom && (
                                <>
                                    {item && (
                                        <>
                                            <select
                                                aria-label="공유 객체 선택"
                                                value={item.id}
                                                onChange={(e) => {
                                                    select('');
                                                    pick(e.target.value);
                                                }}
                                            >
                                                {blocks.map((b) => (
                                                    <option key={b.id} value={b.id}>
                                                        {b.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <input
                                                aria-label="공유 객체 이름"
                                                maxLength="30"
                                                value={item.name}
                                                onChange={(e) => change({ name: e.target.value })}
                                            />
                                        </>
                                    )}
                                    <button disabled={blocks.length >= 8} onClick={add}>
                                        + 공유 객체 추가
                                    </button>
                                </>
                            )}
                            {item && kind !== 'brand' && (
                                <ColorField
                                    label="배경"
                                    value={item.background}
                                    fallback={study ? '#f8f7f5' : '#ffffff'}
                                    onChange={(background) => change({ background })}
                                />
                            )}
                            {item && (
                                <button className="global-reset" onClick={reset}>
                                    {custom ? '공유 객체 삭제' : names[kind] + ' 초기화'}
                                </button>
                            )}
                        </div>
                        {kind === 'brand' && (
                            <>
                                <details>
                                    <summary>메뉴 순서 · 소개 드롭다운</summary>
                                    <NavigationOptions
                                        value={objects.menu}
                                        change={(menu) => put('menu', menu)}
                                    />
                                </details>
                                <details className="site-design-dialog">
                                    <summary>상단 바 · 메뉴별 서식</summary>
                                    <HeaderSettings
                                        value={draft.header}
                                        onChange={(val) =>
                                            setDraft(setOption(draft, 'header', val))
                                        }
                                    />
                                </details>
                            </>
                        )}
                        {(study || custom) && item && (
                            <PlacementOptions
                                picked={picked}
                                select={select}
                                key={item.id ?? kind}
                                item={item}
                                study={study}
                                change={change}
                            />
                        )}
                    </fieldset>
                )}
                {item ? (
                    <div
                        style={{
                            '--study-size': pos?.width + 'px',
                            '--shared-fill': item.background,
                            '--study-space': (pos?.top ?? 0) + 'px',
                        }}
                        data-preview={preview || undefined}
                        data-position={pos?.slot}
                        className={'global-stage global-' + kind}
                        onClickCapture={(e) => {
                            if (e.target.closest('a,[role=link]')) {
                                e.preventDefault();
                                e.stopPropagation();
                            }
                        }}
                    >
                        <SurfaceEditor
                            pos={pos}
                            key={item.id ?? kind}
                            {...{ kind, draft, item, change, preview, busy: locked, setUploading }}
                        />
                    </div>
                ) : (
                    <p className="global-empty">
                        공유 객체를 추가하고 같은 내용을 표시할 페이지를 선택하세요.
                    </p>
                )}
            </div>
        </dialog>
    );
}
