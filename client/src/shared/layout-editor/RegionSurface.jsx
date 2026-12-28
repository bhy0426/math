import { lazy, Suspense, useState } from 'react';
import CanvasView from '../canvas-editor/CanvasView';
import { useLayoutConfig } from './useLayoutState';
import './region-surface.css';

const RegionEditor = lazy(() => import('./RegionEditor'));

// 기능을 담당하는 React 트리는 편집 중에도 유지한다. 그 위에 올리는 글과 사진만 배치 문서에 저장한다.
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
        preset,
    } = props;
    const { regionName } = useLayoutConfig();
    const [original, setOriginal] = useState(false);
    const source = item.source ?? item.id;
    const banner = source === 'banners';
    const canvas = item.canvas ?? (active ? preset : null);
    const placement = canvas?.boxes.length ? canvas.placement : null;
    const show = !opened && placement;
    const showSource =
        opened && !original && !item.boxes && !banner && canvas?.placement !== 'replace';
    function close(result) {
        setOriginal(false);
        onClose(result);
    }
    return (
        <div
            className={'region-body ' + className}
            data-frame={item.frame}
            data-composition={show || undefined}
        >
            {!opened && item.boxes && <CanvasView boxes={item.boxes} preview={editing} />}
            {show && (
                <div className="region-art">
                    <CanvasView
                        compact
                        boxes={canvas.boxes}
                        preview={editing || props.placingButtons}
                    />
                </div>
            )}
            {!item.boxes &&
                (banner ? (
                    !opened && children({ active, onClose: close })
                ) : (
                    <div
                        className="region-native"
                        inert={editing && !original}
                        hidden={opened && !original && !showSource}
                        data-reference={showSource || undefined}
                    >
                        {showSource && (
                            <p className="region-reference-title">
                                기존 {regionName(item)} · 미리보기에서 상자 위치를 확인하세요.
                            </p>
                        )}
                        {children({
                            active: original,
                            replace: show === 'replace',
                            onClose: close,
                        })}
                    </div>
                ))}
            {active && !original && (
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
                        onClose={close}
                    />
                </Suspense>
            )}
        </div>
    );
}
