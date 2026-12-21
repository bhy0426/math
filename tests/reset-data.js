const assert = require('node:assert/strict');
const {
    sequelize,
    SocialAccount,
    WebSession,
    LoginAttempt,
    ManagementPolicy,
    MemberField,
    Group,
    GroupMember,
    LectureAccess,
    Question,
    Board,
    BoardSubmission,
    Notification,
    Message,
    Lecture,
    Course,
    User,
    Role,
    Page,
    PageImage,
} = require('../src/models');
const { seedData } = require('./seed');

const { migrate } = require('../database/migrate');

let schemaReady;
async function resetData() {
    assert.equal(sequelize.config.database, 'mathsite_test');
    assert.ok(['localhost', '127.0.0.1'].includes(sequelize.config.host));
    // 한 번의 테스트 실행에서는 테이블을 한 번만 준비한다.
    schemaReady ??= migrate();
    await schemaReady;
    for (const model of [
        ManagementPolicy,
        Page,
        PageImage,
        WebSession,
        LoginAttempt,
        SocialAccount,
        MemberField,
        GroupMember,
        Group,
        LectureAccess,
        Question,
        Notification,
        Message,
        BoardSubmission,
        Board,
        Lecture,
        Course,
        User,
        Role,
    ])
        await model.destroy({ where: {} });
    return seedData();
}

module.exports = { resetData };
