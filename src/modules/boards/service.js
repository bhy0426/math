const { createHash, randomUUID } = require('node:crypto');
const { Board, BoardSubmission, sequelize } = require('../../models');
const {
    parseRequiredText,
    parsePositiveInteger,
    parseBoolean,
    fail,
} = require('../../shared/helpers');

const list = require('./list');

async function getBoard(boardId, options) {
    const board = await Board.findByPk(parsePositiveInteger(boardId), options);
    if (!board) fail(404, '공지가 없습니다.');
    return board;
}
async function popup() {
    return {
        board: await Board.findOne({ where: { popup_enabled: true }, order: [['id', 'DESC']] }),
    };
}
async function detail(boardId) {
    return { board: await getBoard(boardId) };
}
async function create(body, userId, idempotencyKey) {
    const values = {
        title: parseRequiredText(body.title, '제목'),
        content: parseRequiredText(body.content, '내용', 10000),
        author_id: userId,
        is_pinned: body.isPinned === undefined ? false : parseBoolean(body.isPinned),
        popup_enabled: body.popupEnabled === undefined ? false : parseBoolean(body.popupEnabled),
    };
    const board =
        idempotencyKey === undefined
            ? await Board.create(values)
            : await createBoardWithRetryKey(values, idempotencyKey);
    return { message: '공지 등록 완료', board };
}

// 작성자가 같은 요청을 재시도하면 기존 공지 번호를 반환한다.
function createBoardWithRetryKey(values, key) {
    if (!/^[a-zA-Z0-9._:-]{1,128}$/.test(key)) fail(400, '올바른 공지 등록 요청 키가 필요합니다.');
    const hash = (text) => createHash('sha256').update(text).digest('hex');
    const keyHash = hash(values.author_id + ':' + key);
    const contentHash = hash(JSON.stringify(values));
    return sequelize.transaction(async (transaction) => {
        const receipt = randomUUID();
        await BoardSubmission.bulkCreate(
            [{ key_hash: keyHash, content_hash: contentHash, receipt }],
            { updateOnDuplicate: ['key_hash'], transaction },
        );
        const submission = await BoardSubmission.findByPk(keyHash, { transaction });
        if (submission.content_hash !== contentHash)
            fail(409, '같은 등록 요청 키로 다른 내용을 등록할 수 없습니다.');
        if (submission.receipt !== receipt) {
            const original =
                submission.board_id && (await Board.findByPk(submission.board_id, { transaction }));
            if (!original) fail(409, '이 요청으로 등록한 공지는 삭제되었습니다.');
            return original;
        }
        const board = await Board.create(values, { transaction });
        await submission.update({ board_id: board.id }, { transaction });
        return board.reload({ transaction });
    });
}
async function edit(boardId, body) {
    const board = await sequelize.transaction(async (transaction) => {
        const post = await getBoard(boardId, { transaction, lock: transaction.LOCK.UPDATE });
        const changes = {};
        if (body.title !== undefined) changes.title = parseRequiredText(body.title, '제목');
        if (body.content !== undefined)
            changes.content = parseRequiredText(body.content, '내용', 10000);
        if (body.isPinned !== undefined) changes.is_pinned = parseBoolean(body.isPinned);
        if (body.popupEnabled !== undefined)
            changes.popup_enabled = parseBoolean(body.popupEnabled);
        if (!Object.keys(changes).length) fail(400, '수정할 공지 항목을 입력하세요.');
        return post.update(changes, { transaction });
    });
    return { message: '공지 수정 완료', board };
}
async function remove(boardId) {
    if (!(await Board.destroy({ where: { id: parsePositiveInteger(boardId) } })))
        fail(404, '공지가 없습니다.');
    return { message: '공지 삭제 완료' };
}
async function pin(boardId, body) {
    return {
        ...(await edit(boardId, { isPinned: parseBoolean(body.isPinned) })),
        message: '공지 고정 상태 변경 완료',
    };
}

module.exports = { list, popup, detail, create, edit, remove, pin };
