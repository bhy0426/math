const { randomUUID } = require('node:crypto');
const { Page, PageImage, sequelize } = require('../../models');
const { fail, parseRequiredText } = require('../../shared/helpers');
const { renderPageHtml, validatePageContent } = require('./content');
const {
    readHome,
    visibleSections,
    validateRegionGroups,
    coursePreviewLimit,
} = require('./home-audience');
const { publicCoursePreview } = require('../courses/service');
const {
    defaultLayout,
    defaultSections,
    isIntroCopy,
    sectionsSlug,
    sectionsTitle,
    validateLayout,
    validateSections,
} = require('../../../shared/home-sections.mjs');
const { isPresetImage } = require('../../../shared/banner-layout.mjs');
const { pageGuides } = require('../../../shared/page-guides.mjs');
const { pageActions } = require('../../../shared/page-actions.mjs');
const { globalLayout, pageLayouts } = require('../../../shared/page-layouts.mjs');
const {
    defaultTeacherProfile,
    validateTeacherProfile,
} = require('../../../shared/teacher-profile.mjs');
const {
    librarySlug,
    libraryTitle,
    emptyLibrary,
    validateLibrary,
} = require('../../../shared/editor-library.mjs');

// 본문과 구분해 저장하는 설정은 제목과 공개 상태를 서버가 정한다.
const settings = {
    'teacher-profile': {
        title: '강사 소개',
        status: 'publish',
        initial: defaultTeacherProfile,
        responseKey: 'profile',
        validate: validateTeacherProfile,
        serialize: teacherContent,
        invalid: '강사 소개의 제목과 공개 상태를 확인하세요.',
    },
    [sectionsSlug]: {
        title: sectionsTitle,
        status: 'publish',
        initial: defaultSections,
        serialize: sectionContent,
        invalid: '메인 영역 설정은 공개 상태로만 저장할 수 있습니다.',
    },
    [librarySlug]: librarySetting(),
};

function librarySetting(schema) {
    return {
        title: libraryTitle,
        status: 'private',
        initial: emptyLibrary,
        serialize: (content) => libraryContent(content, schema),
        invalid: '편집 보관함은 정해진 제목과 비공개 상태로만 저장할 수 있습니다.',
    };
}

function layoutSetting({ slug, title, initial, validate, access, managerRegions }, kind = '배치') {
    return {
        title,
        status: 'publish',
        access,
        managerRegions,
        initial,
        responseKey: 'sections',
        validate,
        async serialize(content, previous) {
            const doc = parseSettings(title, content, validate);
            if (slug === globalLayout.slug && previous && !Object.hasOwn(doc, 'objects')) {
                const saved = JSON.parse(previous).objects;
                if (saved) doc.objects = saved;
            }
            if (slug === globalLayout.slug && doc.objects) {
                const { brand, dropdown, footer, study, blocks = [] } = doc.objects;
                await validateImages([brand, dropdown, footer, study, ...blocks].filter(Boolean));
            }
            if (doc.layout) {
                await validateRegionGroups(doc.layout, previous);
                await checkLayoutImages(doc, previous);
            }
            return JSON.stringify(doc);
        },
        invalid: kind + ' 설정의 제목과 공개 상태를 확인하세요.',
    };
}

settings[globalLayout.slug] = layoutSetting(globalLayout);
for (const config of Object.values(pageLayouts)) {
    settings[config.slug] = layoutSetting(config);
    settings[config.library.slug] = librarySetting(config.library.schema);
}
for (const action of Object.values(pageActions)) {
    settings[action.slug] = layoutSetting({ ...action, access: 'manager' }, '등록 버튼');
}

const pageTitles = {
    home: 'MathSite',
    ...Object.fromEntries(Object.entries(pageGuides).map(([slug, guide]) => [slug, guide.title])),
};

// 학원 안내는 홈에서 따로 불러오므로 본문 주소로 요청해도 같은 표시 조건을 적용한다.
async function requirePageSlug(slug, viewer = { editor: true }) {
    if (isIntroCopy(slug) || (slug === 'home' && !viewer.editor)) {
        const { sections } = await readHome(viewer);
        const layout = sections.layout ?? defaultLayout;
        const available = layout.some(
            (r) => !r.hidden && (r.source ?? r.id) === 'intro' && (r.data?.page ?? 'home') === slug,
        );
        if (!available) fail(404, '공개된 페이지가 없습니다.');
        return;
    }
    if (!Object.hasOwn(settings, slug) && !Object.hasOwn(pageTitles, slug))
        fail(404, '등록되지 않은 페이지입니다.');
}

async function publicPage(slug, viewer = {}) {
    await requirePageSlug(slug, viewer);
    const setting = settings[slug];
    if (setting?.status === 'private') fail(404, '공개된 페이지가 없습니다.');
    const access = setting?.access ?? pageGuides[slug]?.access;
    if (access && !viewer.userId) fail(401, '로그인이 필요합니다.');
    if (access === 'manager' && !viewer.canManage) fail(403, '관리자 전용 안내입니다.');
    if (setting?.responseKey) {
        const page = await Page.findOne({
            where: { slug, status: 'publish' },
            attributes: ['content', 'revision'],
        });
        const doc = page ? setting.validate(JSON.parse(page.content)) : setting.initial;
        return {
            [setting.responseKey]: doc.layout ? await visibleSections(doc, viewer, setting) : doc,
            revision: page?.revision ?? 0,
        };
    }
    if (slug === sectionsSlug) {
        const home = await readHome(viewer);
        if (!viewer.userId && viewer.preview) {
            const limit = coursePreviewLimit(home.sections);
            if (limit > 0) home.coursePreview = await publicCoursePreview(limit);
        }
        return home;
    }
    const page = await Page.findOne({
        where: { slug, status: 'publish' },
        attributes: ['title', 'html'],
    });
    if (!page) fail(404, '공개된 페이지가 없습니다.');
    return page;
}

async function openEditor(slug) {
    await requirePageSlug(slug);
    const page = await Page.findByPk(slug, {
        attributes: ['slug', 'title', 'content', 'status', 'revision'],
        raw: true,
    });
    if (page) return page;
    const setting = settings[slug];
    if (setting)
        return {
            slug,
            title: setting.title,
            content: JSON.stringify(setting.initial),
            status: setting.status,
            revision: 0,
        };
    return { slug, title: pageTitles[slug], content: '', status: 'draft', revision: 0 };
}

// 배너·본문·보관함에 사용한 사진을 모아서 한 번만 조회한다.
async function validateImages(areas) {
    const urls = new Set();
    for (const { image, boxes = [], parts } of areas) {
        if (image?.startsWith('/')) urls.add(image);
        for (const item of parts ? [...boxes, ...Object.values(parts)] : boxes) {
            if (item.image && !isPresetImage(item.image)) urls.add(item.image);
            for (const photo of item.slides ?? [])
                if (!isPresetImage(photo.image)) urls.add(photo.image);
        }
    }
    if (!urls.size) return;
    const images = await PageImage.findAll({
        where: { url: [...urls] },
        attributes: ['url'],
        raw: true,
    });
    for (const image of images) urls.delete(image.url);
    if (urls.size) fail(400, '사진 보관함에 없는 이미지입니다.');
}

function parseSettings(title, content, validate) {
    try {
        return validate(JSON.parse(content));
    } catch (error) {
        fail(
            400,
            error instanceof SyntaxError ? title + '의 저장 형식을 확인하세요.' : error.message,
        );
    }
}

async function teacherContent(content) {
    const profile = parseSettings('강사 소개', content, validateTeacherProfile);
    await validateImages(profile.photos);
    return JSON.stringify(profile);
}

async function sectionContent(content, previous) {
    const sections = parseSettings(sectionsTitle, content, (value) => {
        const next = validateSections(value);
        // 예전 편집기에서 배너 등만 저장해도 기존 영역 배치는 유지한다.
        if (!next.layout && previous) {
            const { layout, margins, headerScroll } = JSON.parse(previous);
            if (layout) next.layout = validateLayout(layout);
            if (margins && !next.margins) next.margins = margins;
            if (headerScroll && !next.headerScroll) next.headerScroll = headerScroll;
        }
        return next;
    });
    const layout = sections.layout ?? [];
    await validateRegionGroups(layout, previous);
    const pages = layout.map((item) => item.data?.page).filter(Boolean);
    if (pages.length && (await Page.count({ where: { slug: pages } })) !== pages.length)
        fail(400, '학원 안내 사본을 찾을 수 없습니다.');
    await checkLayoutImages(sections, previous);
    return JSON.stringify(sections);
}

// 팝업을 모르는 구버전의 저장은 기존 팝업을 유지한다. 전체 삭제는 빈 배열로 전달한다.
async function checkLayoutImages(doc, previous) {
    if (previous && !Object.hasOwn(doc, 'popups')) {
        const saved = JSON.parse(previous).popups;
        if (saved) doc.popups = saved;
    }
    await validateImages([
        ...(doc.banners ?? []),
        ...regionImages(doc.layout ?? []),
        ...(doc.popups ?? []),
    ]);
}

function regionImages(regions) {
    const areas = regions.flatMap((region) => region.data?.banners ?? [region]);
    for (const region of regions) {
        if (region.canvas) areas.push(region.canvas);
        if (region.background?.image) areas.push(region.background);
    }
    return areas;
}

// 안내 본문은 원문과 정제한 HTML, 게시 상태까지 따로 보관한다.
// 배치 저장이 실패하면 새 본문도 함께 취소한다.
async function saveIntroCopies(page, current, sections) {
    const copies = sections.layout.filter((r) => r.data?.from);
    await sequelize.transaction(async (transaction) => {
        for (const region of copies) {
            const { from } = region.data;
            const original = await Page.findByPk(from, { transaction, raw: true });
            if (!original && from !== 'home') fail(400, '학원 안내 원본을 찾을 수 없습니다.');
            const slug = 'home-' + randomUUID().replaceAll('-', '');
            await Page.create(
                {
                    slug,
                    title: original?.title ?? pageTitles.home,
                    content: original?.content ?? '',
                    html: original?.html ?? '',
                    status: original?.status ?? 'draft',
                    revision: 1,
                },
                { transaction },
            );
            region.data = { page: slug };
        }
        page.content = JSON.stringify(sections);
        await writePage({ ...page, html: '' }, current, transaction);
    });
}

async function libraryContent(content, schema) {
    const library = parseSettings(libraryTitle, content, (value) => validateLibrary(value, schema));
    const regions = library.layouts.flatMap(({ layout }) => layout);
    await validateImages([
        ...regionImages(regions),
        ...library.frames,
        ...library.frames.flatMap((f) => (f.banner ? [f.banner] : [])),
    ]);
    return JSON.stringify(library);
}

function stalePage() {
    fail(
        409,
        '다른 관리자가 먼저 저장했습니다. 작성한 내용을 복사한 후 페이지를 다시 열어 주세요.',
    );
}

async function savePage(slug, body) {
    await requirePageSlug(slug);
    const { content, revision, status } = body;
    const title = parseRequiredText(body.title, '페이지 제목', 255);
    if (
        typeof content !== 'string' ||
        !['publish', 'draft', 'private'].includes(status) ||
        !Number.isSafeInteger(revision) ||
        revision < 0
    )
        fail(400, '페이지 본문·공개 상태·수정 버전을 확인하세요.');
    const current = await Page.findByPk(slug);
    if (revision !== (current?.revision ?? 0)) stalePage();
    const page = { slug, title, content, status, revision: revision + 1 };
    let html = '';
    const setting = settings[slug];
    if (setting) {
        if (status !== setting.status || title !== setting.title) fail(400, setting.invalid);
        page.content = await setting.serialize(content, current?.content);
    } else if (current?.content === content) {
        html = current.html;
    } else {
        validatePageContent(current?.content || '', content);
        const canvases = [];
        html = renderPageHtml(content, current?.html, canvases);
        await validateImages(canvases);
    }

    const sections = slug === sectionsSlug ? JSON.parse(page.content) : null;
    if (sections?.layout?.some((r) => r.data?.from)) await saveIntroCopies(page, current, sections);
    else await writePage({ ...page, html }, current);
    return page;
}

// 확인한 버전이 아직 같을 때만 저장한다. 처음 두 관리자가 동시에 생성해도 한 명만 성공한다.
async function writePage(values, current, transaction) {
    if (current) {
        const where = { slug: values.slug, revision: current.revision };
        const [changed] = await Page.update(values, { where, transaction });
        if (!changed) stalePage();
        return;
    }
    try {
        await Page.create(values, { transaction });
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') stalePage();
        throw error;
    }
}

// 현재 원장님 편집 권한은 관리 권한을 가진 admin 역할이다.
function canEditPage(user, account) {
    return Boolean(user?.canManage && account?.roleRecord?.code === 'admin');
}

module.exports = { pageTitles, publicPage, openEditor, savePage, canEditPage };
