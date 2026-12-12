const { Op } = require('sequelize');
const { Board, Notification, Message } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');
const { listPage } = require('../../shared/list-page');

function inbox(userId) {
    return { user_id: userId, deleted_at: null };
}

async function list(userId, query) {
    const page = await listPage(
        Notification,
        'notifications',
        { page: 1, ...query },
        {
            where: inbox(userId),
            attributes: ['id', 'board_id', 'created_at', 'read_at'],
            include: [
                { model: Board, as: 'board', attributes: ['id', 'title'] },
                { model: Message, as: 'note', attributes: ['title'] },
            ],
            order: [
                ['created_at', 'DESC'],
                ['id', 'DESC'],
            ],
        },
    );
    // 기존 공지 항목에는 새 쪽지 필드를 추가하지 않는다.
    page.notifications = page.notifications.map((row) => {
        const item = row.toJSON();
        if (item.board) delete item.note;
        return item;
    });
    return page;
}

async function unreadCount(userId) {
    const count = await Notification.count({ where: { ...inbox(userId), read_at: null } });
    return { unreadCount: count };
}

async function markRead(userId, notificationId) {
    const where = { ...inbox(userId), id: parsePositiveInteger(notificationId) };
    const item = await Notification.findOne({
        where,
        attributes: ['board_id', 'read_at'],
        include: { model: Message, as: 'note', attributes: ['title', 'content', 'created_at'] },
    });
    if (!item) fail(404, '쪽지가 없습니다.');
    if (!item.read_at)
        await Notification.update({ read_at: new Date() }, { where: { ...where, read_at: null } });
    if (item.note) return { note: item.note, message: '쪽지를 읽었습니다.' };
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

module.exports = { list, unreadCount, markRead, markAllRead, removeRead };
