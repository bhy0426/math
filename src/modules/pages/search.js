const { Op } = require('sequelize');
const { Board, Course, Lecture, Question } = require('../../models');
const { fail, parseRequiredText } = require('../../shared/helpers');
const { listPage } = require('../../shared/list-page');
const textFilter = require('../../shared/text-filter');
const { courseScope } = require('../courses/service');
const { studentLectureScope } = require('../courses/access');
const { questionScope } = require('../info/service');
const { publicPage } = require('./service');
const { coursePreviewLimit } = require('./home-audience');

// 검색은 노출 가능한 열만 조회한다. 영상 파일·본문·작성자 정보는 상세 화면에서 확인한다.
async function courses(term, user) {
    const fields = ['title', 'teacher', 'description'];
    if (!user) {
        const { sections } = await publicPage('home-sections');
        if (!coursePreviewLimit(sections)) return null;
    }
    const scope = user ? await courseScope(user) : { is_published: true };
    return {
        model: Course,
        attributes: user ? ['id', ...fields] : fields,
        where: { ...scope, ...textFilter(term, fields) },
    };
}

function lectures(term, user) {
    const scope = user.canManage
        ? { include: [{ model: Course, as: 'course', attributes: ['title'] }] }
        : studentLectureScope(user.id, ['title']);
    return {
        model: Lecture,
        attributes: ['id', 'course_id', 'title', 'position'],
        ...scope,
        where: { ...scope.where, ...textFilter(term, ['lectures.title', 'lectures.description']) },
    };
}

function boards(term) {
    return {
        model: Board,
        attributes: ['id', 'title'],
        where: textFilter(term, ['title', 'content']),
        order: [
            ['is_pinned', 'DESC'],
            ['id', 'DESC'],
        ],
    };
}

function questions(term, user) {
    const matches = textFilter(term, ['title', 'content', 'answer']);
    return {
        model: Question,
        attributes: ['id', 'title'],
        where: { [Op.and]: [questionScope(user), matches] },
    };
}

const categories = { courses, lectures, boards, questions };

async function search(query, user) {
    const term = parseRequiredText(query.q, '검색어');
    const type = query.type ?? 'all';
    const all = type === 'all';
    if (typeof type !== 'string' || (!all && !Object.hasOwn(categories, type)))
        fail(400, '검색 범위를 확인하세요.');
    if (!user && !all && type !== 'courses') fail(401, '로그인이 필요합니다.');

    const available = user ? Object.keys(categories) : ['courses'];
    const result = {};
    const paging = { page: query.page ?? 1, limit: all ? 3 : 10 };
    for (const key of all ? available : [type]) {
        const options = await categories[key](term, user);
        if (!options) {
            result[key] = { items: [], hasNext: false };
            continue;
        }
        const { model, ...filters } = options;
        const { items, pagination } = await listPage(model, 'items', paging, {
            order: [['id', 'DESC']],
            ...filters,
        });
        result[key] = { items, hasNext: pagination.hasNext };
    }
    return result;
}

module.exports = { search };
