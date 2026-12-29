import { bannerAsset } from '../../shared/canvas-editor/BackgroundObject';
import { useLayoutEffect, useRef, useState } from 'react';

import CanvasStudio from '../../shared/canvas-editor/CanvasStudio';
import { textBox } from '../../shared/canvas-editor/presets.mjs';
import { BannerContent, BannerCopy } from './Banner';
import { bannerColors } from './banner-design.mjs';

// 처음 편집할 때만 기존 문구에 위치를 지정한다. 화면을 여는 것만으로는 저장하지 않는다.
function initialBoxes(item, frame) {
    const { normal, hover } = bannerColors(item);
    const copy = frame.querySelector('.banner-copy');
    const line = copy.querySelector('h1');
    const button = copy.querySelector('.banner-button');
    const size = copy.classList.contains('wide-text') ? 38 : 51;
    const titleHeight = Math.round(size * 1.18);
    const ding = item.image.startsWith('ding-');
    const accent = ding ? '#c33b0f' : '#064fbe';
    const boxes = [
        textBox(item.kicker, 76, 64, 490, 27, 18, ding ? accent : '#0356ad'),
        {
            ...textBox(item.title, 76, 106, 512, titleHeight, size, ding ? '#211f1c' : '#0b1e35'),
            design: { tracking: -2 },
        },
        {
            ...textBox(item.accent, 76, 106 + titleHeight, 512, titleHeight, size, accent),
            design: { tracking: -2 },
        },
        { ...textBox(item.text, 76, 234, 500, 57, 17, ding ? '#423e39' : '#2d445d'), bold: false },
        {
            ...textBox(
                item.button,
                76,
                305,
                Math.max(120, item.button.length * 17 + 42),
                48,
                16,
                normal.color,
            ),
            kind: 'button',
            highlight: normal.bg,
            align: 'center',
            design: { hover },
        },
    ];
    // 넓은 화면은 실제 줄바꿈과 버튼 너비를 읽는다. 본문이 생략되는 모바일에서도 모든 문구는 유지한다.
    if (
        copy.querySelector('p')?.offsetHeight &&
        getComputedStyle(line).fontSize === size + 'px' &&
        copy.offsetHeight <= 421
    ) {
        const first = copy.offsetTop;
        const title = first + line.offsetTop;
        const summary = copy.querySelector('p');
        boxes[0].y = first + parseInt(getComputedStyle(copy).paddingTop, 10);
        boxes[1].y = title;
        boxes[2].y = title + titleHeight;
        Object.assign(boxes[3], {
            y: first + summary.offsetTop,
            width: copy.offsetWidth,
            height: summary.offsetHeight,
        });
        Object.assign(boxes[4], {
            y: first + button.offsetTop,
            width: button.offsetWidth,
            height: button.offsetHeight,
        });
    }
    return boxes.filter((box) => box.text);
}

export default function BannerStudio({ item, update, busy, setUploading, areaTools, multiple }) {
    const frame = useRef(null);
    const [original, setOriginal] = useState(null);
    useLayoutEffect(() => {
        if (!item.boxes) setOriginal(initialBoxes(item, frame.current));
    }, [item]);

    function changeBoxes(boxes) {
        const button = boxes.find((box) => box.kind === 'button').text;
        const result = { ...item, button, boxes };
        if (boxes.some((b) => b.layer)) result.image = 'none';
        if (boxes === original) delete result.boxes;
        update(result);
    }

    const boxes = item.boxes ?? original;
    return (
        <>
            {!item.boxes && (
                <div className="banner-measure" aria-hidden="true">
                    <div ref={frame}>
                        <BannerCopy item={item} />
                    </div>
                </div>
            )}
            {(item.boxes || original) && (
                <CanvasStudio
                    areaTools={areaTools}
                    multipleBanners={multiple}
                    paper={{ image: bannerAsset(item.image) }}
                    banner={{ ...item, boxes }}
                    restoreBanner={update}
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
            )}
        </>
    );
}
