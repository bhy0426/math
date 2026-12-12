const { Page } = require('../../models');
const { fail, parseRequiredText } = require('../../shared/helpers');
const { renderPageHtml, validatePageContent } = require('./content');

const pageTitles = {
    home: 'MathSite',
    info: '학원 소개 · Q&A',
    courses: '강좌 목록',
    boards: '공지사항',
    login: '로그인',
    register: '회원가입',
};

function requirePageSlug(slug) {
    if (!Object.hasOwn(pageTitles, slug)) fail(404, '등록되지 않은 페이지입니다.');
}

async function publicPage(slug) {
    requirePageSlug(slug);
    const page = await Page.findOne({
        where: { slug, status: 'publish' },
        attributes: ['title', 'html'],
    });
    if (!page) fail(404, '공개된 페이지가 없습니다.');
    return page;
}

async function openEditor(slug) {
    requirePageSlug(slug);
    return (
        (await Page.findByPk(slug, {
            attributes: ['slug', 'title', 'content', 'status', 'revision'],
            raw: true,
        })) || { slug, title: pageTitles[slug], content: '', status: 'draft', revision: 0 }
    );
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
    const unchanged = current && current.content === content;
    if (!unchanged) validatePageContent(current?.content || '', content);
    const html = unchanged ? current.html : renderPageHtml(content, current?.html);
    const page = { slug, title, content, status, revision: revision + 1 };

    // 확인한 버전이 아직 같을 때만 저장한다. 처음 두 관리자가 동시에 생성해도 한 명만 성공한다.
    if (current) {
        const [changed] = await Page.update({ ...page, html }, { where: { slug, revision } });
        if (!changed) stalePage();
    } else {
        try {
            await Page.create({ ...page, html });
        } catch (error) {
            if (error.name === 'SequelizeUniqueConstraintError') stalePage();
            throw error;
        }
    }
    return page;
}

module.exports = { pageTitles, publicPage, openEditor, savePage };
