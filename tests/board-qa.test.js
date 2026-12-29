const { after, before, describe, it } = require('mocha');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once, EventEmitter } = require('node:events');
const path = require('node:path');
require('./database-env');
process.env.TEST_PASSWORD = randomUUID();
process.env.SESSION_SECRET = randomUUID();
process.env.DB_CONNECTION_LIMIT = '4';
process.env.UPLOAD_DIR = path.resolve('.local/test-board-qa-uploads');

const { Board, Question, sequelize } = require('../src/models');
const app = require('../src/app');
const { client } = require('./http-client');
const { resetData } = require('./reset-data');

describe('공지·Q&A 저장과 페이지 호환', function () {
    let server, admin;

    before(async () => {
        await resetData();
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        admin = client(() => 'http://127.0.0.1:' + server.address().port);
        const login = await admin('POST', '/auth/admin/login', {
            email: 'admin@mathsite.local',
            password: process.env.TEST_PASSWORD,
        });
        assert.equal(login.status, 200);
    });

    after(async () => {
        if (server) {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        }
        await sequelize.close();
    });

    async function createBoard(title, isPinned = false) {
        const result = await admin('POST', '/boards', { title, content: '검증용 공지', isPinned });
        assert.equal(result.status, 201);
        return result.json.board;
    }

    it('같은 공지 등록 키를 동시에 재시도해도 한 건만 생성하며 기존 응답을 유지한다', async () => {
        const body = { title: '중복 등록 확인 ' + randomUUID(), content: '합성 공지' };
        const headers = { 'Idempotency-Key': randomUUID() };
        const results = await Promise.all([
            admin('POST', '/boards', body, headers),
            admin('POST', '/boards', body, headers),
        ]);
        const first = results[0];
        assert.equal(first.status, 201, first.json?.message);
        assert.deepEqual(results[1].json, first.json);
        assert.equal(results[1].status, 201);
        assert.equal(await Board.count({ where: { title: body.title } }), 1);
        assert.equal(
            (await admin('POST', '/boards', { ...body, content: '다른 요청' }, headers)).status,
            409,
        );
        const legacy = await admin('POST', '/boards', body);
        assert.equal(legacy.status, 201);
        assert.notEqual(legacy.json.board.id, first.json.board.id);
        assert.deepEqual(
            Object.keys(first.json.board).sort(),
            Object.keys(legacy.json.board).sort(),
        );
        assert.equal((await admin('DELETE', '/boards/' + first.json.board.id)).status, 200);
        assert.equal((await admin('POST', '/boards', body, headers)).status, 409);
        assert.equal(await Board.count({ where: { title: body.title } }), 1);
        await admin('DELETE', '/boards/' + legacy.json.board.id);
    });

    it('일시적인 DB 잠금 충돌은 기존 응답 형식으로 재시도 가능한 503을 반환한다', async () => {
        const hook = 'mock-recoverable-database-lock';
        Board.addHook('beforeFind', hook, () => {
            const error = new Error('synthetic lock');
            error.original = { code: 'ER_LOCK_DEADLOCK' };
            throw error;
        });
        try {
            const response = await admin('GET', '/boards/popup');
            assert.equal(response.status, 503);
            assert.ok(Number(response.headers.get('retry-after')) > 0);
            assert.equal(typeof response.json.message, 'string');
        } finally {
            Board.removeHook('beforeFind', hook);
        }
        assert.equal((await admin('GET', '/boards/popup')).status, 200);
    });

    // DB의 삭제를 열어 둔 상태에서 수정 API가 같은 행을 잠그는지 확인한다.
    async function editWhileDeleting(model, id, startDeletion, endpoint, body) {
        const transaction = await sequelize.transaction();
        const events = new EventEmitter();
        const hook = 'board-qa-concurrent-delete';
        let request;
        try {
            await startDeletion(transaction);
            const found = once(events, 'find', { signal: AbortSignal.timeout(3000) });
            model.addHook('beforeFind', hook, (options) => {
                if (options.where?.id === id) events.emit('find', options.lock);
            });
            request = admin('PATCH', endpoint, body);
            const [lock] = await found;
            assert.equal(lock, transaction.LOCK.UPDATE);
            await transaction.commit();
            return await request;
        } finally {
            model.removeHook('beforeFind', hook);
            if (!transaction.finished) await transaction.rollback();
            if (request) await request.catch(() => {});
        }
    }

    it('질문 수정은 유효한 필드가 필요하며 삭제가 먼저 끝나면 404다', async () => {
        const created = await admin('POST', '/info/qna', {
            title: '작성자 질문',
            content: '합성 본문',
        });
        assert.equal(created.status, 201);
        const id = created.json.question.id;
        const url = '/info/qna/' + id;
        for (const body of [{}, { titel: '오타' }])
            assert.equal((await admin('PATCH', url, body)).status, 400);
        const unchanged = await admin('PATCH', url, { title: '작성자 질문', extra: true });
        assert.equal(unchanged.status, 200);
        assert.equal(unchanged.json.question.title, '작성자 질문');
        const result = await editWhileDeleting(
            Question,
            id,
            (transaction) => Question.destroy({ where: { id }, transaction }),
            url,
            { title: '늦은 수정' },
        );
        assert.equal(result.status, 404);
        assert.equal((await admin('GET', url)).status, 404);
    });

    it('동시 삭제로 답변이 사라지면 늦은 수정은 404이고 삭제 상태가 유지된다', async () => {
        const created = await admin('POST', '/info/qna', {
            title: '충돌 질문',
            content: '시험 자료',
        });
        const id = created.json.question.id;
        const url = '/info/qna/' + id + '/answer';
        assert.equal((await admin('POST', url, { answer: '기존 답변' })).status, 201);
        const result = await editWhileDeleting(
            Question,
            id,
            (transaction) =>
                Question.update(
                    { answer: null, answered_by: null },
                    { where: { id }, transaction },
                ),
            url,
            { answer: '늦게 끝난 수정' },
        );
        assert.equal(result.status, 404);
        assert.equal((await Question.findByPk(id)).answer, null);
    });

    it('동시 삭제된 공지 수정은 404이고 두 번째 삭제도 404다', async () => {
        const { id } = await createBoard('동시 삭제 공지');
        const url = '/boards/' + id;
        const result = await editWhileDeleting(
            Board,
            id,
            (transaction) => Board.destroy({ where: { id }, transaction }),
            url,
            { title: '동시 수정' },
        );
        assert.equal(result.status, 404);
        assert.equal((await admin('DELETE', url)).status, 404);
    });

    it('페이지 사이 새 고정·일반 공지가 생기거나 기준 공지가 삭제되어도 중복하지 않는다', async () => {
        const pinned = await createBoard('커서 검증 고정', true);
        const old = await createBoard('커서 검증 일반');
        const first = await admin('GET', '/boards?q=커서%20검증&cursor=start&page=1&limit=1');
        assert.equal(first.status, 200);
        assert.deepEqual(
            first.json.boards.map(({ id }) => id),
            [pinned.id],
        );
        const pinnedCursor = first.json.pagination.nextCursor;
        assert.ok(pinnedCursor);

        await createBoard('커서 검증 새 고정', true);
        const added = await createBoard('커서 검증 새 일반');
        await admin('DELETE', '/boards/' + pinned.id);
        const second = await admin(
            'GET',
            '/boards?q=커서%20검증&cursor=' + pinnedCursor + '&page=2&limit=1',
        );
        assert.deepEqual(
            second.json.boards.map(({ id }) => id),
            [added.id],
        );
        const third = await admin(
            'GET',
            '/boards?q=커서%20검증&cursor=' + second.json.pagination.nextCursor + '&page=3&limit=1',
        );
        assert.deepEqual(
            third.json.boards.map(({ id }) => id),
            [old.id],
        );
        assert.equal(third.json.pagination.hasNext, false);
        assert.equal(third.json.pagination.nextCursor, null);
    });

    async function loadPage(q, cursor, page = 1) {
        const params = new URLSearchParams({ q, cursor, page, limit: 1 });
        const result = await admin('GET', '/boards?' + params);
        assert.equal(result.status, 200);
        return result.json;
    }

    it('삭제한 공지를 건너뛰지 않는 순서 번호를 쪽마다 이어서 보낸다', async () => {
        const last = await createBoard('순서 번호 일반 A');
        const removed = await createBoard('순서 번호 일반 B');
        await createBoard('순서 번호 일반 C');
        const pinned = await createBoard('순서 번호 고정', true);
        await admin('DELETE', '/boards/' + removed.id);

        const first = await loadPage('순서 번호', 'start');
        assert.equal(first.boards[0].id, pinned.id);
        assert.equal(first.pagination.startNumber, 3);
        const second = await loadPage('순서 번호', first.pagination.nextCursor, 2);
        assert.equal(second.pagination.startNumber, 2);
        const third = await loadPage('순서 번호', second.pagination.nextCursor, 3);
        assert.equal(third.boards[0].id, last.id);
        assert.equal(third.pagination.startNumber, 1);
    });

    it('앞 페이지의 고정 공지를 다른 곳에서 해제하면 첫 페이지로 돌아간다', async () => {
        const pinned = await createBoard('고정 해제 시나리오 고정', true);
        const regular = await createBoard('고정 해제 시나리오 일반');
        const first = await loadPage('고정 해제 시나리오', 'start');
        assert.equal(first.boards[0].id, pinned.id);

        await admin('PATCH', '/boards/' + pinned.id + '/pin', { isPinned: false });
        const refreshed = await loadPage('고정 해제 시나리오', first.pagination.nextCursor, 2);
        assert.equal(refreshed.pagination.restarted, true);
        assert.equal(refreshed.pagination.page, 1);
        assert.equal(refreshed.boards[0].id, regular.id);
        const next = await loadPage('고정 해제 시나리오', refreshed.pagination.nextCursor, 2);
        assert.equal(next.pagination.restarted, undefined);
        assert.equal(next.boards[0].id, pinned.id);
    });

    it('이전 페이지 공지가 바뀌거나 일반 공지가 고정돼도 새 순서로 다시 시작한다', async () => {
        const secondPinned = await createBoard('순서 변경 검증 고정 A', true);
        const firstPinned = await createBoard('순서 변경 검증 고정 B', true);
        const regular = await createBoard('순서 변경 검증 일반');
        const first = await loadPage('순서 변경 검증', 'start');
        assert.equal(first.boards[0].id, firstPinned.id);
        const second = await loadPage('순서 변경 검증', first.pagination.nextCursor, 2);
        assert.equal(second.boards[0].id, secondPinned.id);

        await admin('PATCH', '/boards/' + firstPinned.id + '/pin', { isPinned: false });
        const refreshed = await loadPage('순서 변경 검증', second.pagination.nextCursor, 3);
        assert.equal(refreshed.pagination.page, 1);
        assert.equal(refreshed.pagination.restarted, true);
        assert.equal(refreshed.boards[0].id, secondPinned.id);

        await admin('PATCH', '/boards/' + regular.id + '/pin', { isPinned: true });
        const promoted = await loadPage('순서 변경 검증', refreshed.pagination.nextCursor, 2);
        assert.equal(promoted.pagination.page, 1);
        assert.equal(promoted.pagination.restarted, true);
        assert.equal(promoted.boards[0].id, regular.id);
    });

    it('기존 전체·페이지 응답은 같은 형태이며 새 커서는 형식과 범위를 검증한다', async () => {
        const all = await admin('GET', '/boards');
        assert.deepEqual(Object.keys(all.json), ['boards']);
        assert.ok(all.json.boards[0].content);
        const page = await admin('GET', '/boards?page=1&limit=1');
        assert.deepEqual(Object.keys(page.json.pagination).sort(), [
            'count',
            'hasNext',
            'limit',
            'page',
        ]);
        assert.deepEqual(Object.keys(page.json.boards[0]).sort(), ['id', 'is_pinned', 'title']);
        assert.equal((await admin('GET', '/boards?cursor=invalid')).status, 400);
        const oldCursor = await admin('GET', '/boards?cursor=1-25&page=2&limit=1');
        assert.equal(oldCursor.status, 200);
        assert.equal(oldCursor.json.pagination.restarted, true);
        assert.equal(oldCursor.json.pagination.page, 1);
        assert.equal((await admin('GET', '/boards?cursor=start&limit=101')).status, 400);
    });

    it('공지 검색이 퍼센트·밑줄·역슬래시를 문자 그대로 비교한다', async () => {
        const literal = await createBoard('CASE 100%_A\\끝');
        await createBoard('CASE 100점XA끝');
        for (const search of ['100%', '_A', '\\끝', 'case 100%']) {
            const query = '?q=' + encodeURIComponent(search);
            for (const page of ['', '&cursor=start']) {
                const result = await admin('GET', '/boards' + query + page);
                assert.equal(result.status, 200);
                assert.deepEqual(
                    result.json.boards.map(({ id }) => id),
                    [literal.id],
                );
            }
        }
    });

    it('빈 수정·지원하지 않는 항목은 400이고 기존 유효한 수정·고정은 동작한다', async () => {
        const old = await createBoard('입력 검증 공지');
        const url = '/boards/' + old.id;
        for (const body of [{}, { typoTitle: '오타' }, []])
            assert.equal((await admin('PATCH', url, body)).status, 400);
        const same = await admin('PATCH', url, { title: old.title, extra: '기존 호환' });
        assert.equal(same.status, 200);
        const updated = await admin('PATCH', url + '/pin', { isPinned: true });
        assert.equal(updated.status, 200);
        assert.equal(updated.json.board.is_pinned, true);
    });
});
