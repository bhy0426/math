const { Op } = require('sequelize');
const { Board } = require('../../models');
const {
    parseRequiredText,
    parsePositiveInteger,
    parseBoolean,
    fail,
} = require('../../shared/helpers');

const { listPage } = require('../../shared/list-page');

async function getBoard(boardId) {
    const board = await Board.findByPk(parsePositiveInteger(boardId));
    if (!board) fail(404, '공지가 없습니다.');
    return board;
}
async function list(query) {
    const search = typeof query.q === 'string' ? query.q.slice(0, 160) : '';
    return listPage(
        Board,
        'boards',
        query,
        {
            ...(search && { where: { title: { [Op.like]: `%${search}%` } } }),
            order: [
                ['is_pinned', 'DESC'],
                ['id', 'DESC'],
            ],
        },
        ['id', 'title', 'is_pinned'],
    );
}
async function popup() {
    return {
        board: await Board.findOne({ where: { popup_enabled: true }, order: [['id', 'DESC']] }),
    };
}
async function detail(boardId) {
    return { board: await getBoard(boardId) };
}
async function create(body, userId) {
    const board = await Board.create({
        title: parseRequiredText(body.title, '제목'),
        content: parseRequiredText(body.content, '내용', 10000),
        author_id: userId,
        is_pinned: body.isPinned === undefined ? false : parseBoolean(body.isPinned),
        popup_enabled: body.popupEnabled === undefined ? false : parseBoolean(body.popupEnabled),
    });
    return { message: '공지 등록 완료', board };
}
async function edit(boardId, body) {
    const board = await getBoard(boardId);
    const changes = {};
    if (body.title !== undefined) changes.title = parseRequiredText(body.title, '제목');
    if (body.content !== undefined)
        changes.content = parseRequiredText(body.content, '내용', 10000);
    if (body.isPinned !== undefined) changes.is_pinned = parseBoolean(body.isPinned);
    if (body.popupEnabled !== undefined) changes.popup_enabled = parseBoolean(body.popupEnabled);
    await board.update(changes);
    return { message: '공지 수정 완료', board };
}
async function remove(boardId) {
    const board = await getBoard(boardId);
    await board.destroy();
    return { message: '공지 삭제 완료' };
}
async function pin(boardId, body) {
    return {
        ...(await edit(boardId, { isPinned: parseBoolean(body.isPinned) })),
        message: '공지 고정 상태 변경 완료',
    };
}

module.exports = { list, popup, detail, create, edit, remove, pin };
