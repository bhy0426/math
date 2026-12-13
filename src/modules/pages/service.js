const { Page, PageImage } = require('../../models');
const { fail, parseRequiredText } = require('../../shared/helpers');
const { renderPageHtml, validatePageContent } = require('./content');
const {
    defaultSections,
    validateLayout,
    validateSections,
} = require('../../../shared/home-sections.mjs');
const { isPresetImage } = require('../../../shared/banner-layout.mjs');

// 기존 여섯 페이지의 이관 목록과 분리해 홈 본문을 덮어쓰지 않는다.
const sectionsSlug = 'home-sections';
const sectionsTitle = '메인 영역';

const pageTitles = {
    home: 'MathSite',
    info: '학원 소개 · Q&A',
    courses: '강좌 목록',
    boards: '공지사항',
    login: '로그인',
    register: '회원가입',
};

function requirePageSlug(slug) {
    if (slug !== sectionsSlug && !Object.hasOwn(pageTitles, slug))
        fail(404, '등록되지 않은 페이지입니다.');
}

async function publicPage(slug) {
    requirePageSlug(slug);
    if (slug === sectionsSlug) {
        const page = await Page.findByPk(slug, { attributes: ['content', 'status', 'revision'] });
        if (!page) return { sections: defaultSections, revision: 0 };
        if (page.status !== 'publish') fail(404, '공개된 페이지가 없습니다.');
        return { sections: validateSections(JSON.parse(page.content)), revision: page.revision };
    }
    const page = await Page.findOne({
        where: { slug, status: 'publish' },
        attributes: ['title', 'html'],
    });
    if (!page) fail(404, '공개된 페이지가 없습니다.');
    return page;
}

async function openEditor(slug) {
    requirePageSlug(slug);
    const page = await Page.findByPk(slug, {
        attributes: ['slug', 'title', 'content', 'status', 'revision'],
        raw: true,
    });
    if (page) return page;
    if (slug === sectionsSlug)
        return {
            slug,
            title: sectionsTitle,
            content: JSON.stringify(defaultSections),
            status: 'publish',
            revision: 0,
        };
    return { slug, title: pageTitles[slug], content: '', status: 'draft', revision: 0 };
}

// 배너와 본문 자유 배치 영역에 사용한 사진을 모아서 한 번만 조회한다.
async function validateImages(areas) {
    const urls = new Set();
    for (const { image, boxes = [] } of areas) {
        if (image?.startsWith('/')) urls.add(image);
        for (const box of boxes) {
            if (box.kind === 'image' && !isPresetImage(box.image)) urls.add(box.image);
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

async function sectionContent(content, previous) {
    let sections;
    try {
        sections = validateSections(JSON.parse(content));
        // 예전 편집기에서 배너 등만 저장해도 기존 영역 배치는 유지한다.
        if (!sections.layout && previous) {
            const { layout } = JSON.parse(previous);
            if (layout) sections.layout = validateLayout(layout);
        }
    } catch (error) {
        fail(
            400,
            error instanceof SyntaxError ? '메인 영역의 저장 형식을 확인하세요.' : error.message,
        );
    }
    await validateImages([...sections.banners, ...(sections.layout ?? [])]);
    return JSON.stringify(sections);
}

function stalePage() {
    fail(
        409,
        '다른 관리자가 먼저 저장했습니다. 작성한 내용을 복사한 후 페이지를 다시 열어 주세요.',
    );
}

async function savePage(slug, body) {
    requirePageSlug(slug);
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
    if (slug === sectionsSlug) {
        if (status !== 'publish' || title !== sectionsTitle)
            fail(400, '메인 영역 설정은 공개 상태로만 저장할 수 있습니다.');
        page.content = await sectionContent(content, current?.content);
    } else if (current?.content === content) {
        html = current.html;
    } else {
        validatePageContent(current?.content || '', content);
        const canvases = [];
        html = renderPageHtml(content, current?.html, canvases);
        await validateImages(canvases);
    }

    await writePage({ ...page, html }, current);
    return page;
}

// 확인한 버전이 아직 같을 때만 저장한다. 처음 두 관리자가 동시에 생성해도 한 명만 성공한다.
async function writePage(values, current) {
    if (current) {
        const where = { slug: values.slug, revision: current.revision };
        const [changed] = await Page.update(values, { where });
        if (!changed) stalePage();
        return;
    }
    try {
        await Page.create(values);
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') stalePage();
        throw error;
    }
}

module.exports = { pageTitles, publicPage, openEditor, savePage };
