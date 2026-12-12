const { Op } = require('sequelize');
const { sequelize, Board, Notification, User } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');
const { listPage } = require('../../shared/list-page');

function inbox(userId) {
    return { user_id: userId, deleted_at: null };
}

function list(userId, query) {
    return listPage(
        Notification,
        'notifications',
        { page: 1, ...query },
        {
            where: inbox(userId),
            attributes: ['id', 'board_id', 'created_at', 'read_at'],
            include: { model: Board, as: 'board', attributes: ['id', 'title'], required: true },
            order: [['id', 'DESC']],
        },
    );
}

async function unreadCount(userId) {
    const count = await Notification.count({ where: { ...inbox(userId), read_at: null } });
    return { unreadCount: count };
}

// 사용자별로 조회하지 않고, 이 공지를 받은 기록이 없는 활성 회원만 한 번에 찾는다.
function recipients(boardId, senderId, transaction) {
    return User.findAll({
        attributes: ['id'],
        where: { status: 'active', id: { [Op.ne]: senderId }, '$notifications.id$': null },
        include: {
            model: Notification,
            as: 'notifications',
            attributes: [],
            where: { board_id: boardId },
            required: false,
        },
        raw: true,
        transaction,
    });
}

async function send(senderId, value) {
    if (typeof value !== 'number' && typeof value !== 'string')
        fail(400, '공지 번호를 확인하세요.');
    const boardId = parsePositiveInteger(value);
    return sequelize.transaction(async (transaction) => {
        // 같은 공지의 동시 발송만 순서대로 처리한다.
        const board = await Board.findByPk(boardId, {
            attributes: ['id'],
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (!board) fail(404, '공지가 없습니다.');
        const users = await recipients(boardId, senderId, transaction);
        if (!users.length) return { sentCount: 0, message: '새로 보낼 회원이 없습니다.' };
        await Notification.bulkCreate(
            users.map(({ id }) => ({ board_id: boardId, user_id: id })),
            { transaction },
        );
        return { sentCount: users.length, message: users.length + '명에게 쪽지를 보냈습니다.' };
    });
}

async function markRead(userId, notificationId) {
    const where = { ...inbox(userId), id: parsePositiveInteger(notificationId) };
    const item = await Notification.findOne({ where, attributes: ['board_id', 'read_at'] });
    if (!item) fail(404, '쪽지가 없습니다.');
    if (!item.read_at)
        await Notification.update({ read_at: new Date() }, { where: { ...where, read_at: null } });
    return { boardId: item.board_id, message: '쪽지를 읽었습니다.' };
}

async function markAllRead(userId) {
    const [changedCount] = await Notification.update(
        { read_at: new Date() },
        { where: { ...inbox(userId), read_at: null } },
    );
    return { changedCount, message: '모든 쪽지를 읽음 처리했습니다.' };
}

async function removeRead(userId) {
    const [changedCount] = await Notification.update(
        { deleted_at: new Date() },
        { where: { ...inbox(userId), read_at: { [Op.ne]: null } } },
    );
    return { changedCount, message: '읽은 쪽지를 쪽지함에서 삭제했습니다.' };
}

module.exports = { list, unreadCount, send, markRead, markAllRead, removeRead };
