const { sequelize } = require('../database');
const Role = require('./role');
const User = require('./user');
const ManagementPolicy = require('./management-policy');
const SocialAccount = require('./social-account');
const WebSession = require('./web-session');
const LoginAttempt = require('./login-attempt');
const MemberField = require('./member-field');
const Group = require('./group');
const GroupMember = require('./group-member');
const Broadcast = require('./broadcast');
const BroadcastDelivery = require('./broadcast-delivery');
const Course = require('./course');
const Lecture = require('./lecture');
const LectureAccess = require('./lecture-access');
const Board = require('./board');
const BoardSubmission = require('./board-submission');
const Question = require('./question');
const PasswordReset = require('./password-reset');
const SignupCode = require('./signup-code');
const Page = require('./page');
const PageImage = require('./page-image');

// 참조되는 모델부터 등록한다. 기존 DB 준비 코드도 이 순서로 모델을 읽는다.
const models = {
    Role,
    User,
    ManagementPolicy,
    SocialAccount,
    WebSession,
    LoginAttempt,
    MemberField,
    Group,
    GroupMember,
    Broadcast,
    BroadcastDelivery,
    Course,
    Lecture,
    LectureAccess,
    Board,
    BoardSubmission,
    Question,
    PasswordReset,
    SignupCode,
    Page,
    PageImage,
};

for (const model of Object.values(models)) model.init(sequelize);
// 모든 모델의 등록이 끝난 뒤 외래키와 조회 관계를 연결한다.
for (const model of Object.values(models)) {
    if (typeof model.associate === 'function') model.associate(models);
}

module.exports = { sequelize, ...models };
