import { lazy, useEffect, useState } from 'react';
import { siteName } from '../shared/site-navigation';
import RegionSurface from '../shared/layout-editor/RegionSurface';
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
function HomeRegionBody(props) {
    const { item, current, editing, preview, sections, regionPreview, setRegionPreview } = props;
    const [slide, setSlide] = useState(0);
    const source = item.source ?? item.id;
    return (
        <RegionSurface
            {...props}
            className={source === 'intro' ? '' : 'home'}
            editor={SectionEditor}
            slide={slide % (item.data?.banners ?? sections.banners).length}
            setSlide={setSlide}
            originalLabel={source === 'intro' ? '기존 본문 편집' : null}
            onClose={(result) => {
                setSlide(0);
                props.onClose(result);
            }}
        >
            {({ active, replace, onClose }) => (
                <HomeContent
                    item={item}
                    sections={sections}
                    editing={editing}
                    preview={preview}
                    coursePreview={current.coursePreview}
                    active={active}
                    replace={replace}
                    previewSlide={regionPreview}
                    setPreviewSlide={setRegionPreview}
                    onClose={onClose}
                />
            )}
        </RegionSurface>
    );
}
