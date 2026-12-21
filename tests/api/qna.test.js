// Q&A API: /api/info/qna
const assert = require('node:assert/strict');
const { describe, it, before } = require('mocha');
const { Question } = require('../../src/models');
const { client, classroomFixture } = require('./context');

describe('Q&A API (/api/info/qna)', () => {
    const question = { title: '숙제 질문', content: '3번 문제 풀이가 궁금합니다.' };
    let admin, student, viewer, studentId, adminId;
    before(async () => {
        ({ admin, student, viewer, studentId, adminId } = await classroomFixture());
    });

    // 각 테스트가 직접 사용할 비공개 질문을 준비한다.
    async function createQuestion(answer = null) {
        const { id } = await Question.create({
            ...question,
            user_id: studentId,
            is_private: true,
            answer,
            answered_by: answer ? adminId : null,
        });
        return { questionId: id, url: `/info/qna/${id}` };
    }

    it('POST /info/qna — 회원이 질문 등록, 빈 제목 400', async () => {
        assert.equal(
            (await client()('POST', '/info/qna', { title: 'x', content: 'x' })).status,
            401,
        );
        assert.equal(
            (await student('POST', '/info/qna', { title: '', content: '내용' })).status,
            400,
        );
        const created = await student('POST', '/info/qna', {
            ...question,
            isPrivate: true,
        });
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.question.title, '숙제 질문');
        assert.equal(created.json.question.is_private, true);
    });

    it('GET /info/qna — 질문 목록, 다른 학생의 비공개 질문은 보이지 않는다', async () => {
        const { questionId } = await createQuestion();
        const mine = await student('GET', '/info/qna');
        assert.equal(mine.status, 200);
        assert.ok(mine.json.questions.some((row) => row.id === questionId));
        const others = await viewer('GET', '/info/qna');
        assert.ok(!others.json.questions.some((row) => row.id === questionId));
        assert.ok(
            (await admin('GET', '/info/qna')).json.questions.some((row) => row.id === questionId),
        );
        const page = await student('GET', '/info/qna?page=1&limit=1');
        assert.equal(page.status, 200);
        assert.equal(page.json.questions.length, 1);
    });

    it('GET /info/qna?page= — 본인이 볼 수 있는 질문만 total로 센다', async () => {
        const total = async (request) =>
            (await request('GET', '/info/qna?page=1&limit=1')).json.pagination.total;
        const before = [await total(admin), await total(student), await total(viewer)];
        const { url } = await createQuestion();
        assert.deepEqual(
            [await total(admin), await total(student), await total(viewer)],
            [before[0] + 1, before[1] + 1, before[2]],
        );
        await student('DELETE', url);
        assert.equal(await total(admin), before[0]);
    });

    it('GET /info/qna/:questionId — 작성자·관리자만 비공개 질문을 연다', async () => {
        const { url } = await createQuestion();
        const response = await student('GET', url);
        assert.equal(response.status, 200);
        assert.equal(response.json.question.content, '3번 문제 풀이가 궁금합니다.');
        assert.equal((await viewer('GET', url)).status, 403);
        assert.equal((await admin('GET', url)).status, 200);
        assert.equal((await admin('GET', '/info/qna/999999')).status, 404);
    });

    it('PATCH /info/qna/:questionId — 작성자만 질문 수정', async () => {
        const { url } = await createQuestion();
        assert.equal((await viewer('PATCH', url, { title: '불가' })).status, 403);
        const edited = await student('PATCH', url, { title: '숙제 질문(수정)' });
        assert.equal(edited.status, 200, edited.json?.message);
        assert.equal((await student('GET', url)).json.question.title, '숙제 질문(수정)');
    });

    it('POST /info/qna/:questionId/answer — 관리자 답변 등록, 중복 등록 409', async () => {
        const { url } = await createQuestion();
        assert.equal((await student('POST', url + '/answer', { answer: '불가' })).status, 403);
        const answered = await admin('POST', url + '/answer', {
            answer: '풀이를 올려 두었습니다.',
        });
        assert.equal(answered.status, 201, answered.json?.message);
        assert.equal((await student('GET', url)).json.question.answer, '풀이를 올려 두었습니다.');
        assert.equal((await admin('POST', url + '/answer', { answer: '두 번째' })).status, 409);
    });

    it('PATCH /info/qna/:questionId/answer — 답변 수정', async () => {
        const { url } = await createQuestion('기존 답변');
        assert.equal((await student('PATCH', url + '/answer', { answer: '불가' })).status, 403);
        const edited = await admin('PATCH', url + '/answer', { answer: '수정한 답변' });
        assert.equal(edited.status, 200);
        assert.equal(edited.json.question.answer, '수정한 답변');
    });

    it('DELETE /info/qna/:questionId/answer — 답변 삭제, 없으면 404', async () => {
        const { url } = await createQuestion('기존 답변');
        assert.equal((await student('DELETE', url + '/answer')).status, 403);
        const removed = await admin('DELETE', url + '/answer');
        assert.equal(removed.status, 200);
        assert.deepEqual(removed.json, { message: '답변 삭제 완료' });
        assert.equal((await admin('DELETE', url + '/answer')).status, 404);
        assert.equal((await admin('PATCH', url + '/answer', { answer: '없음' })).status, 404);
    });

    it('DELETE /info/qna/:questionId — 작성자가 질문 삭제', async () => {
        const { url } = await createQuestion();
        assert.equal((await viewer('DELETE', url)).status, 403);
        assert.equal((await student('DELETE', url)).status, 200);
        assert.equal((await student('GET', url)).status, 404);
    });
});
