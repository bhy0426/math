import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { siteName } from '../../shared/site-navigation';
import { Page } from '../../shared/components';
import CanvasView from '../../shared/canvas-editor/CanvasView';
import { teacherLink } from '../../../../shared/banner-links.mjs';
import teacherIcon from '../../assets/site/ding-mark.png';
import school from '../../assets/site/school.svg';
import play from '../../assets/site/play.svg';
import question from '../../assets/site/qna.svg';
import news from '../../assets/site/news.svg';
import Banner from './Banner';
import { CourseList, BoardList } from './HomeLists';

const icons = {
    '/info': school,
    [teacherLink.to]: teacherIcon,
    '/courses': play,
    '/info#qna': question,
    '/boards': news,
};

function Shortcuts({ links, nested }) {
    const Wrapper = nested ? 'div' : 'nav';
    return (
        <Wrapper className="home-shortcuts" aria-label={nested ? undefined : '바로가기'}>
            {links.map(({ to, label, text }) => (
                <Link key={to} to={to}>
                    <img src={icons[to]} alt="" />
                    <span>
                        <b>{label}</b>
                        <small>{text}</small>
                    </span>
                </Link>
            ))}
        </Wrapper>
    );
}

// 영역의 위치나 저장 방식과 무관하게, 종류에 맞는 내용을 표시한다.
export default function HomeContent({
    item,
    sections,
    editing,
    preview,
    coursePreview,
    active,
    previewSlide,
    setPreviewSlide,
    onClose,
}) {
    const { user } = useAuth();
    const [introVersion, bumpIntro] = useState(0);
    const source = item.source ?? item.id;
    if (item.boxes) return <CanvasView boxes={item.boxes} preview={editing} />;
    const fields = item.data ?? sections;
    switch (source) {
        case 'banners': {
            const demo = active && previewSlide !== null;
            return (
                <Banner
                    key={demo ? 'preview' : 'home'}
                    banners={fields.banners}
                    slide={demo ? previewSlide : undefined}
                    setSlide={demo ? setPreviewSlide : undefined}
                    preview={demo || preview}
                    autoPlay={fields.autoPlay}
                    editing={editing}
                />
            );
        }
        case 'shortcuts':
            return <Shortcuts links={fields.shortcuts} nested={item.tag === 'nav'} />;
        case 'courses':
            return (
                <CourseList
                    canManage={user?.canManage}
                    sections={fields}
                    guest={!user}
                    preview={coursePreview}
                />
            );
        case 'boards':
            return <BoardList sections={fields} guest={!user} />;
        case 'intro':
            return (
                <Page
                    key={introVersion}
                    title={siteName}
                    slug={fields.page ?? fields.from ?? 'home'}
                    className="home-intro"
                    homeEditor={{
                        open: active,
                        close: () => {
                            bumpIntro((n) => n + 1);
                            onClose();
                        },
                    }}
                    fallback={
                        <p>
                            수업에서 놓친 부분은 강의 영상으로 다시 보고, 풀이가 막힐 때는
                            <Link to="/info#qna"> Q&amp;A에 질문을 남겨 주세요.</Link>
                        </p>
                    }
                />
            );
    }
}
