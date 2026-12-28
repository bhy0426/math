import {
    defaultLayout,
    defaultSections,
    sectionsSlug,
    sectionsTitle,
    validateSections,
} from '../../../../shared/home-sections.mjs';
import { defaultArchive } from '../../../../shared/editor-library.mjs';

const names = {
    banners: '배너',
    shortcuts: '바로가기',
    courses: '강좌 목록',
    boards: '공지 목록',
    intro: '학원 안내',
};

// 이름은 편집 도구의 표시용이다. 실제 콘텐츠와 연결되는 id, source는 그대로 둔다.
export function regionName({ id, source, label }) {
    if (label) return label;
    if (source) return names[source] + ' 사본 ' + id.slice('custom-'.length);
    return names[id] ?? '자유 영역 ' + id.slice('custom-'.length);
}

// 기본 영역의 설정만 복제한다. 강좌·공지 글은 계속 권한을 확인하는 목록 API에서 받는다.
export function copyRegion(item, id, sections = defaultSections) {
    const copy = structuredClone({ ...item, id });
    if (item.boxes) return copy;
    const source = item.source ?? item.id;
    copy.source = source;
    if (source === 'intro') copy.data = { from: item.data?.page ?? item.data?.from ?? 'home' };
    else if (!copy.data) {
        copy.data = { [source]: structuredClone(sections[source]) };
        if (source === 'banners') copy.data.autoPlay = sections.autoPlay;
    }
    return copy;
}

// 예전 공유형 사본도 원본이 바뀌기 전에 그 시점의 값을 복사한다.
export function separateCopies(layout, sections) {
    return layout.map((item) =>
        item.source && !item.data ? copyRegion(item, item.id, sections) : item,
    );
}

// 함께 적용해야 하는 값은 한 단위로 비교한다. 배열 순서나 삭제도 하나의 편집이다.
const units = [
    ['배너', 'banners', 'autoPlay'],
    ['바로가기', 'shortcuts'],
    ['강좌 목록', 'courses'],
    ['공지 목록', 'boards'],
    ['영역 배치와 설정', 'layout', 'margins', 'headerScroll'],
];

function summary(key, doc, base) {
    const value = doc[key];
    if (key === 'boards' || key === 'courses') return value.title + ' · ' + value.limit + '개 표시';
    const changed =
        value?.filter((v, i) => JSON.stringify(v) !== JSON.stringify(base[key]?.[i])) ?? [];
    if (key === 'shortcuts')
        return changed.map((v) => [v.label, v.text, v.to].filter(Boolean).join(' · ')).join('\n');
    if (key === 'banners')
        return (
            changed
                .map((v) =>
                    [v.title, v.accent, v.seconds + '초', v.button].filter(Boolean).join(' · '),
                )
                .join('\n') || (doc.autoPlay ? '자동 넘김 켜짐' : '자동 넘김 꺼짐')
        );
    return (
        changed
            .map((r) => {
                if (r.hidden) return regionName(r) + ' · 숨김';
                const place = r.position ? '위에서 ' + r.position.y + 'px' : '자동 정렬';
                const audience =
                    r.audience === 'groups'
                        ? '그룹 한정'
                        : r.audience === 'members'
                          ? '회원 전용'
                          : '전체 공개';
                return [regionName(r), place, audience].join(' · ');
            })
            .join('\n') || '배치 및 여백 변경'
    );
}

// 메인의 안내 영역만 별도 본문을 사용한다. 구형 사본은 편집 전에 분리한다.
function prepareEdit(source, layout, changed) {
    if (source !== 'intro') return 'edit';
    if (changed) {
        window.alert(
            '학원 안내는 별도로 저장됩니다. 먼저 상단에서 배치를 저장하거나 취소해 주세요.',
        );
        return 'cancel';
    }
    if (!layout.some((r) => r.data?.from)) return 'edit';
    return window.confirm(
        '이전 학원 안내 사본을 원본과 분리하려면 배치를 먼저 저장해야 합니다. 분리해서 저장할까요?',
    )
        ? 'save'
        : 'cancel';
}

export const homeConfig = {
    name: '메인',
    audienceNote:
        '원장은 편집을 위해 모든 영역을 볼 수 있습니다. 영역 표시와 강의 시청 권한은 따로 관리됩니다.',
    audienceHints: {
        courses: '전체 공개 시 방문자에게는 공개 강좌의 제목, 강사, 소개만 보입니다.',
        boards: '전체 공개 시에도 공지 내용은 로그인 후에만 볼 수 있습니다.',
    },
    pathname: '/',
    slug: sectionsSlug,
    title: sectionsTitle,
    initial: defaultSections,
    defaultLayout,
    library: defaultArchive,
    validate: validateSections,
    regionName,
    copyRegion,
    separateCopies,
    prepareEdit,
    units,
    summary,
};
