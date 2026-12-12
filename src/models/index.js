const { sequelize } = require('../database');
// 모델 파일은 주로 사용하는 src/modules 폴더와 같은 이름의 하위 폴더에 둔다.
// 테이블 이름은 각 파일의 tableName에 있다. (예: manager/group.js → student_groups)

// 회원 핵심 (auth·manager·user 모듈이 함께 사용)
const User = require('./user/user');
const Role = require('./user/role');
const MemberField = require('./user/member-field');

// 로그인·가입
const SocialAccount = require('./auth/social-account');
const WebSession = require('./auth/web-session');
const LoginAttempt = require('./auth/login-attempt');
const PasswordReset = require('./auth/password-reset');
const SignupCode = require('./auth/signup-code');

// 학원 관리
const ManagementPolicy = require('./manager/management-policy');
const Group = require('./manager/group');
const GroupMember = require('./manager/group-member');
const Broadcast = require('./manager/broadcast');
const BroadcastDelivery = require('./manager/broadcast-delivery');

// 강좌·강의
const Course = require('./courses/course');
const Lecture = require('./courses/lecture');
const LectureAccess = require('./courses/lecture-access');

// 공지
const Board = require('./boards/board');
const BoardSubmission = require('./boards/board-submission');
const Message = require('./notifications/message');
const Notification = require('./notifications/notification');

// 소개·Q&A
const Question = require('./info/question');

// 페이지 편집
const Page = require('./pages/page');
const PageImage = require('./pages/page-image');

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
    Message,
    Notification,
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
