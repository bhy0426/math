import { useState } from 'react';
import CanvasStudio from '../../shared/canvas-editor/CanvasStudio';
import { textBox } from '../../shared/canvas-editor/presets.mjs';
import { BannerContent } from './Banner';

// 처음 편집할 때만 기존 문구에 위치를 지정한다. 화면을 여는 것만으로는 저장하지 않는다.
function initialBoxes(item) {
    const titleSize = item.title.length > 11 || item.accent.length > 10 ? 39 : 51;
    return [
        textBox(item.kicker, 76, 64, 490, 32, 18, '#0356ad'),
        textBox(item.title, 76, 106, 512, 61, titleSize),
        textBox(item.accent, 76, 167, 512, 61, titleSize, '#064fbe'),
        { ...textBox(item.text, 76, 234, 500, 57, 17, '#2d445d'), bold: false },
        {
            ...textBox(
                item.button,
                76,
                305,
                Math.max(166, item.button.length * 17 + 62),
                48,
                16,
                '#ffffff',
            ),
            kind: 'button',
            highlight: '#112846',
            align: 'center',
        },
    ].filter((box) => box.text);
}

export default function BannerStudio({ item, update, busy, setUploading }) {
    const [original] = useState(() => initialBoxes(item));

    function changeBoxes(boxes) {
        const button = boxes.find((box) => box.kind === 'button').text;
        const result = { ...item, button, boxes };
        if (boxes === original) delete result.boxes;
        update(result);
    }

    return (
        <CanvasStudio
            boxes={item.boxes ?? original}
            busy={busy}
            setUploading={setUploading}
            onChange={changeBoxes}
            defaultTarget={item.to}
            stageClass="home-banner free-banner"
            renderFrame={(canvas) => (
                <BannerContent item={item} editing>
                    {canvas}
                </BannerContent>
            )}
        />
    );
}
