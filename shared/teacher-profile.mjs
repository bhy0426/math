import { bannerDestination, validatePhoto } from './banner-links.mjs';

// 첫 저장 전에도 읽기 화면과 편집기가 같은 기본 자료를 쓴다.
export const defaultTeacherProfile = {
    name: '정다움',
    subject: '수학',
    grade: '고3 · N수',
    slogan: '수학에 생각을 더하다!',
    highlight: '생각',
    curriculumTitle: '띵수학 커리큘럼',
    linkLabel: '러셀 부천 강사 프로필',
    linkUrl: 'https://russelbc.megastudy.net/russel/teacher/teacher_home.asp?code=1222&tab=program',
    photos: [
        { image: 'jeong-4', alt: '의자에 앉아 웃는 정다움 선생님' },
        { image: 'jeong-1', alt: '정장을 입은 정다움 선생님' },
        { image: 'jeong-3', alt: '녹색 스웨터를 입은 정다움 선생님' },
        { image: 'jeong-2', alt: '두 손을 모아 응원하는 정다움 선생님' },
    ],
    curriculum: [
        {
            title: '개념&기출 포커띵',
            topic: '수능 개념',
            description: '개념을 정리한 뒤 그 개념이 기출문제에서 어떻게 쓰이는지 확인합니다.',
        },
        {
            title: '띵기방기',
            topic: '기출 분석',
            description: '기출문제를 읽으며 풀이의 실마리가 되는 조건을 찾습니다.',
        },
        {
            title: '띵기방기 plus',
            topic: '4점 문항',
            description: '4점 기출문제를 주제별로 묶어 풀며 접근 방법을 익힙니다.',
        },
        {
            title: '나띵베러',
            topic: '고난도 문제',
            description: '여러 조건을 함께 고려해야 하는 고난도 문항을 집중적으로 다룹니다.',
        },
        {
            title: '파이띵',
            topic: '실전 모의고사',
            description: '모의고사를 풀고 틀린 문제를 되짚으며 시험 전 보완할 부분을 찾습니다.',
        },
    ],
};

export const teacherLimits = {
    name: 20,
    subject: 20,
    grade: 32,
    slogan: 80,
    highlight: 24,
    curriculumTitle: 48,
    linkLabel: 48,
    linkUrl: 1024,
    photos: 12,
    alt: 80,
    curriculum: 30,
    title: 64,
    topic: 24,
    description: 600,
};

function checkShape(value, sample) {
    if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        Object.keys(value).length !== Object.keys(sample).length ||
        Object.keys(sample).some((key) => !Object.hasOwn(value, key))
    )
        throw new Error('강사 소개의 입력 항목을 확인하세요.');
}

function text(key, value, label, optional = false) {
    const unsafe = key === 'description' ? /[<>\x00-\x09\x0b-\x1f\x7f]/ : /[<>\x00-\x1f\x7f]/;
    if (
        typeof value !== 'string' ||
        (!optional && !value.trim()) ||
        value.length > teacherLimits[key] ||
        unsafe.test(value)
    )
        throw new Error(
            label + ' 항목을 확인하세요. 최대 ' + teacherLimits[key] + '자까지 입력할 수 있습니다.',
        );
    return value.trim();
}

function rows(profile, key, label, validate) {
    const items = profile[key];
    if (!Array.isArray(items) || !items.length || items.length > teacherLimits[key])
        throw new Error(label + ' 개수는 1~' + teacherLimits[key] + '개로 설정하세요.');
    return Array.from(items, (item, index) => {
        checkShape(item, defaultTeacherProfile[key][0]);
        return validate(item, index + 1);
    });
}

export function validateTeacherProfile(profile) {
    checkShape(profile, defaultTeacherProfile);
    const slogan = text('slogan', profile.slogan, '소개 문구');
    const highlight = text('highlight', profile.highlight, '강조할 말', true);
    if (highlight && !slogan.includes(highlight))
        throw new Error('강조할 말은 소개 문구에 있는 표현을 쓰거나 비워 두세요.');
    const linkLabel = text('linkLabel', profile.linkLabel, '링크 문구', true);
    const linkUrl = text('linkUrl', profile.linkUrl, '링크 주소', true);
    if (Boolean(linkLabel) !== Boolean(linkUrl) || (linkUrl && !linkUrl.startsWith('https://')))
        throw new Error('링크 문구와 https://로 시작하는 주소를 함께 입력하거나 모두 비워 두세요.');
    if (linkUrl) bannerDestination(linkUrl, true);
    return {
        name: text('name', profile.name, '강사 이름'),
        subject: text('subject', profile.subject, '과목'),
        grade: text('grade', profile.grade, '대상'),
        slogan,
        highlight,
        curriculumTitle: text('curriculumTitle', profile.curriculumTitle, '커리큘럼 제목'),
        linkLabel,
        linkUrl,
        photos: rows(profile, 'photos', '사진', ({ image, alt }, number) => {
            // 새 사진의 보관함 등록 여부는 저장 시 서버에서 다시 확인한다.
            if (!defaultTeacherProfile.photos.some((photo) => photo.image === image))
                validatePhoto(image);
            return { image, alt: text('alt', alt, number + '번 사진 설명') };
        }),
        curriculum: rows(
            profile,
            'curriculum',
            '과정',
            ({ title, topic, description }, number) => ({
                title: text('title', title, number + '번 과정명'),
                topic: text('topic', topic, number + '번 학습 주제'),
                description: text('description', description, number + '번 과정 설명'),
            }),
        ),
    };
}
