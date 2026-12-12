// 공지 API: /api/boards
const assert = require('node:assert/strict');
const { describe, it, before, afterEach } = require('mocha');
const { Op } = require('sequelize');
const { Board } = require('../../src/models');
const { client, login, freshData } = require('./context');

describe('Boards API (/api/boards)', () => {
    const notice = { title: '휴강 안내', content: '다음 주 월요일은 휴강입니다.' };
    let admin, student, sample;
    before(async () => {
        const data = await freshData();
        sample = data.board;
        admin = await login('admin');
        student = await login('student');
    });

    // 목록과 팝업 검사가 다른 테스트의 등록·수정 결과를 물려받지 않게 한다.
    afterEach(async () => {
        await Board.destroy({ where: { id: { [Op.ne]: sample.id } } });
    });

    async function createNotice(options = {}) {
        const board = await Board.create({ ...notice, author_id: sample.author_id, ...options });
        return board.id;
    }

    it('POST /boards — 관리자만 공지 등록, 같은 등록 키 재시도는 한 번만 저장', async () => {
        assert.equal((await client()('POST', '/boards', { title: 'x', content: 'x' })).status, 401);
        assert.equal(
            (await student('POST', '/boards', { title: '불가', content: '불가' })).status,
            403,
        );
        assert.equal((await admin('POST', '/boards', { title: '', content: '내용' })).status, 400);

        const headers = { 'Idempotency-Key': 'board-test-1' };
        const created = await admin('POST', '/boards', notice, headers);
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.board.title, '휴강 안내');
        const retried = await admin('POST', '/boards', notice, headers);
        assert.equal(retried.json.board.id, created.json.board.id);
        assert.equal(await Board.count({ where: { title: notice.title } }), 1);
    });

    it('GET /boards — 공지 목록, 검색과 페이지 나누기', async () => {
        const boardId = await createNotice();
        assert.equal((await client()('GET', '/boards')).status, 401);
        const all = await student('GET', '/boards');
        assert.equal(all.status, 200);
        assert.deepEqual(all.json.boards.map((board) => board.title).sort(), [
            '학원 이용 안내',
            '휴강 안내',
        ]);
        const search = await student('GET', '/boards?q=' + encodeURIComponent('휴강'));
        assert.deepEqual(
            search.json.boards.map((board) => board.id),
            [boardId],
        );
        const page = await student('GET', '/boards?page=1&limit=1');
        assert.equal(page.status, 200);
        assert.equal(page.json.boards.length, 1);
        assert.equal(page.json.pagination.hasNext, true);
        assert.equal((await student('GET', '/boards?page=0')).status, 400);
    });

    it('GET /boards/:boardId — 공지 상세, 없는 공지 404', async () => {
        const boardId = await createNotice();
        const response = await student('GET', `/boards/${boardId}`);
        assert.equal(response.status, 200);
        assert.equal(response.json.board.content, '다음 주 월요일은 휴강입니다.');
        assert.equal((await student('GET', '/boards/999999')).status, 404);
    });

    it('PATCH /boards/:boardId — 공지 수정과 팝업 설정', async () => {
        const boardId = await createNotice();
        assert.equal((await student('PATCH', `/boards/${boardId}`, { title: '불가' })).status, 403);
        const edited = await admin('PATCH', `/boards/${boardId}`, {
            title: '휴강 안내(수정)',
            popupEnabled: true,
        });
        assert.equal(edited.status, 200, edited.json?.message);
        assert.equal(edited.json.board.title, '휴강 안내(수정)');
        assert.equal(edited.json.board.popup_enabled, true);
        assert.equal((await admin('PATCH', `/boards/${boardId}`, {})).status, 400);
    });

    it('GET /boards/popup — 팝업으로 띄울 최신 공지', async () => {
        const boardId = await createNotice({ popup_enabled: true });
        const response = await student('GET', '/boards/popup');
        assert.equal(response.status, 200);
        assert.equal(response.json.board.id, boardId);
        await admin('PATCH', `/boards/${boardId}`, { popupEnabled: false });
        assert.equal((await student('GET', '/boards/popup')).json.board, null);
    });

    it('PATCH /boards/:boardId/pin — 상단 고정·해제', async () => {
        const boardId = await createNotice();
        assert.equal(
            (await student('PATCH', `/boards/${boardId}/pin`, { isPinned: true })).status,
            403,
        );
        const pinned = await admin('PATCH', `/boards/${boardId}/pin`, { isPinned: true });
        assert.equal(pinned.status, 200, pinned.json?.message);
        assert.equal(pinned.json.board.is_pinned, true);
        const unpinned = await admin('PATCH', `/boards/${boardId}/pin`, { isPinned: false });
        assert.equal(unpinned.json.board.is_pinned, false);
    });

    it('DELETE /boards/:boardId — 공지 삭제', async () => {
        const boardId = await createNotice();
        assert.equal((await student('DELETE', `/boards/${boardId}`)).status, 403);
        assert.equal((await admin('DELETE', `/boards/${boardId}`)).status, 200);
        assert.equal((await admin('DELETE', `/boards/${boardId}`)).status, 404);
        assert.equal((await student('GET', `/boards/${boardId}`)).status, 404);
    });
});
