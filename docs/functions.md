# 기능별 파일·함수 안내

코드를 처음 읽을 때는 [코드 읽는 순서](code-map.md)부터 시작한다. 이 문서는 **어떤 동작을 바꾸려면 어디를 열어야 하는지** 찾을 때 쓴다. 요청 주소와 응답 형식은 [API 목록](API.md)에 있다.

## 공통 요청 흐름

1. 브라우저가 열 경로를 `App`에서 찾는다. `RequireUser`는 로그인이 필요한 화면을 감싸고, `AuthProvider`는 현재 사용자와 활성 회원 항목을 화면에 전달한다. [화면 진입점](../client/src/main.jsx) · [화면 경로](../client/src/App.jsx) · [로그인 상태](../client/src/shared/auth.jsx)
2. 화면에서 `api(method, path, body)`를 호출하면 공통 함수가 `/api`를 붙여 요청한다. `useResource`는 조회와 새로고침, `useAction`은 버튼 작업의 진행·결과를 맡는다. [요청 함수](../client/src/shared/api.js) · [조회·저장 상태](../client/src/shared/hooks.js)
3. Express가 주소를 기능별 라우터에 연결한다. `currentUser`는 세션에서 회원을 찾고 `requireLogin`, `requireManagementAccess`는 실제 API 접근을 검사한다. 각 라우터가 같은 폴더의 서비스 함수에 값을 넘기고, 서비스가 Sequelize 모델로 데이터를 읽거나 저장한다. [API 연결](../src/app.js) · [세션 확인](../src/middleware/session-user.js) · [공통 권한 검사](../src/middleware/authorize.js) · [입력 검사](../src/shared/helpers.js) · [DB 모델 모음](../src/models/index.js)

## 가입·로그인·내 정보

| 바꾸려는 동작            | 읽을 함수                                                                                                                                                                                                                                        | 파일                                                                                                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 가입 방법 선택           | `RegisterPage`는 카카오·구글 인증과 닉네임 입력 화면을 연결한다.                                                                                                                                                                                 | [회원가입 화면](../client/src/pages/RegisterPage.jsx)                                                                                                                                                                                     |
| 입력값 옆 중복 확인      | `MemberFields`는 가입·내 정보·관리자 수정이 공유한다. 가입 시의 `RegistrationField`가 `check`로 현재 값을 조회하고, 값이 바뀌면 `clear`로 확인 결과를 지운다. `useRegistrationChecks`의 `requireChecks`가 제출 전 입력값과 확인한 값을 대조한다. | [공통 회원 입력칸](../client/src/shared/MemberFields.jsx)                                                                                                                                                                                 |
| 중복 조회와 가입 확정    | `checkAvailability`가 닉네임을 미리 검사한다. 소셜 서비스의 `register`는 같은 브라우저에서 인증했는지와 닉네임의 중복 여부를 확인한 뒤 승인 대기 학생을 생성한다.                                                                                | [중복 확인](../src/modules/auth/register.service.js) · [소셜 가입](../src/modules/auth/social.service.js)                                                                                                                                 |
| 비밀번호 로그인·로그아웃 | `login`은 활성 로그인 항목과 승인 상태를 검사한다. `verifyPassword`·`hashPassword`는 비밀번호를 검증·저장하고, `loginSession`은 인증이 끝난 회원의 세션을 만든다. 같은 계정의 아이디와 이메일은 MySQL에 저장된 시도 횟수를 공유한다.             | [로그인 화면](../client/src/pages/LoginPage.jsx) · [인증 서비스](../src/modules/auth/service.js) · [비밀번호](../src/modules/auth/password.js) · [시도 제한](../src/modules/auth/login-limit.js) · [세션](../src/modules/auth/session.js) |
| 비밀번호 복구            | `recoveryStatus`와 `reset`은 연결된 소셜 계정에 대한 복구 인증과 새 비밀번호 저장을 처리한다.                                                                                                                                                    | [복구 화면](../client/src/pages/ResetPage.jsx) · [복구 서비스](../src/modules/auth/service.js)                                                                                                                                            |
| 내 정보 읽기·수정        | `findUser`가 회원과 역할을 조회하고 `publicUser`가 공개 가능한 값을 고른다. `profileChanges`가 바뀐 값만 보내고 `edit`가 활성 항목을 검사해 저장한다.                                                                                            | [내 정보](../client/src/pages/ProfilePage.jsx) · [계정 조회](../src/modules/user/account.js) · [내 정보 라우터](../src/modules/user/routes.js) · [저장 함수](../src/modules/user/service.js)                                              |

카카오·구글은 `createSocialService`의 `start`, `callback`, `register`를 공유한다. `callback`은 외부 인증을 확인하고 `resolveAccount`가 트랜잭션 안에서 계정 상태와 다음 화면을 결정한다. 커밋한 후 세션을 발급한다. 계정 저장도 `createSocialRepository(provider)`가 만드는 `findAccount`, `hasConnection`, `hasAnyConnection`, `linkAccount`, `createLink`를 공유한다. 이 함수들이 `SocialAccount` 모델에 공급자·앱·외부 계정과 내부 회원의 연결을 저장한다. 한 제공자만 고칠 때는 해당 행에서 요청 주소·설정·외부 통신·계정 연결 순으로 읽는다. [공통 소셜 인증](../src/modules/auth/social.service.js)

소셜 사용 체크는 [로그인 수단 정책](../src/modules/auth/login-options.service.js)의 `listProviderOptions`·`requireProvider`·`requireProviderProof`에서 읽고 검사한다. [설정 저장](../src/modules/manager/member-settings.service.js)의 `checkRemainingLogin`은 마지막 로그인/복구 수단이 사라질 회원이 없는지 확인한다. 화면은 [SocialProviders](../client/src/shared/SocialProviders.jsx)의 공통 버튼과 훅을 로그인·가입·연동·복구에서 공유한다. 조건표와 DB 추가 열은 [소셜 설정 안내](social-login.md)에 있다.

| 제공자 | 파일                                                                                                                                                                                                                                                                                          |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 카카오 | [라우터](../src/modules/auth/social.routes.js) · [공급자별 서비스 구성](../src/modules/auth/social-provider-services.js) · [설정](../src/modules/auth/social.config.js) · [인증 코드 교환](../src/modules/auth/kakao.client.js) · [계정 연결 저장](../src/modules/auth/social.repository.js)  |
| 구글   | [라우터](../src/modules/auth/social.routes.js) · [공급자별 서비스 구성](../src/modules/auth/social-provider-services.js) · [설정](../src/modules/auth/social.config.js) · [인증 코드 교환](../src/modules/auth/google.client.js) · [계정 연결 저장](../src/modules/auth/social.repository.js) |

## 학원 관리

`navigation.js`에 회원 관리, 회원 그룹, 가입·로그인 설정이 등록돼 있다. 헤더의 메뉴·관리 화면의 좌측 메뉴·`ManagerPage`가 같은 메뉴 항목을 사용한다. 서버는 관리자 라우터 전체에 `requireManagementAccess`를 적용한다. [메뉴 설정](../client/src/pages/manager/navigation.js) · [항목과 화면 연결](../client/src/pages/manager/ManagerPage.jsx) · [관리자 라우터](../src/modules/manager/routes.js)

| 바꾸려는 동작           | 읽을 함수                                                                                                                                                                                                                                                                  | 파일                                                                                                                                                                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 회원 승인·수정·역할     | `MemberManager`에서 회원을 선택한다. 서버의 `changeStatus`, `editUser`, `changeRole`이 해당 작업을 처리한다. 역할 자체의 추가·수정·삭제는 `RoleManager`에서 시작한다.                                                                                                      | [회원 관리](../client/src/pages/manager/MemberManager.jsx) · [역할 관리](../client/src/pages/manager/RoleManager.jsx) · [회원 서비스](../src/modules/manager/service.js) · [역할 서비스](../src/modules/manager/roles.service.js)             |
| 학생별 강의 시청 권한   | `StudentAccess`가 강좌·강의를 고르고 `access`로 요청한다. 서버에서는 `listAccess`, `grantAccess`, `revokeAccess`를 따라간다.                                                                                                                                               | [시청 권한 화면](../client/src/pages/manager/StudentAccess.jsx) · [시청 권한 서비스](../src/modules/manager/lecture-access.service.js)                                                                                                        |
| 가입·로그인 항목 스위치 | `editFields`가 관리자 재로그인 가능 여부를 확인하고 설정을 저장한다. `publicConfiguration`이 화면에 활성 항목과 소셜 로그인 준비 상태를 제공한다. `validateFields`·`selectFields`는 가입·회원 수정·응답의 공통 정책이며, `ensureFieldDefaults`는 새 DB에 기본 행을 채운다. | [설정 화면](../client/src/pages/manager/MemberSettings.jsx) · [설정 변경](../src/modules/manager/member-settings.service.js) · [회원 항목 규칙](../src/modules/user/member-fields.service.js) · [화면용 설정](../src/modules/auth/service.js) |
| 그룹 편성·권한 변경     | `editMembers`는 추가·제외한 학생만 변경한다. `assertEligibleStudents`는 그룹 권한 변경 대상을 검사한다. `editAccess`는 선택한 학생·강의 조합의 권한을 한 번에 변경한다. 부여는 활성 학생을 대상으로 하고, 회수에는 정지 학생도 포함된다.                                   | [그룹 폼](../client/src/pages/manager/GroupManager.jsx) · [권한 폼](../client/src/pages/manager/GroupAccess.jsx) · [그룹 서비스](../src/modules/manager/groups.service.js)                                                                    |

## 강좌·영상 편집과 재생

학생과 원장님은 같은 `CoursesPage`를 연다. 강좌 편집 UI를 바꾸는 일과 학생에게 시청 권한을 주는 일은 시작 위치가 다르다. 시청 권한은 위의 `StudentAccess`에서 변경한다.

| 바꾸려는 동작       | 읽을 함수                                                                                                                                                                                                                                                             | 파일                                                                                                                                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 강좌 목록·상세      | `CourseList`와 `CourseDetail`이 목록과 상세를 그린다. `CoursesPage`는 로그인한 회원의 `canManage`와 편집 모드에 따라 편집기를 덧붙인다.                                                                                                                               | [같이 쓰는 강좌 화면](../client/src/pages/courses/CoursesPage.jsx)                                                                                                                                                             |
| 강좌 등록·수정·삭제 | `CourseEditor.save`는 같은 입력 폼에서 새 강좌는 POST, 기존 강좌는 PATCH로 보낸다. `remove`는 삭제 요청을 보낸다. 서버에서는 `create`, `edit`, `remove`가 처리한다.                                                                                                   | [강좌 편집기](../client/src/pages/courses/CourseEditor.jsx) · [강좌 라우터](../src/modules/courses/routes.js) · [강좌 서비스](../src/modules/courses/service.js)                                                               |
| 강의·영상 편집      | `LectureEditor` 안의 `save`는 제목·순서·공개 여부·파일을 보낸다. `convert`는 변환을 다시 요청하고 `remove`는 강의를 삭제한다. 파일 수신은 `upload`, 형식 확인은 `checkVideo`, HLS 변환 예약은 `queueConversion`이 맡는다.                                             | [영상 편집기](../client/src/pages/courses/LectureEditor.jsx) · [강의 라우터](../src/modules/courses/lectures/routes.js) · [업로드 처리](../src/modules/courses/upload.js) · [변환 처리](../src/modules/courses/video.js)       |
| 영상 재생 모듈 연결 | `LecturePage`가 재생 API에 요청하면 `playback`이 재생 주소와 형식을 돌려준다. `VideoPlayer`가 이 값을 받아 화면에 재생한다. 원본 파일 요청은 `original`, HLS 조각 요청은 `hlsFile`이 맡고, `getCourse`·`getLecture`는 공개 상태와 학생의 유효한 시청 권한을 검사한다. | [시청 화면](../client/src/pages/courses/LecturePage.jsx) · [플레이어](../client/src/pages/courses/VideoPlayer.jsx) · [강의 서비스](../src/modules/courses/lectures/service.js) · [권한 검사](../src/modules/courses/access.js) |

## 공지와 Q&A

- **공지** — `BoardsPage`가 조회와 관리자 작성·수정 폼을 공유한다. `create`는 등록 키가 있을 때 `createBoardWithRetryKey`로 저장하거나 기존 공지를 읽는다. `edit`은 내용을 수정하고, `pin`은 상단 고정, `popup`은 팝업 공지 조회를 처리한다. `PopupNotice`가 해당 공지를 보여 준다. [공지 화면](../client/src/pages/BoardsPage.jsx) · [팝업](../client/src/shared/PopupNotice.jsx) · [공지 라우터](../src/modules/boards/routes.js) · [공지 서비스](../src/modules/boards/service.js)
- **Q&A** — `InfoPage`의 `Questions`에서 질문과 답변을 편집한다. 서버의 `edit`·`remove`는 질문을, `createAnswer`·`editAnswer`·`removeAnswer`는 원장님의 답변 등록·수정·삭제를 처리한다. [소개·Q&A 화면](../client/src/pages/InfoPage.jsx) · [Q&A 라우터](../src/modules/info/routes.js) · [Q&A 서비스](../src/modules/info/service.js)

## 공통 화면·서버 실행·데이터

- `Layout`은 헤더·좌측 메뉴·현재 위치·하단을 공유한다. `site-navigation.js`에서 주요 화면 링크를 읽는다. `Page`는 페이지 제목과 상태, `Field`·`Form`·`DeleteButton`은 여러 화면의 입력과 삭제 확인에 쓰인다. 배치와 입력 부품은 별도 파일이므로 입력 부품에서 관리자 메뉴를 참조하지 않는다. `memberLabel`은 활성 회원 항목 중 어떤 값을 이름으로 표시할지 정한다. [공통 배치](../client/src/shared/Layout.jsx) · [주요 메뉴](../client/src/shared/site-navigation.js) · [공통 화면 부품](../client/src/shared/components.jsx) · [회원 표시 이름](../client/src/shared/memberLabel.mjs)
- `start`가 서버를 시작하고 `configureFrontend`가 React 화면을 연결한다. `isConnectionLimit`은 동시 DB 연결 한도를 판별하고 `status`는 DB 상태를 점검한다. [서버 시작](../src/server.js) · [화면 제공](../src/frontend.js) · [DB 연결](../src/database.js) · [상태 점검](../src/health.js)
- `initialize`가 기본 역할·회원 항목을 준비하고 `db:init`의 `createInitialAdmin`이 빈 DB의 최초 관리자를 만든다. `migrate`는 기존 DB 구조를 모델에 맞춘다. `migrateSocialAccounts`는 구형 소셜 연결을 백업하고 `social_accounts`에 복사·검증한 뒤 이관 원본을 정리한다. 전용 로컬 MySQL 실행은 `scripts/local-db.js`에서 확인한다. [DB 초기화](../scripts/init-db.js) · [스키마 변경](../database/migrate.js) · [소셜 계정 이관](../database/migrate-social-accounts.js) · [로컬 DB](../scripts/local-db.js)

## 모델 파일의 함수 읽기

모델 하나의 열을 바꾸려면 [모델 파일과 테이블 대응표](code-map.md#모델-폴더-읽기)에서 해당 파일을 찾는다. 예를 들어 회원 속성은 [user.js](../src/models/user/user.js), 강좌 속성은 [course.js](../src/models/courses/course.js)를 연다. API에서 하는 업무 처리 함수는 기존처럼 `modules/기능명/service.js`에 둔다.

| 읽을 부분                                    | 하는 일                                                                                                | 파일                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `static init(sequelize)`                     | 전달받은 연결에 해당 모델의 열·옵션·인덱스를 등록한다. 클래스의 `super.init`이 Sequelize 등록 함수다.  | 각 모델 파일                                                                            |
| `static associate(db)`                       | 등록된 다른 모델을 받아 `belongsTo`·`hasMany` 등 관계를 정의한다. 관계가 있는 모델에 둔다.             | 예: [user.js](../src/models/user/user.js), [course.js](../src/models/courses/course.js) |
| 전체 등록과 내보내기                         | 기존 연결을 가져와 모든 `init`을 실행한 다음 관계를 연결하고, 서비스가 사용할 클래스들을 내보낸다.     | [index.js](../src/models/index.js)                                                      |
| `primaryId()`·`required(type)`·`createdAt()` | 공통 열 설정을 새 객체로 만들어 모델들이 함께 쓴다. 각 모델이 별도 열 설정 객체를 받는다.              | [attributes.js](../src/models/attributes.js)                                            |
| `migrate()`·`sync()`                         | 이미 등록된 모델을 기준으로 실제 DB의 테이블·열·인덱스를 준비한다. 모델의 `init`과 실행 목적이 다르다. | [database/migrate.js](../database/migrate.js)                                           |

## Mocha 테스트를 찾는 법

전체 검사는 `npm test`로 실행한다. 기능 하나를 수정할 때는 아래의 전용 명령으로도 확인할 수 있다. 각 명령과 파일의 연결은 [package.json](../package.json)에 있다.

| 명령                                         | 주로 확인하는 동작                                                      | 테스트                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `npm run test:api`                           | 로그인·회원 관리, 강좌·강의 권한, 공지, Q&A                             | [핵심 API](../tests/api.test.js)                                             |
| `npm run test:board-qa`                      | 공지 재등록 방지, 목록 이동, 공지·질문 답변 동시 수정                   | [공지·Q&A](../tests/board-qa.test.js)                                        |
| `npm run test:session-store`                 | 재시작 전후 세션, 계정별 로그인 제한과 로그아웃                         | [MySQL 세션](../tests/session-persistence.test.js)                           |
| `npm run test:registration`                  | 가입 항목별 중복 확인, 비활성 항목, 먼저 다른 회원이 값을 사용한 경우   | [가입 중복 검사](../tests/registration-checks.test.js)                       |
| `npm run test:groups`                        | 그룹 소속 변경, 선택·제외, 시청 API 권한, 일괄 실패 시 변경 취소        | [그룹](../tests/groups.test.js)                                              |
| `npm run test:features`                      | 기존 데이터 보존, DB 마이그레이션, FFmpeg 변환과 권한 회수 후 재생 차단 | [연동 기능](../tests/features.test.js)                                       |
| `npm run test:migration`                     | 기존 소셜 연결 보존, 중복 제약, 중단 후 재시도                          | [소셜 계정 이관](../tests/social-migration.test.js)                          |
| `npm run test:kakao` · `npm run test:social` | 카카오 인증, 구글·카카오 계정 복구, 회원 항목 스위치                    | [카카오](../tests/kakao.test.js) · [소셜 인증·설정](../tests/social.test.js) |

통합 테스트는 로컬 테스트 DB에 시나리오별 자료를 준비한다. `client`는 테스트 회원의 쿠키를 유지한다. [테스트 환경](../tests/database-env.js) · [초기 자료](../tests/seed.js) · [자료 초기화](../tests/reset-data.js) · [요청 도구](../tests/http-client.js)

페이지 편집은 [페이지 API](../src/modules/pages/routes.js)에서 `publicPage`(공개 조회), `openEditor`(원문 조회), `savePage`(버전 확인 후 저장)를 호출한다. 사진은 같은 폴더의 `media.js`로 이어진다. [편집기 전체 흐름](page-editor.md)
