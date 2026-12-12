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
    Broadcast,
    BroadcastDelivery,
    PasswordReset,
    SignupCode,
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
const { initialize } = require('./seed');

async function resetData() {
    assert.equal(sequelize.config.database, 'mathsite_test');
    assert.ok(['localhost', '127.0.0.1'].includes(sequelize.config.host));
    await initialize();
    await ManagementPolicy.update({ master_user_id: null }, { where: { id: 1 } });
    for (const model of [
        Page,
        PageImage,
        WebSession,
        LoginAttempt,
        SocialAccount,
        MemberField,
        GroupMember,
        Group,
        BroadcastDelivery,
        Broadcast,
        PasswordReset,
        SignupCode,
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
    await initialize();
}

module.exports = { resetData };
