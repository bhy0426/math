# API 목록

HTTP 메서드와 전체 경로를 한 쌍으로 세면 **83개**다. 인증 7개, 카카오·구글 각 6개, 회원 본인 2개, 관리자 18개, 회원 그룹 6개, 강좌 6개, 강의 11개, Q&A 8개, 공지 7개, 페이지 6개다. `GET /health`와 정적 파일은 제외한다. 그룹과 페이지는 별도 표에 있다.

회원의 브라우저는 `mathsite.sid` 세션 쿠키로 식별한다. 세션은 MySQL `web_sessions`에 4시간 동안 저장된다. 같은 DB와 `SESSION_SECRET`을 쓰는 서버는 재시작 후에도 유효한 쿠키를 인식한다. 로그아웃·회원 정지 후의 보호 API 요청은 기존 쿠키로도 차단된다.

HTTPS 접속에서는 세션 쿠키에 `Secure`를 적용한다. 비밀번호 로그인 시도는 MySQL에 저장한다. 같은 회원의 아이디와 이메일은 횟수를 공유한다. 기본 한도는 60초 동안 8회이며, 초과하면 `429`와 `Retry-After`를 반환한다. 한도와 시간은 `LOGIN_ATTEMPT_LIMIT`과 `LOGIN_ATTEMPT_WINDOW_SECONDS`에서 바꿀 수 있다.

## 회원가입과 관리자 승인

1. `GET /auth/kakao` 또는 `GET /auth/google`에서 인증한다. 미연결 계정은 콜백 후 `/register?kakao=register` 또는 `/register?google=register`로 돌아온다.
2. `POST /api/auth/register/check`에 `{"field":"nickname","value":"새별"}`을 보내 중복을 확인한다. 사용 가능하면 200, 중복은 409다.
3. 같은 브라우저에서 `POST /auth/kakao/register` 또는 `POST /auth/google/register`에 `{"nickname":"새별"}`만 보낸다. 서버는 중복을 다시 확인하고 승인 대기 학생과 소셜 연결을 함께 저장한다. 다른 가입 항목은 400이다. 성공하면 201과 `user.status: "pending"`을 반환한다.
4. 관리자가 `PATCH /api/manager/users/:userId/status`로 상태를 `active`로 바꾸면 학생이 로그인할 수 있다. 기존 회원은 로그인 후 내 정보에서 소셜 계정을 연결한다.

### 관리자 회원 그룹

아래 주소는 모두 `/api/manager` 아래에 연결된다. [그룹 라우터](../src/modules/manager/groups.routes.js)

| 메서드 | 하위 주소                  | 입력과 결과                                                                                                                                        |
| ------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/groups`                  | `groups` 배열. 각 그룹은 `id`, `name`, `memberIds`를 갖는다.                                                                                       |
| POST   | `/groups`                  | `name`으로 그룹 생성. 201과 새 그룹을 반환한다.                                                                                                    |
| PATCH  | `/groups/:groupId`         | `name`으로 그룹 이름을 수정한다.                                                                                                                   |
| DELETE | `/groups/:groupId`         | 그룹과 소속 관계를 삭제한다. 회원과 이미 저장한 시청 권한은 유지한다.                                                                              |
| PATCH  | `/groups/:groupId/members` | `addUserIds`, `removeUserIds`로 소속 변경분을 적용한다.                                                                                            |
| POST   | `/groups/:groupId/access`  | `userIds`, `lectureIds`, `action`을 보낸다. `grant`에는 선택적으로 ISO 날짜 `startsAt`, `expiresAt`을 사용하고, `revoke`는 선택한 조합만 회수한다. |

## 요청 입력

- 일반 로그인은 `identifier`와 `password`를 받는다. 저장된 아이디나 기존 설정에서 허용된 이메일로 로그인할 수 있다. 이전 호출의 `email` 입력도 지원한다. 일치하지 않으면 401이다.
- 본인과 관리자는 닉네임과 사용 중인 아이디를 수정할 수 있다.
- `PATCH /api/manager/member-fields`는 `fields: [{key:"username",enabled:true},{key:"nickname",enabled:true}]`와 `providers: [{key:"kakao",enabled:true},{key:"google",enabled:true}]`를 받는다. 닉네임은 필수다. 이전 클라이언트가 providers를 생략하면 소셜 설정을 유지한다.
- 연결 설정을 마친 소셜 공급자 하나 이상을 켜야 한다. 현재 관리자와 승인 대기·활성 회원의 마지막 로그인 수단을 끄면 409다. [설정 조합과 보호 규칙](social-login.md#관리자가-사용하는-체크-설정)
- `GET /api/auth/fields`는 활성 `fields`, 전체 `providers`, `passwordLoginEnabled`를 반환한다. `GET /api/manager/member-fields`는 전체 `fields`와 `providers`를 반환한다. 유효한 `APP_URL`을 설정한 서버에서 마스터에게만 `keyAccess: {publicKey, callbacks: {kakao, google}}`를 추가한다. 이 공개키는 요청 암호화용이며 두 응답 모두 OAuth 앱 ID·시크릿을 포함하지 않는다.
- 비밀번호 찾기: 활성 /auth/kakao/recover 또는 /auth/google/recover → 공급자 callback → 서버의 5분 복구 세션. GET /api/auth/reset/status는 verified와 유효할 때 provider/revision을 반환한다. URL의 verified 값은 인증 근거가 아니다. 공급자 사용을 끄거나 정책 번호가 달라지면 기존 증명은 무효다.
- `POST /api/auth/reset`에 `{password}`를 보낸다. 연결된 소셜 계정으로 복구 인증을 마친 세션이 필요하다. 성공하면 기존 로그인은 무효화된다.
- 강좌: title, description, teacher, isPublished. 공개 상태 변경은 isPublished.
- 강의: title, description, position, isPublished와 선택 video 또는 uploadId. 화면은 영상을 조각 업로드(MP4/WebM, 5GiB 이하)로 올린 뒤 uploadId를 보낸다. multipart/form-data의 video 필드로 한 번에 보내는 방식(250MiB 이하)도 유지한다.
- 공지: title, content, isPinned, popupEnabled. 질문: title, content, isPrivate. 답변: answer.
- 회원 상태: status(pending/active/suspended). 역할 변경: roleId. 역할 생성: code/name, 수정: roleId/name, 삭제: roleId. 역할 name은 회원 nickname과 별개다.
- 시청 권한: lectureId와 선택 startsAt/expiresAt. 생략 시 기본 30일.

## 주소·권한

카카오·구글 로그인 경로는 표의 /auth/kakao, /auth/google에만 연결된다(/api/auth/kakao, /api/auth/google은 404). GET /health는 별도 상태 검사다. 미로그인은 401, 학생의 관리자 작업은 403이다.

| 메서드 | 주소                                                            | 권한·조건                      | 파일                                                                                |
| ------ | --------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| GET    | /auth/google/status                                             | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/google                                                    | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/google/link                                               | 로그인·본인                    | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/google/recover                                            | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/google/callback                                           | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| POST   | /auth/google/register                                           | 같은 브라우저의 소셜 인증      | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/kakao/status                                              | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/kakao                                                     | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/kakao/link                                                | 로그인·본인                    | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/kakao/recover                                             | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /auth/kakao/callback                                            | 소셜 인증 흐름                 | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| POST   | /auth/kakao/register                                            | 같은 브라우저의 소셜 인증      | [src/modules/auth/social.routes.js](../src/modules/auth/social.routes.js)           |
| GET    | /api/auth/status                                                | 공개·인증 검증                 | [src/modules/auth/routes.js](../src/modules/auth/routes.js)                         |
| GET    | /api/auth/fields                                                | 공개·인증 검증                 | [src/modules/auth/routes.js](../src/modules/auth/routes.js)                         |
| POST   | /api/auth/login                                                 | 공개·인증 검증                 | [src/modules/auth/routes.js](../src/modules/auth/routes.js)                         |
| POST   | /api/auth/logout                                                | 공개·인증 검증                 | [src/modules/auth/routes.js](../src/modules/auth/routes.js)                         |
| POST   | /api/auth/register/check                                        | 공개·닉네임 중복 확인          | [src/modules/auth/routes.js](../src/modules/auth/routes.js)                         |
| GET    | /api/auth/reset/status                                          | 공개·인증 검증                 | [src/modules/auth/routes.js](../src/modules/auth/routes.js)                         |
| POST   | /api/auth/reset                                                 | 같은 브라우저의 소셜 복구 인증 | [src/modules/auth/routes.js](../src/modules/auth/routes.js)                         |
| GET    | /api/boards                                                     | 로그인                         | [src/modules/boards/routes.js](../src/modules/boards/routes.js)                     |
| GET    | /api/boards/popup                                               | 로그인                         | [src/modules/boards/routes.js](../src/modules/boards/routes.js)                     |
| POST   | /api/boards                                                     | 관리자                         | [src/modules/boards/routes.js](../src/modules/boards/routes.js)                     |
| GET    | /api/boards/:boardId                                            | 로그인                         | [src/modules/boards/routes.js](../src/modules/boards/routes.js)                     |
| PATCH  | /api/boards/:boardId                                            | 관리자                         | [src/modules/boards/routes.js](../src/modules/boards/routes.js)                     |
| DELETE | /api/boards/:boardId                                            | 관리자                         | [src/modules/boards/routes.js](../src/modules/boards/routes.js)                     |
| PATCH  | /api/boards/:boardId/pin                                        | 관리자                         | [src/modules/boards/routes.js](../src/modules/boards/routes.js)                     |
| GET    | /api/courses/:courseId/lectures                                 | 로그인·시청 권한               | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| POST   | /api/courses/:courseId/lectures                                 | 관리자                         | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| POST   | /api/courses/:courseId/lectures/uploads                         | 관리자                         | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| PUT    | /api/courses/:courseId/lectures/uploads/:uploadId/chunks/:index | 관리자                         | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| DELETE | /api/courses/:courseId/lectures/uploads/:uploadId               | 관리자                         | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| PATCH  | /api/courses/:courseId/lectures/:lectureId                      | 관리자                         | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| DELETE | /api/courses/:courseId/lectures/:lectureId                      | 관리자                         | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| POST   | /api/courses/:courseId/lectures/:lectureId/playback             | 로그인·시청 권한               | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| POST   | /api/courses/:courseId/lectures/:lectureId/convert              | 관리자                         | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| GET    | /api/courses/:courseId/lectures/:lectureId/hls/:key/:asset      | 로그인·시청 권한               | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| GET    | /api/courses/:courseId/lectures/:lectureId                      | 로그인·시청 권한               | [src/modules/courses/lectures/routes.js](../src/modules/courses/lectures/routes.js) |
| GET    | /api/courses                                                    | 로그인·강좌 공개 범위          | [src/modules/courses/routes.js](../src/modules/courses/routes.js)                   |
| POST   | /api/courses                                                    | 관리자                         | [src/modules/courses/routes.js](../src/modules/courses/routes.js)                   |
| GET    | /api/courses/:courseId                                          | 로그인·강좌 공개 범위          | [src/modules/courses/routes.js](../src/modules/courses/routes.js)                   |
| PATCH  | /api/courses/:courseId                                          | 관리자                         | [src/modules/courses/routes.js](../src/modules/courses/routes.js)                   |
| DELETE | /api/courses/:courseId                                          | 관리자                         | [src/modules/courses/routes.js](../src/modules/courses/routes.js)                   |
| PATCH  | /api/courses/:courseId/status                                   | 관리자                         | [src/modules/courses/routes.js](../src/modules/courses/routes.js)                   |
| GET    | /api/info/qna                                                   | 로그인·비공개 접근 검사        | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| POST   | /api/info/qna                                                   | 로그인·비공개 접근 검사        | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| GET    | /api/info/qna/:questionId                                       | 로그인·비공개 접근 검사        | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| PATCH  | /api/info/qna/:questionId                                       | 작성자                         | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| DELETE | /api/info/qna/:questionId                                       | 작성자·관리자                  | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| POST   | /api/info/qna/:questionId/answer                                | 관리자                         | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| PATCH  | /api/info/qna/:questionId/answer                                | 관리자                         | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| DELETE | /api/info/qna/:questionId/answer                                | 관리자                         | [src/modules/info/routes.js](../src/modules/info/routes.js)                         |
| GET    | /api/manager/member-fields                                      | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| PATCH  | /api/manager/member-fields                                      | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| POST   | /api/manager/social-keys/:provider/reveal                       | 마스터·비밀번호 재확인         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| PUT    | /api/manager/social-keys/:provider                              | 마스터·비밀번호 재확인         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| GET    | /api/manager/users                                              | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| GET    | /api/manager/users/:userId                                      | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| PATCH  | /api/manager/users/:userId                                      | 관리자 (마스터 정보는 본인만)  | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| GET    | /api/manager/users/:userId/role                                 | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| PATCH  | /api/manager/users/:userId/role                                 | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| PATCH  | /api/manager/users/:userId/status                               | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| DELETE | /api/manager/users/:userId                                      | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| GET    | /api/manager                                                    | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| POST   | /api/manager                                                    | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| PATCH  | /api/manager                                                    | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| DELETE | /api/manager                                                    | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| GET    | /api/manager/users/:userId/lectures                             | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| POST   | /api/manager/users/:userId/lectures                             | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| DELETE | /api/manager/users/:userId/lectures/:lectureId                  | 관리자                         | [src/modules/manager/routes.js](../src/modules/manager/routes.js)                   |
| GET    | /api/user                                                       | 로그인·본인                    | [src/modules/user/routes.js](../src/modules/user/routes.js)                         |
| PATCH  | /api/user                                                       | 로그인·본인                    | [src/modules/user/routes.js](../src/modules/user/routes.js)                         |

## 공지 등록 재시도

`POST /api/boards`는 선택적으로 `Idempotency-Key` 헤더를 받는다. 같은 관리자와 키로 같은 등록 내용을 재전송하면 기존 공지 번호를 포함한 201 응답을 받는다. 같은 키로 내용을 바꾸거나 그 요청으로 등록했던 공지가 삭제되었으면 409를 반환한다. 헤더를 생략하면 기존과 같이 새 공지를 등록한다.

## 목록 페이지

`GET /api/boards`, `GET /api/manager/users`, `GET /api/courses`, `GET /api/courses/:courseId/lectures`, `GET /api/info/qna`에 `page`와 `limit`을 선택해서 보낼 수 있다. 기본 페이지는 1, 한 페이지의 기본 항목 수는 20이며 최대 100개다. 페이지 사용 시 기존 목록 키를 유지하고 `pagination: { page, limit, count, hasNext }`를 반환한다. 이때 공지 목록은 번호·제목·고정 상태만 반환한다. 상세 내용은 기존 공지 상세 API에서 읽는다. 페이지 옵션을 생략한 호출은 이전 전체 목록 응답을 유지한다.

공지 화면은 첫 페이지에 `cursor=start`를 보내고 다음 페이지에는 응답의 `pagination.nextCursor`를 보낸다. 서버는 마지막 공지의 고정 상태와 번호 뒤에서 이어서 읽는다. 공지가 새로 올라와도 이미 본 공지가 다음 페이지에 밀려나지 않는다. 다른 관리자가 기존 공지의 고정 상태를 바꾸면 응답에 첫 페이지와 `pagination.restarted: true`가 함께 오고 화면은 첫 페이지로 돌아간다. 검색어를 바꿀 때에는 `cursor=start`로 다시 요청한다. 기존 `page`·`limit` 요청과 전체 목록 요청의 응답 구조는 그대로다. 공지 제목 검색에서 `%`와 `_`는 입력한 문자 그대로 찾는다.

회원 그룹 화면은 회원 목록에 `groupId`를 붙여 기존 소속과 배정 가능한 활성 학생을 조회한다. `scope=active`는 해당 그룹의 활성 학생, `scope=access`는 해당 그룹의 활성·정지 학생을 반환한다. `idsOnly=1`은 전체 선택에 필요한 회원 번호만 반환한다. 그룹 시청 권한은 활성 학생에게 부여할 수 있고, 활성·정지 학생의 기존 권한을 회수할 수 있다.

공지 `q`는 기존 제목 부분 검색과 고정 공지 우선 정렬을 유지한다. 검색어가 빈 목록은 제목 조건을 생략한다. 페이지 목록은 고정·번호·제목을 함께 담는 인덱스를 사용할 수 있다. 제목 중간을 찾는 검색은 기존 비교 규칙을 유지한다.

## 마스터 계정과 관리자 변경

회원이 없고 마스터가 비어 있으면 초기화 과정에서 운영자가 준비한 첫 관리자를 생성해 마스터로 지정한다. 기존 회원이 있고 마스터가 없으면 `MASTER_USER_ID`로 로그인 가능한 활성 관리자 한 명을 지정한다. [초기화 조건](HANDOFF.md#마스터-계정-설정)

마스터의 삭제·정지·승인 해제·관리 권한 회수는 409다. DB 외래키도 계정 삭제를 제한한다. 환경값을 바꿔 이미 지정한 마스터를 자동 교체할 수 없다.

관리자 상태·역할·삭제 요청은 로그인 설정을 읽고, 관리 정책 행과 대상 회원 행을 순서대로 잠근다. 다른 활성 관리자에게 실제 로그인 수단이 있는지 확인해 마지막 관리자를 보호한다.

`PATCH /api/manager/users/:userId/status`로 승인 대기 또는 정지 회원을 활성화할 때 사용 가능한 로그인 수단이 없으면 409를 반환한다. 회원 상태와 세션 버전은 유지된다. 기존 로그인 수단을 사용할 수 있게 설정한 다음 같은 요청을 다시 보낼 수 있다. 정상 처리의 상태 코드와 응답 형식은 기존과 같다.

## 소셜 로그인 키 관리

두 요청의 `:provider`는 `kakao` 또는 `google`이다. 마스터 세션과 요청마다 입력하는 MathSite 비밀번호가 필요하다. `Origin`은 `APP_URL`의 출처와 일치해야 한다. 운영은 HTTPS, 요청 형식은 `application/json`이다.

아래는 암호화 전 입력이다. [공통 전송 모듈](../shared/key-envelope.mjs)의 `sealRequest(publicKey, provider, action, payload)`로 만든 `body`만 전송한다. 관리 설정 조회와 키 응답은 `Cache-Control: no-store`를 사용한다.

- `POST /api/manager/social-keys/:provider/reveal`은 `reveal`과 `{password}`를 사용한다. 200 응답을 같은 요청의 `open`으로 열면 `{clientId, clientSecret}`을 얻는다. 등록이 미완료면 404다.
- `PUT /api/manager/social-keys/:provider`는 `save`와 `{password, clientId, clientSecret, revision}`을 사용한다. `revision`은 관리 설정에서 해당 공급자의 값이다. 성공 시 200과 `{message, configured: true, revision}`을 반환한다. 같은 키를 다시 저장해도 버전은 1 증가하며 로그인 사용 체크는 유지된다.

형식 오류·시각 차이 2분 초과는 400, 미로그인은 401, 권한·비밀번호·출처 불일치는 403이다. 요청 재사용, 버전·파일 충돌, 마지막 로그인 수단을 잃는 앱 ID 변경은 409, 시도 한도 초과는 429다. [등록과 검증](social-login.md#마스터의-키-관리)

## 영상 응답

playback은 {lecture,format,playbackUrl}을 반환한다. 서버 저장소에 HLS 재생 목록이 있으면 HLS, 원본만 있으면 원본을 선택한다. 양쪽 파일이 모두 없으면 404를 반환한다. HLS 재생 목록과 조각마다 현재 권한을 검사한다. GET 개별 강의는 영상 원본이며 ?info=1은 메타데이터 JSON이다. HLS 변환이 끝난 강의의 원본은 관리자만 받을 수 있고, 학생이 요청하면 403이다(?info=1은 학생도 가능). 정상 Range는 206, 잘못된 범위는 416이다. 수동 재변환은 로컬 원본이 있어야 시작하며, 접수 시 202를 반환한다. 변환은 6시간이 지나면 멈추고 FAILED가 된다.

## 영상 조각 업로드

Cloudflare는 요청 하나를 100MB까지만 받는다. 그래서 화면은 큰 영상을 조각으로 나눠 올린다. 영상 하나는 5GiB까지 올릴 수 있다.

1. `POST .../lectures/uploads`에 `{filename, size}`를 보낸다. 확장자(.mp4/.webm)와 크기를 검사하고 201로 `{uploadId, chunkSize, chunkCount}`를 반환한다. 5GiB를 넘으면 413, 서버 빈 공간이 영상 크기의 2배보다 작으면 507이다.
2. `PUT .../uploads/:uploadId/chunks/:index`에 조각 바이트를 `application/octet-stream`으로 보낸다. 조각은 0번부터 순서대로 보내야 한다. 빠진 조각이 있으면 409를 반환한다. 이미 받은 조각은 다시 보내도 된다. 조각 크기는 `chunkSize`(50MiB)이고 마지막 조각만 더 작다. 크기가 더 크면 413, 더 작으면 400이다. 응답은 `{received, size, complete}`다.
3. 모든 조각을 받은 뒤 강의 등록(POST) 또는 수정(PATCH) 요청에 `uploadId`를 보낸다. 서버는 완성된 파일의 MP4/WebM 헤더를 검사하고 기존 업로드와 같은 방식으로 저장·변환한다. 조각이 덜 왔으면 409, 이미 사용했거나 없는 uploadId면 404다.

`DELETE .../uploads/:uploadId`는 업로드를 취소하고 조각 파일을 지운다. 업로드는 시작한 관리자만 이어서 올릴 수 있다. 24시간 동안 이어서 올리지 않은 조각은 서버가 15분마다 확인해 지운다. 조각은 `UPLOAD_DIR/chunks`에 저장한다.

## 오류

400 입력·인증 오류, 401 로그인 필요·자격 불일치, 403 승인 대기·작업 또는 시청 권한 없음, 404 대상·소속·가입 방식 없음, 409 중복·상태 충돌, 413 파일 초과, 416 범위 오류, 429 인증 시도 횟수 초과, 502 공급자 통신 실패, 503 외부 설정 미준비 또는 DB 동시 접속 한도 초과. DB 접속 한도 오류에는 Retry-After 헤더를 보낸다. 실패 본문은 {message}다.

공식 채팅·채널 설정 API는 제거했다. 회원 응답에서는 OFF인 프로필 속성과 비밀번호 해시·세션 버전을 제외한다. 상세 동작은 [인수인계서](HANDOFF.md), 실제 공급자 설정은 [소셜 로그인 안내](social-login.md)를 본다.

## 페이지 본문과 사진

6개 화면이 공유하는 보조 라우터다. 수업 발표의 강좌·강의·Q&A·공지 32개와 따로 센다. 학원 로그인 세션을 사용한다. 편집과 사진 목록은 `canManage`가 참인 `admin` 역할만 사용할 수 있다.

| 메서드 | 경로                         | 요청                                                                          | 성공 응답                                                          |
| ------ | ---------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| GET    | `/api/pages/:slug`           | 화면 식별자                                                                   | 200 공개된 `{title, html}`, 미게시 404                             |
| GET    | `/api/pages/:slug/edit`      | 화면 식별자                                                                   | 200 `{slug,title,content,status,revision}`. 첫 편집의 revision은 0 |
| PUT    | `/api/pages/:slug`           | title 문자열, content 블록 원문, status(publish/draft/private), revision 정수 | 200 편집 결과, 동시 변경 409                                       |
| GET    | `/api/pages/media`           | page(기본 1) 또는 id                                                          | 200 `{images,hasNext}` 목록                                        |
| POST   | `/api/pages/media`           | multipart file, 선택 title·alt·caption                                        | 201 사진 ID, URL, MIME, 가로·세로, 크기별 주소                     |
| GET    | `/api/pages/media/:filename` | 서버가 발급한 파일명                                                          | 200 이미지 바이너리                                                |

본문 화면 식별자는 `home`, `info`, `courses`, `boards`, `login`, `register`다. 같은 경로의 `home-sections`는 메인 배너·바로가기·목록 설정용이다. 공개 조회는 `{sections, revision}`을 반환하고 저장은 `title`을 `메인 영역`, `status`를 `publish`로 지정해 `content`에 설정 JSON 문자열을 보낸다. 기존 사진 주소 `/wp-content/uploads/…`도 같은 Express가 읽기 전용으로 제공한다. [API 시험](../tests/pages.test.js) · [이관 시험](../tests/page-migration.test.js)
