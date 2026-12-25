import { useState } from 'react';
import { canvasWidth } from '../../../../shared/banner-layout.mjs';
import CanvasView from './CanvasView';
import { BoxPhotoPicker } from './ImagePicker';
import { frames, frameWidth, frameHeight } from './presets.mjs';
import './frame-panel.css';

function Thumbnail({ boxes }) {
    return (
        <div
            className="frame-sample"
            aria-hidden="true"
            style={{ aspectRatio: frameWidth / frameHeight }}
        >
            <div style={{ width: (canvasWidth / frameWidth) * 100 + '%' }}>
                <CanvasView boxes={boxes} preview />
            </div>
        </div>
    );
}

export default function FramePanel({ available, insert, banner, setUploading, close }) {
    const [pending, setPending] = useState('');
    function choose(name) {
        // 배너의 사진 상자는 반드시 보관함이나 업로드로 받은 실제 사진이어야 한다.
        if (banner && frames[name].some((box) => box.kind === 'image')) setPending(name);
        else insert(name);
    }
    const items = pending ? frames[pending] : null;
    return (
        <aside
            className="frame-panel"
            aria-label="프레임 선택"
            onKeyDown={(e) => {
                if (e.key === 'Escape') close();
            }}
        >
            <div className="frame-heading">
                <strong>{pending || '프레임'}</strong>
                <span>남은 상자 {available}개</span>
                <button type="button" onClick={close} aria-label="프레임 닫기">
                    ×
                </button>
            </div>
            {items ? (
                <>
                    <Thumbnail boxes={items} />
                    <button type="button" onClick={() => setPending('')}>
                        목록으로
                    </button>
                    {items.length <= available ? (
                        <BoxPhotoPicker
                            onSelect={(photo) => insert(pending, photo)}
                            setUploading={setUploading}
                        />
                    ) : (
                        <p role="status">상자를 {items.length}개 넣을 공간이 필요해요.</p>
                    )}
                </>
            ) : (
                <>
                    <p>선택하면 기존 내용 위에 추가돼요. 묶어서 옮기고 따로 수정할 수 있어요.</p>
                    <div className="frame-options">
                        {Object.entries(frames).map(([name, boxes]) => (
                            <button
                                key={name}
                                type="button"
                                disabled={boxes.length > available}
                                aria-label={name + ' 프레임 추가'}
                                onClick={() => choose(name)}
                            >
                                <Thumbnail boxes={boxes} />
                                <span>
                                    {name}
                                    <small>{boxes.length}개</small>
                                </span>
                            </button>
                        ))}
                    </div>
                </>
            )}
        </aside>
    );
}
