# 화면에서 서버까지 읽는 순서

```text
client/src/App.jsx               화면 주소 → React 페이지
  pages/manager/                 회원 관리 · 회원 그룹 · 가입/로그인 설정
  pages/courses/                 강좌 목록 · 강좌 상세 · 강의 재생 · 관리자 편집
  pages/RegisterPage.jsx         학생 가입
  shared/Layout.jsx              공통 헤더 · 좌측 메뉴 · 현재 위치 · 하단
  shared/site-navigation.js      주요 화면 메뉴 이름과 링크
  shared/components.jsx          공통 Page · Field · Form · DeleteButton
  shared/                        회원 입력칸 · 세션 상태 · HTTP 요청
src/app.js                       /api 주소 → Express 라우터
  modules/auth/                  가입 · 로그인 · 소셜 인증과 계정 연결
  modules/user/                  내 정보 · 공통 회원 항목 정책
  modules/manager/               회원 · 그룹 · 설정 변경 보호
  modules/courses/               강좌 · 하위 강의 · 시청 권한 · 업로드
  modules/boards/ · info/        공지 · Q&A
src/middleware/authorize.js     로그인·관리 권한 검사
src/models/                     테이블별 Sequelize 모델·관계
  index.js                      전체 모델 등록 → 관계 연결 → 내보내기
  attributes.js                 공통 열 정의
src/shared/media-files.js       업로드 디렉터리와 원본 파일 경로·정리
src/database.js                 MySQL 연결과 연결 풀
tests/                           기능별 Mocha 테스트
```

## 수정하려는 기능에서 출발하기

| 고치고 싶은 동작                | React에서 시작                                                                                                                       | 서버에서 이어 읽기                                                                                                                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 회원 승인·역할·학생별 시청 기간 | [회원 선택](../client/src/pages/manager/MemberManager.jsx), [시청 권한](../client/src/pages/manager/StudentAccess.jsx)               | [관리 라우터](../src/modules/manager/routes.js) → [회원 승인](../src/modules/manager/service.js) · [역할](../src/modules/manager/roles.service.js) · [학생별 시청 권한](../src/modules/manager/lecture-access.service.js)                    |
| 가입·로그인 옵션                | [설정 스위치](../client/src/pages/manager/MemberSettings.jsx), [로그인 화면](../client/src/pages/LoginPage.jsx)                      | [회원 항목 정책](../src/modules/user/member-fields.service.js) → [관리자 설정 저장·보호](../src/modules/manager/member-settings.service.js). 화면용 설정은 [인증 서비스](../src/modules/auth/service.js)의 `publicConfiguration`으로 읽는다. |
| 닉네임 중복 확인과 소셜 가입    | [가입 화면](../client/src/pages/RegisterPage.jsx), [공통 입력과 중복 확인](../client/src/shared/MemberFields.jsx)                    | [인증 API](../src/modules/auth/routes.js) → [닉네임 확인](../src/modules/auth/register.service.js) · [소셜 가입](../src/modules/auth/social.service.js)                                                                                      |
| 그룹 편성·강의 권한             | [그룹 편집](../client/src/pages/manager/GroupManager.jsx), [일괄 권한](../client/src/pages/manager/GroupAccess.jsx)                  | [그룹 라우터](../src/modules/manager/groups.routes.js) → [소속·권한 서비스](../src/modules/manager/groups.service.js)                                                                                                                        |
| 관리자에게 편집 버튼 표시       | [학생·원장 공용 강좌 페이지](../client/src/pages/courses/CoursesPage.jsx), [강좌 편집](../client/src/pages/courses/CourseEditor.jsx) | [강좌 라우터](../src/modules/courses/routes.js) → [강좌 서비스](../src/modules/courses/service.js)                                                                                                                                           |
| 영상 업로드·수정                | [강의 편집](../client/src/pages/courses/LectureEditor.jsx)                                                                           | [강의 라우터](../src/modules/courses/lectures/routes.js) → [강의 서비스](../src/modules/courses/lectures/service.js)                                                                                                                         |
| 영상 모듈 교체                  | [강의 시청 화면](../client/src/pages/courses/LecturePage.jsx) → [플레이어](../client/src/pages/courses/VideoPlayer.jsx)              | [권한 검사](../src/modules/courses/access.js) → [변환·미디어 파일](../src/modules/courses/video.js)                                                                                                                                          |

## 공지 등록부터 따라가기

```text
POST /api/boards
  app.js → boards/routes.js → boards/service.js의 create
    등록 키 있음 → BoardSubmission 확인 → 기존 공지 반환 또는 새 공지 저장
    등록 키 없음 → Board.create로 새 공지 저장
```

관리자가 같은 작성 내용을 다시 보내면 화면은 같은 `Idempotency-Key`를 사용한다. 등록 키 처리 코드는 `createBoardWithRetryKey`에서 읽을 수 있다. [공지 라우터](../src/modules/boards/routes.js) · [공지 서비스](../src/modules/boards/service.js) · [공지 등록 기록 모델](../src/models/boards/board-submission.js)

## 강좌 수정 요청 따라가기

**강좌 이름 수정**을 예로 든다. 원장님이 학생과 같은 강좌 상세에서 편집 모드를 켠다. `CourseEditor`에서 저장을 누르면 [공통 HTTP 함수](../client/src/shared/api.js)가 `PATCH /api/courses/:courseId`를 호출한다. 강좌 라우터는 [관리자 검사](../src/middleware/authorize.js)를 거쳐 서비스에 요청값을 전달한다. 서비스가 [Course 모델](../src/models/courses/course.js)로 저장하고 화면이 새 값을 읽는다. 학생에게는 편집 UI가 숨겨지며 같은 변경 API에도 권한 검사가 적용된다.

하연이가 플레이어를 바꿀 때 [VideoPlayer.jsx](../client/src/pages/courses/VideoPlayer.jsx)의 `src`, `format`, `onError` 입력을 유지하면 나머지 화면에서 같은 방식으로 재생할 수 있다. 영상 공급자를 바꿀 때에도 학생에게 재생 주소를 발급하는 API의 시청 권한 검사를 유지한다.

## 그룹 시청 권한 회수 따라가기

그룹 관리 화면은 기본으로 활성 학생을 보여 준다. **정지 학생 포함**을 켜면 회수할 정지 학생도 선택할 수 있다. [그룹 화면](../client/src/pages/manager/GroupManager.jsx) · [권한 선택](../client/src/pages/manager/GroupAccess.jsx)

```text
POST /api/manager/groups/:groupId/access
  groups.routes.js → groups.service.js의 editAccess
    grant  → 활성 학생의 시청 권한 저장
    revoke → 활성·정지 학생의 기존 시청 권한 삭제
```

두 작업 모두 선택한 학생이 해당 그룹에 속하는지 확인한다. 회원의 활성·정지 상태 변경과 그룹의 개별 시청 권한 회수는 각각 따로 적용된다. [그룹 라우터](../src/modules/manager/groups.routes.js) · [권한 서비스](../src/modules/manager/groups.service.js)

회원 정보 수정은 관리자와 본인 화면에서 [프로필 서비스](../src/modules/user/service.js)의 `edit`을 함께 쓴다. 로그인 설정을 여러 개 읽는 흐름은 [로그인 설정](../src/modules/auth/login-options.service.js)의 `readLoginSettings`에서 시작한다.

## 모델 폴더 읽기

`src/models/index.js`를 먼저 보고 수정할 테이블의 파일로 이동한다. 모델 파일은 주로 사용하는 `src/modules` 폴더와 같은 이름의 하위 폴더에 있다. 예를 들어 강좌 모델은 `modules/courses`가 쓰므로 `models/courses/`에 있다. 여러 모듈(auth·manager·user)이 함께 쓰는 회원·역할·회원 항목은 `models/user/`에 둔다. 파일 이름과 DB 테이블 이름이 다른 경우가 있으므로(예: `manager/group.js` → `student_groups`) 아래 표에서 확인한다. 각 파일은 `Sequelize.Model`을 상속한 클래스 하나를 내보낸다. `static init(sequelize)`는 열·테이블 이름·인덱스를 등록하고, 관계가 있는 모델의 `static associate(db)`는 외래키와 조회 관계를 연결한다.

| 모델 파일                                                                    | 클래스              | DB 테이블                   |
| ---------------------------------------------------------------------------- | ------------------- | --------------------------- |
| [user/user.js](../src/models/user/user.js)                                   | `User`              | `users`                     |
| [user/role.js](../src/models/user/role.js)                                   | `Role`              | `roles`                     |
| [user/member-field.js](../src/models/user/member-field.js)                   | `MemberField`       | `member_fields`             |
| [auth/web-session.js](../src/models/auth/web-session.js)                     | `WebSession`        | `web_sessions`              |
| [auth/login-attempt.js](../src/models/auth/login-attempt.js)                 | `LoginAttempt`      | `login_attempts`            |
| [auth/social-account.js](../src/models/auth/social-account.js)               | `SocialAccount`     | `social_accounts`           |
| [auth/password-reset.js](../src/models/auth/password-reset.js)               | `PasswordReset`     | `password_resets`           |
| [auth/signup-code.js](../src/models/auth/signup-code.js)                     | `SignupCode`        | `signup_codes`              |
| [manager/management-policy.js](../src/models/manager/management-policy.js)   | `ManagementPolicy`  | `management_policies`       |
| [manager/group.js](../src/models/manager/group.js)                           | `Group`             | `student_groups`            |
| [manager/group-member.js](../src/models/manager/group-member.js)             | `GroupMember`       | `group_members`             |
| [manager/broadcast.js](../src/models/manager/broadcast.js)                   | `Broadcast`         | `mail_broadcasts`           |
| [manager/broadcast-delivery.js](../src/models/manager/broadcast-delivery.js) | `BroadcastDelivery` | `mail_broadcast_deliveries` |
| [courses/course.js](../src/models/courses/course.js)                         | `Course`            | `courses`                   |
| [courses/lecture.js](../src/models/courses/lecture.js)                       | `Lecture`           | `lectures`                  |
| [courses/lecture-access.js](../src/models/courses/lecture-access.js)         | `LectureAccess`     | `lecture_access`            |
| [boards/board.js](../src/models/boards/board.js)                             | `Board`             | `boards`                    |
| [boards/board-submission.js](../src/models/boards/board-submission.js)       | `BoardSubmission`   | `board_submissions`         |
| [info/question.js](../src/models/info/question.js)                           | `Question`          | `questions`                 |
| [pages/page.js](../src/models/pages/page.js)                                 | `Page`              | `site_pages`                |
| [pages/page-image.js](../src/models/pages/page-image.js)                     | `PageImage`         | `page_images`               |

[index.js](../src/models/index.js)는 [database.js](../src/database.js)의 연결을 공유하고, **모든 모델의 `init`을 마친 뒤 `associate`를 호출**한다. 모델끼리 직접 `require`하지 않고 전달받은 `db.User`, `db.Course` 등으로 관계를 연결하므로 서로 불러오는 순서에 의존하지 않는다. [attributes.js](../src/models/attributes.js)는 여러 모델이 쓰는 기본키·필수값·생성 시각의 열 정의를 모은다.

서비스의 `require('../../models')`는 이 폴더의 `index.js`를 읽는다. 따라서 서비스에서 쓰는 `User.findByPk`, `Course.create` 등의 호출은 그대로 유지된다. 실제 테이블 준비는 [마이그레이션](../database/migrate.js)이 담당하며 `init`은 DB에 테이블을 만드는 작업이 아니다.

## 데이터 관계

현재 모델 21개를 기능별로 묶었다. 페이지 원문 안의 사진은 URL로 참조하므로 같은 사진을 여러 페이지에서 쓸 수 있다.

| 기능 묶음               | 테이블                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 회원·인증               | `users`, `roles`, `social_accounts`, `member_fields`, `signup_codes`, `password_resets`, `web_sessions`, `login_attempts` |
| 학원 관리 정책          | `management_policies`                                                                                                     |
| 페이지 편집             | `site_pages`, `page_images`                                                                                               |
| 회원 그룹               | `student_groups`, `group_members`                                                                                         |
| 강좌·시청 권한          | `courses`, `lectures`, `lecture_access`                                                                                   |
| 게시판                  | `boards`, `board_submissions`, `questions`                                                                                |
| 보존된 메일 발송 데이터 | `mail_broadcasts`, `mail_broadcast_deliveries`                                                                            |

```mermaid
erDiagram
    roles ||--o{ users : "역할"
    users |o--o| management_policies : "마스터 계정"
    users ||--o{ social_accounts : "카카오·구글 연결"
    users ||--o{ group_members : "회원의 소속"
    student_groups ||--o{ group_members : "그룹의 회원"
    courses ||--o{ lectures : "강좌 안의 강의"
    users ||--o{ lecture_access : "학생별 허용"
    lectures ||--o{ lecture_access : "허용된 강의"
    users |o--o{ questions : "질문 작성자"
    users |o--o{ boards : "공지 작성자"
    boards |o--o{ board_submissions : "공지 등록 재시도"
    users ||--o{ password_resets : "초기화 토큰"
    mail_broadcasts ||--o{ mail_broadcast_deliveries : "수신자별 처리 결과"
```

`social_accounts`는 `provider`로 카카오·구글을 구분하고, 외부 앱·계정 식별자와 내부 회원 번호를 연결한다. 두 공급자는 같은 [계정 저장 함수](../src/modules/auth/social.repository.js)를 쓰며 외부 인증 서버와 통신하는 `kakao.client.js`, `google.client.js`는 각 공급자의 규칙을 담당한다.

`group_members`는 학생과 반의 소속 관계를 저장한다. 일괄 부여 결과는 `lecture_access`에 저장되고 이전 메일 발송의 요청과 결과는 `mail_broadcasts`, `mail_broadcast_deliveries`에 저장된다.

member_fields는 사이트 전체의 회원 항목 정책이다. 회원별 권한과는 별개이며 가입·프로필·관리자 응답이 같은 설정을 읽는다.

현재 가입과 비밀번호 복구는 연결된 소셜 인증 흐름을 사용한다. `signup_codes`와 `password_resets`는 이전 인증 데이터를 보존한다.

`login_attempts`에는 로그인 시도 횟수와 만료 시각이 저장된다. 같은 회원의 아이디와 이메일은 시도 횟수를 공유한다. `board_submissions`는 공지 등록 키의 해시와 공지 번호를 연결해 같은 제출을 재시도해도 공지가 중복되지 않게 한다. 원본 공지를 삭제하면 연결된 공지 번호만 비운다.

## 강좌 아래에 강의 라우터를 연결하는 이유

`courses/routes.js`의 `router.use('/:courseId/lectures', ...)`가 강의 Router를 연결한다. 따라서 주소는 `/api/courses/1/lectures/2`지만 코드는 강좌 함수와 강의 함수로 나뉜다. `mergeParams:true`로 상위 courseId를 전달하고 서버에서 해당 강의가 그 강좌에 속하는지도 검사한다.

## 학원 소개 한 문장을 고치려면

`Page → PageEditor → GutenbergEditor → PageEditor의 저장 → PUT /api/pages/info → pages/routes.js → pages/service.js → Page 모델(site_pages)` 순서다. [편집기](../client/src/shared/page-editor/GutenbergEditor.jsx)는 글과 사진을 다룬다. [PageEditor](../client/src/shared/page-editor/PageEditor.jsx)가 미리보기와 저장 요청을 맡고 Express가 권한과 버전을 검사한다. 사진 형식과 용량은 [공통 사진 규칙](../shared/page-images.mjs)에서 정한다. 사진은 [PageImage 모델](../src/models/pages/page-image.js)에 메타데이터를 두고 실제 파일은 전용 사진 폴더에 저장한다. [파일별 역할](page-editor.md) · [기존 데이터 옮기기](pages-migration.md)
