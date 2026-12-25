const { Op } = require('sequelize');
const { sequelize, Question } = require('../../models');
const {
    parseRequiredText,
    parsePositiveInteger,
    parseBoolean,
    fail,
} = require('../../shared/helpers');

const { listPage } = require('../../shared/list-page');

async function getQuestion(questionId, user, options) {
    const question = await Question.findByPk(parsePositiveInteger(questionId), options);
    if (!question) fail(404, '질문이 없습니다.');
    if (!user.canManage && question.is_private && question.user_id !== user.id)
        fail(403, '비공개 질문입니다.');
    return question;
}
function questionScope(user) {
    return user.canManage ? {} : { [Op.or]: [{ is_private: false }, { user_id: user.id }] };
}

async function list(user, query = {}) {
    const where = questionScope(user);
    const options = { where, order: [['id', 'DESC']] };
    const result = await listPage(Question, 'questions', query, options, ['id', 'title']);
    // 화면에서 순서 번호를 매길 수 있도록 볼 수 있는 질문의 전체 개수를 함께 보낸다.
    if (result.pagination) result.pagination.total = await Question.count({ where });
    return result;
}
async function create(body, user) {
    const question = await Question.create({
        user_id: user.id,
        title: parseRequiredText(body.title, '질문 제목'),
        content: parseRequiredText(body.content, '질문 내용', 10000),
        is_private: body.isPrivate === undefined ? true : parseBoolean(body.isPrivate),
        answer: null,
    });
    return { message: '질문 등록 완료', question };
}
async function detail(questionId, user) {
    return { question: await getQuestion(questionId, user) };
}
async function edit(questionId, body, user) {
    const question = await sequelize.transaction(async (transaction) => {
        const current = await getQuestion(questionId, user, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (current.user_id !== user.id) fail(403, '작성자만 질문을 수정할 수 있습니다.');
        const changes = {};
        if (body.title !== undefined) changes.title = parseRequiredText(body.title, '질문 제목');
        if (body.content !== undefined)
            changes.content = parseRequiredText(body.content, '질문 내용', 10000);
        if (body.isPrivate !== undefined) changes.is_private = parseBoolean(body.isPrivate);
        if (!Object.keys(changes).length) fail(400, '수정할 질문 항목을 입력하세요.');
        return current.update(changes, { transaction });
    });
    return { message: '질문 수정 완료', question };
}
async function remove(questionId, user) {
    const question = await getQuestion(questionId, user);
    if (question.user_id !== user.id && !user.canManage)
        fail(403, '작성자 또는 관리자만 삭제할 수 있습니다.');
    await question.destroy();
    return { message: '질문 삭제 완료' };
}
// 답변은 관리자만 다룬다(routes.js의 requireManagementAccess). 등록·수정·삭제를 함수 하나씩 맡는다.

// 답변 상태를 읽고 저장하는 동안 다른 수정·삭제 요청은 기다린다.
async function updateAnswer(questionId, user, changes) {
    return sequelize.transaction(async (transaction) => {
        const question = await getQuestion(questionId, user, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (question.answer === null) fail(404, '등록된 답변이 없습니다.');
        return question.update(changes, { transaction });
    });
}
async function createAnswer(questionId, body, user) {
    const id = parsePositiveInteger(questionId);
    const answer = parseRequiredText(body.answer, '답변', 10000);
    const question = await sequelize.transaction(async (transaction) => {
        const [saved] = await Question.update(
            { answer, answered_by: user.id },
            { where: { id, answer: null }, transaction },
        );
        const current = await getQuestion(id, user, { transaction });
        if (!saved) fail(409, '이미 답변이 있습니다. 수정 API를 사용하세요.');
        return current;
    });
    return { message: '답변 등록 완료', question };
}
async function editAnswer(questionId, body, user) {
    const question = await updateAnswer(questionId, user, {
        answer: parseRequiredText(body.answer, '답변', 10000),
        answered_by: user.id,
    });
    return { message: '답변 수정 완료', question };
}
async function removeAnswer(questionId, user) {
    await updateAnswer(questionId, user, { answer: null, answered_by: null });
    return { message: '답변 삭제 완료' };
}

module.exports = {
    list,
    create,
    detail,
    edit,
    remove,
    createAnswer,
    editAnswer,
    removeAnswer,
    questionScope,
};
