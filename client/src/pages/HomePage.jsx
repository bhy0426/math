import { lazy, Suspense, useEffect, useState } from 'react';
import { siteName } from '../shared/site-navigation';
import LayoutEditor from '../shared/layout-editor/LayoutEditor';
import { homeConfig } from './home/home-config.mjs';
import HomeContent from './home/HomeContent';
import './home.css';

const SectionEditor = lazy(() => import('./home/SectionEditor'));

export default function HomePage() {
    useEffect(() => {
        document.title = siteName;
    }, []);
    return <LayoutEditor config={homeConfig} region={HomeRegionBody} />;
}

// 배너의 슬라이드와 안내 본문은 메인에서만 다룬다.
function HomeRegionBody({
    item,
    current,
    editing,
    preview,
    active,
    opened,
    regionPreview,
    setRegionPreview,
    onClose,
    ...editor
}) {
    const [slide, setSlide] = useState(0);
    const source = item.source ?? item.id;
    const { sections } = editor;
    function close(result) {
        setSlide(0);
        onClose(result);
    }
    return (
        <div
            className={source === 'intro' ? 'region-body' : 'region-body home'}
            data-frame={item.frame}
        >
            {!(opened && (item.boxes || source === 'banners')) && (
                <HomeContent
                    item={item}
                    sections={sections}
                    editing={editing}
                    preview={preview}
                    coursePreview={current.coursePreview}
                    active={active}
                    previewSlide={regionPreview}
                    setPreviewSlide={setRegionPreview}
                    onClose={close}
                />
            )}
            {active && source !== 'intro' && (
                <Suspense fallback={<p role="status">편집 도구를 불러오는 중…</p>}>
                    <SectionEditor
                        {...editor}
                        area={source}
                        label={homeConfig.regionName(item)}
                        item={item}
                        original={current.sections}
                        slide={slide % (item.data?.banners ?? sections.banners).length}
                        setSlide={setSlide}
                        previewSlide={regionPreview}
                        setPreviewSlide={setRegionPreview}
                        onClose={close}
                    />
                </Suspense>
            )}
        </div>
    );
}
