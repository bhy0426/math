import { handles, splitChanges } from '../canvas-editor/region-parts.mjs';
import CanvasStudio from '../canvas-editor/CanvasStudio';
export function SurfaceCanvas({ target, bases, setInspect, studio, item = {}, change }) {
    return (
        <CanvasStudio
            {...studio}
            target={target}
            overlay
            onInspect={setInspect}
            boxes={[...handles(bases, item.parts), ...(item.boxes ?? [])]}
            onChange={(next, gesture) => {
                const { parts, boxes } = splitChanges(bases, next, item.parts);
                change(
                    {
                        parts: Object.keys(parts).length ? parts : undefined,
                        boxes: boxes.length ? boxes : undefined,
                    },
                    gesture,
                );
            }}
        />
    );
}
