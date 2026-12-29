import { lazy, Suspense, useState } from 'react';
import { GalleryActions, useGalleryScope, activationProps } from '../canvas-editor/GalleryActions';
import CanvasView, { Underlay } from '../canvas-editor/CanvasView';
import useRegionParts from '../canvas-editor/useRegionParts';
import { useLayoutConfig } from './useLayoutState';
import './region-surface.css';
import './list-style.css';

const RegionEditor = lazy(() => import('./RegionEditor'));

function blockPreview(event) {
    if (
        event.target.closest('[data-condition-source]') &&
        ['click', 'keydown'].includes(event.type)
    )
        return;
    if (event.target.closest('[data-gallery-step]:not([data-own-click]),[data-preview-slide]'))
        return;
    if (
        event.currentTarget.parentElement.hasAttribute('data-area-action') &&
        !event.target.closest(
            'button, a, input, textarea, form, details, [data-own-click], [role=link]',
        )
    )
        return;
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
}

// 실제 목록에만 서식을 전달하고 편집 도구와 다른 영역에는 적용하지 않는다.
function listProps(value) {
    if (!value) return {};
    const { design, hidden, ...values } = value;
    return {
        'data-list-style': design || 'default',
        'data-list-hide': hidden?.join(' '),
        'data-list-options': Object.keys(values).join(' '),
        style: Object.fromEntries(
            Object.entries(values).map(([key, val]) => [
                '--list-' + key,
                typeof val === 'number' && key !== 'columns' ? val + 'px' : val,
            ]),
        ),
    };
}

// 배너와 자유 영역은 자체 캔버스가 있다. 그 외에는 실제 화면을 유지한 채 편집 도구만 올린다.
export default function RegionSurface({
    editor: Editor = RegionEditor,
    originalLabel,
    className = '',
    children,
    ...props
}) {
    const {
        item,
        editing,
        active,
        opened,
        current,
        onClose,
        regionPreview,
        setRegionPreview,
        extent,
    } = props;
    const { regionName } = useLayoutConfig();
    const [original, setOriginal] = useState(false);
    const [root, setRoot] = useState(null);
    const [target, setTarget] = useState(null);
    const [inspect, setInspect] = useState(null);
    const background = item.background;
    const source = item.source ?? item.id;
    const gallery = useGalleryScope(source, item.boxes ?? item.canvas?.boxes);
    const banner = source === 'banners';
    const builtIn = !banner && !item.boxes;
    const canvas = item.canvas;
    const placement = canvas?.placement ?? 'overlay';
    const layered = placement === 'overlay' && !original && canvas?.boxes?.some((b) => b.layer);
    const overlay = placement === 'overlay';
    const working = active && !original;
    const inline = builtIn && working;
    const editingSurface = inline && opened;
    const previewGuard = inline && !opened ? blockPreview : undefined;
    const bases = useRegionParts(
        root,
        source,
        editingSurface && overlay,
        !original && canvas?.parts,
        editingSurface ? inspect : null,
        gallery,
        !original && overlay ? canvas?.boxes : undefined,
        !!previewGuard,
    );
    function close(result) {
        setInspect(null);
        setOriginal(false);
        onClose(result);
    }
    const editor = working && (
        <Suspense fallback={<p role="status">편집 도구를 불러오는 중…</p>}>
            <Editor
                {...props}
                area={source}
                original={current.sections}
                label={regionName(item)}
                originalLabel={originalLabel}
                onOriginal={() => setOriginal(true)}
                previewSlide={regionPreview}
                setPreviewSlide={setRegionPreview}
                native={builtIn ? { bases, target, setInspect } : null}
                onClose={close}
            />
        </Suspense>
    );
    return (
        <GalleryActions.Provider value={gallery}>
            <div
                {...(((!editing && !props.placingButtons) ||
                    (item.activation?.action && (props.preview || (active && !opened)))) &&
                    activationProps(item.activation, gallery, regionName(item)))}
                ref={setRoot}
                className={'region-body ' + className}
                data-frame={item.frame}
                data-paper={background || layered ? '' : undefined}
                data-wallpaper={layered || background?.image !== undefined ? '' : undefined}
                data-composition={builtIn && !original && !overlay ? placement : undefined}
                data-inline={editingSurface || undefined}
                style={{
                    ...(background && {
                        '--region-color': background.color,
                        backgroundColor: background.color,
                        backgroundImage: background.image
                            ? 'url("' + encodeURI(background.image) + '")'
                            : undefined,
                        backgroundSize: background.fit ?? 'cover',
                        backgroundPosition:
                            (background.x ?? 50) + '% ' + (background.y ?? 50) + '%',
                        backgroundRepeat: 'no-repeat',
                    }),
                    ...(inline &&
                        extent?.width && {
                            width: extent.width,
                            maxWidth: '100%',
                            marginInline: 'auto',
                            ...(item.fixed || item.ratio
                                ? { height: extent.height, overflow: 'hidden' }
                                : {}),
                        }),
                }}
            >
                {layered && (
                    <Underlay boxes={canvas.boxes} editing={editingSurface} preview={editing} />
                )}
                {!opened && item.boxes && <CanvasView boxes={item.boxes} preview={editing} />}
                {builtIn && !original && (editingSurface || canvas?.boxes.length > 0) && (
                    <div className={'region-art' + (overlay ? ' on-page' : '')} ref={setTarget}>
                        {!editingSurface && (
                            <CanvasView
                                compact={!overlay}
                                overlay={overlay}
                                joined={overlay}
                                boxes={canvas.boxes}
                                preview={editing || props.placingButtons}
                            />
                        )}
                    </div>
                )}
                {!item.boxes &&
                    (banner ? (
                        !opened && children({ active, onClose: close })
                    ) : (
                        <div
                            className="region-native"
                            inert={editing && !original && (!inline || opened)}
                            onClickCapture={previewGuard}
                            onAuxClickCapture={previewGuard}
                            onKeyDownCapture={previewGuard}
                            onBeforeInputCapture={previewGuard}
                            onSubmitCapture={previewGuard}
                            {...listProps(item.listStyle)}
                        >
                            {children({
                                active: original,
                                replace: !original && placement === 'replace',
                                onClose: close,
                            })}
                        </div>
                    ))}
                {!builtIn && editor}
            </div>
            {inline && <div className="region-body region-commands">{editor}</div>}
        </GalleryActions.Provider>
    );
}
