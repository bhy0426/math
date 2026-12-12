# MathSite 인수인계서

팀 저장소는 `bhy0426/math`다. 로컬 검토본의 변경 상태는 `git status`로 확인한다.

2026-11-30 NAS 운영본은 현재 화면의 글·사진을 WordPress 편집 도구로 수정한다. 공통 Page에서 도구를 불러오며 기존 Express 라우터·API·데이터는 유지한다. 이 PC의 `C:\project\MathSite`와 별도 작업본이며, 아래 과거 Filess 개발 DB 기록을 NAS 접속 설정으로 사용하지 않는다. 현재 경로·구조·검증 범위는 [페이지 편집 인계](page-editor.md)를 먼저 읽는다.

같은 날짜에 가입·로그인 설정에 카카오/구글 사용 체크를 추가했다. 이번에는 화면뿐 아니라 기존 인증 서비스의 정책 검사도 변경했다. API 주소와 기존 회원·소셜 연결은 유지하며, 새 테이블 없이 `member_fields.revision`·`users.password_login_enabled` 두 열과 소셜 설정 두 행만 추가한다. 자동 준비는 Sequelize 마이그레이션을 사용한다. 이전 이관의 동시 실행에서 롤백된 트랜잭션을 재사용하던 오류도 보완했고, MySQL 교착 상태만 새 트랜잭션으로 최대 3회 재시도한다.

2026-12-12 NAS의 공개 인증 상태에서 카카오는 사용 가능하고 구글은 OAuth 키 미설정으로 `(준비 중)`인 것을 확인했다. 이 확인은 공급자 설정 상태에 대한 것이다. [설정 규칙·외부 연결·파일 읽는 순서](social-login.md)를 함께 본다. 11월 30일 소셜 설정 변경 전 NAS 소스와 전체 앱 DB 백업은 `app/.local/backups/social-login-options-20261130/`에 있으며 비공개 백업을 Git이나 공유 ZIP에 포함하지 않는다.

## 1. 먼저 알아둘 규칙

이 사이트는 학원이 회원을 승인하고 개별 강의를 허용하는 구조다. 구매·결제는 없다.

| 구분                     | 의미                                        |
| ------------------------ | ------------------------------------------- |
| 강좌 courses             | 중등 수학 기초반 같은 수업 묶음             |
| 강의 lectures            | 강좌 안의 한 수업과 영상                    |
| 역할 roles               | 관리자 작업을 할 수 있는 계정인지 구분      |
| 시청 권한 lecture_access | 학생·강의·시청 시작일·만료일                |
| 가입 설정 member_fields  | 회원 항목과 카카오·구글 사용 여부·정책 번호 |

승인과 시청 허용은 다르다. active 학생이라도 강의 권한이 없으면 시청할 수 없다. 서버가 매 요청마다 역할·승인 상태·유효기간·강좌 소속·공개 상태를 검사한다. 관리자 버튼을 숨기는 것만으로 권한을 처리하지 않는다.

## 2. 읽는 순서

1. 이 문서로 실행 조건과 현재 상태를 확인한다.
2. [구조 지도와 코드 읽는 순서](code-map.md)에서 화면 하나와 API 요청 한 건을 따라간다.
3. [파일·함수 안내서](functions.md)에서 수정하려는 함수를 찾는다.
4. [API 목록](API.md)에서 요청·응답·권한을 확인한다.

두 `src`는 실행 장소가 다르다. `client/src`는 브라우저의 React, 루트 `src`는 Node.js 서버다. 화면 `/courses`와 데이터 요청 `/api/courses`도 다르다.

## 3. 파일 역할과 수정 원칙

```text
src/app.js                         전체 API 주소 연결·세션·오류 응답
src/models/index.js                전체 모델 등록·관계 연결·내보내기
src/models/각-모델.js              테이블별 열·옵션·관계 매핑
src/models/attributes.js           기본키·필수값·생성 시각의 공통 열 정의
src/database.js                    MySQL 연결과 연결 풀
src/modules/기능명/routes.js       요청 값 전달·HTTP 응답
src/modules/기능명/service.js      입력 검사·권한·처리·모델 호출
src/modules/user/member-fields.service.js  가입·회원 수정·응답의 공통 항목 규칙
src/modules/manager/member-settings.service.js  관리자 설정 저장·재로그인 보호
src/modules/auth/social.repository.js  공급자별 계정 연결의 공통 저장 함수
database/migrate.js                기존 DB를 모델 구조에 맞게 준비
database/migrate-social-accounts.js  구형 소셜 계정 백업·통합·검증
client/src/pages                   화면
client/src/shared                  공통 로그인 상태·입력·요청
tests                              Mocha와 합성 자료
```

예를 들어 회원정보를 수정할 때 `manager/routes.js`는 `service.editUser`를 호출하고 응답한다. 실제 처리 함수는 **같은 manager 폴더**의 `service.js`에 있다. 본인 수정과 공유할 처리는 user/service로 위임하고, 공통 항목 정책은 user/member-fields.service에 둔다. 관리자 설정 저장과 재로그인 보호는 manager/member-settings.service에서 조합한다.

강의는 courses/lectures 폴더 안의 `routes.js`와 `service.js`로 구분한다. 업로드는 `upload.js`, 변환 작업은 `video.js`, 시청 검사는 `access.js`다. 라우터 파일에 DB·파일·암호 계산 코드를 다시 넣지 않는다.

## 4. 실행과 새 PC 설정

이 절은 Windows PC 기준이다. 운영 NAS의 실행·포트·반영·커밋 방법은 [NAS 작업 안내](NAS.md)에 있다.

Windows에서 확인한 Node.js 버전은 **26.13.0**이다. `node -v`로 확인한다. NAS는 [프로젝트 전용 Node.js](NAS.md#2-실행-명령)를 사용한다.

MySQL 데이터베이스와 접속 계정을 먼저 준비한다. `.env.example`을 `.env`로 복사하고 DB 정보와 고유한 `SESSION_SECRET`을 입력한다. 예시의 NAS 주소를 `PORT=3000`, `APP_URL=http://127.0.0.1:3000`으로 바꾼다. 로컬에서 소셜 로그인을 시험할 때는 [공급자별 안내](social-login.md)에 따라 개발자 콘솔과 `.env`의 콜백을 로컬 주소로 맞춘다.

```powershell
# 프로젝트 폴더에서 실행한다.
npm.cmd ci
npm.cmd run db:init
npm.cmd run dev
```

기본 주소: `http://127.0.0.1:3000/`. 일반 실행은 `npm.cmd start`, 종료는 터미널의 `Ctrl+C`다. 같은 DB와 `SESSION_SECRET`을 사용하면 유효한 MySQL 세션은 서버 재시작 후에도 유지된다. 메모리 세션을 사용하던 이전 버전에서 처음 전환할 때에는 한 번 다시 로그인해야 한다.

`db:init`은 지정한 DB 안의 테이블·열·역할을 준비한다. 빈 DB에 최초 관리자를 만들려면 이 명령을 실행하기 전에 `ADMIN_EMAIL`과 `ADMIN_PASSWORD`를 입력한다. 비밀번호는 8~128자다. `ADMIN_NICKNAME`을 비우면 ‘관리자’를 쓰고, `ADMIN_USERNAME`을 비우면 등록한 이메일로 로그인한다. 기존 회원이 있으면 이 설정으로 계정을 덮어쓰지 않는다.

### 마스터 계정 설정

1. 기존 관리자 계정으로 실제 로그인할 수 있는지 확인하고 학원 관리에서 회원 번호를 확인한다. 새 DB라면 `MASTER_USER_ID`를 비운 상태에서 먼저 최초 관리자를 만든다.
2. 서버 비공개 .env에 MASTER_USER_ID를 설정하고 변경본을 시작한다. 활성 관리자 번호일 때만 새 마스터로 지정된다.
3. 등록된 계정은 DB에 보존된다. 일반 관리 작업은 별도 관리자 계정을 활용할 수 있다. 마스터 로그인에 문제가 생기면 기존 서버 운영자 권한과 백업을 사용해 담당자와 복구한다.

관리 화면에서 기존 마스터의 삭제·정지·승인 해제·관리 권한 회수는 409다. 마스터 지정 전에는 종전의 마지막 관리자 보호가 동작한다.

## 5. 공유 DB 적용 상태

운영 DB는 NAS의 MySQL `mathsite`다. 2026-12-12 운영 DB에서 닉네임 고유 인덱스 `users_nickname_unique`가 적용된 것을 확인했다. 사이트의 가입·회원 수정은 공통 설정 행을 잠근 뒤 중복 검사와 저장을 수행한다.

이전 공동 개발에는 Filess.io MySQL을 사용했다. 당시에는 기존 중복 닉네임을 보존하고 해당 고유 인덱스 적용을 보류했다. 과거 DB를 가져올 때 중복이 남아 있다면 마이그레이션은 그 인덱스만 건너뛴다. 중복을 확인·정리한 뒤 `db:init`을 다시 실행하면 추가할 수 있다.

로컬 mathsite_test에는 매핑·제약을 적용해 검사했다. 기존 중복 닉네임과 누락된 member_fields 테이블을 함께 재현한 회귀 검사도 포함한다. 서버는 시작할 때 initialize를 호출해 필요한 구조를 준비한다.

이메일 인증 가입을 사용하던 당시의 공유 DB에서는 `signup_codes.sent_at`의 `NOT NULL` 제약 때문에 첫 인증코드를 저장할 때 오류가 났다. 이 제약을 조정한 뒤 실제 인증코드 발송과 기존 행 보존을 확인했다. 구형 자료를 위한 [마이그레이션](../database/migrate.js)에는 이 변경이 남아 있다. 현재 신규 가입은 소셜 인증 뒤 닉네임만 받는다.

회원 번호는 MySQL이 회원 행을 추가할 때 발급한다. 닉네임 중복 확인은 회원 번호를 발급하지 않는다. 소셜 인증과 닉네임을 검증한 뒤에 회원을 저장한다. 삽입 경쟁이나 트랜잭션 롤백으로 번호가 빌 수 있으며, 공유 DB에서 과거에 번호가 건너뛴 정확한 원인은 당시 기록이 필요하다. 기존 회원 번호는 권한·질문 등에서 참조한다.

## 6. Sequelize로 DB 수정하기

`src/models/`의 모델별 파일이 테이블 매핑의 기준이다. [모델 파일 대응표](code-map.md#모델-폴더-읽기)에서 수정할 테이블을 찾는다. 직접 SQL 파일과 query/execute 호출은 제거했다. `mysql2`는 Sequelize의 MySQL 드라이버로만 사용한다.

각 모델은 `Sequelize.Model`을 상속한다. `static init(sequelize)`에서 열·옵션을, `static associate(db)`에서 다른 모델과의 관계를 정의한다. [index.js](../src/models/index.js)가 기존 [database.js](../src/database.js)의 연결로 모든 모델의 `init`을 실행한 다음 `associate`를 호출한다. 관계 설정은 전달받은 `db`의 모델을 사용하고, 모델끼리 직접 불러오지 않는다. 공통 열 정의는 [attributes.js](../src/models/attributes.js)에 둔다.

[세션 저장소](../src/modules/auth/session-store.js)는 [WebSession 모델](../src/models/web-session.js)을 통해 세션 ID의 해시, 세션 데이터, 만료 시각과 폐기 상태를 저장한다. 최초 저장부터 4시간 동안 유효하며, 읽기 전용 요청은 만료 시각을 연장하지 않는다. 로그아웃 시 데이터를 비우고 폐기 상태를 남겨 늦게 끝난 요청이 해당 세션을 되살리는 것을 막는다. 만료 행은 서버가 15분마다 정리한다.

서비스의 `require('../../models')`는 `src/models/index.js`를 읽어 같은 모델을 가져온다. 모델 클래스를 직접 불러와 새 연결을 만들거나 서비스에서 다시 `init`하지 않는다. `init`은 실행 중인 프로그램에 모델을 등록하며, 실제 DB 준비는 아래의 `migrate`와 `sync()`가 맡는다.

클래스 이름은 `User`, `Course`처럼 쓰되 Sequelize의 `modelName`은 기존 소문자 이름(`users`, `courses` 등)을 유지한다. `sequelize.models`의 키와 기존 조회 관계 이름의 호환성을 위한 것이다. `tableName`·열의 `field`·인덱스·외래키·관계의 `as`도 기존 매핑을 유지하므로 파일 분리만으로 테이블이나 회원 데이터를 바꾸지 않는다.

```javascript
// 조회: 조건과 반환 관계를 객체로 전달한다.
const user = await User.findByPk(userId);
// 저장: 매핑한 모델 속성으로 갱신한다.
await user.update({ nickname: nextNickname });
```

[회원 모델](../src/models/user.js)의 `User.nickname`은 기존 DB의 `name` 열에 `field: 'name'`으로 매핑된다. 화면과 API는 nickname을 쓴다. 기존 자료를 보존하기 위한 매핑이며 역할의 `Role.name`이나 강사 이름과는 다르다.

닉네임·아이디·이메일은 각각 고유하다. 꺼 둔 항목을 받지 않고 가입할 수 있도록 세 열은 NULL을 허용한다. NULL이 여러 개 있는 것은 중복 닉네임 사용과 다르다.

열을 추가할 때는 모델과 `database/migrate.js`의 QueryInterface 처리를 함께 수정한다. `sync()`는 없는 테이블·인덱스를 준비하지만 기존 열 변경을 모두 알아서 처리하지 않는다. `force:true`나 `alter:true`로 공유 DB를 재구성하지 않는다. 현재 마이그레이션은 열 존재 확인, 필요한 NULL 허용 변경, 중복 검사, 모델 동기화를 수행한다.

그룹 이름은 `student_groups`, 학생과 그룹의 연결은 `group_members`에 저장한다. `mail_broadcasts`와 `mail_broadcast_deliveries`는 과거 학생 안내 메일의 요청과 발송 상태를 보존한다. 전체 모델 등록 목록은 [모델 진입점](../src/models/index.js), 관계는 [데이터 관계도](code-map.md#데이터-관계)와 각 모델의 `associate`에서 확인한다. 구형 메일 가입·복구·발송 자료와 남아 있는 구형 `site_settings` 테이블은 자동 삭제하지 않는다.

### 소셜 계정 테이블 이관

2026-11-23 공유 DB에 적용했다. 기존 회원 9명과 카카오 연결 2건을 보존했고, 나머지 15개 테이블의 모든 행을 이관 전 백업과 대조했다. 기존 구글 연결 행은 없었다. 전체 Mocha 94개와 두 DB 연결을 사용하는 동시 이관 검사, 빌드·서식 검사, 재시작 후 공개 API 응답을 확인했다. 외부 카카오·구글의 새 인증 화면을 이용한 실계정 로그인은 이번 검사에 포함하지 않았다.

전체 DB 백업과 소셜 연결 원본은 이 PC의 `.local/backups`에 보관하며 검증 기록은 `social-migration-verification.json`이다. 공유 DB를 사용하는 다른 PC에도 이 수정본을 적용해야 한다.

회원·인증, 회원 그룹, 강좌·시청 권한, 게시판 및 보존용 메일 테이블은 [데이터 관계도](code-map.md#데이터-관계)에서 확인한다. `kakao_accounts`와 `google_accounts`의 연결 정보는 이전 DB 이관 시 `social_accounts` 하나로 옮긴다.

| 열                 | 저장하는 정보                                                      |
| ------------------ | ------------------------------------------------------------------ |
| `provider`         | `kakao` 또는 `google`                                              |
| `app_key_hash`     | 연결할 앱·클라이언트의 식별 해시                                   |
| `provider_user_id` | 공급자가 발급한 계정 식별자                                        |
| `user_id`          | 기존 MathSite 회원 번호                                            |
| `user_scope`       | 회원별 중복 연결을 검사할 범위. 카카오는 앱 해시, 구글은 빈 문자열 |
| `created_at`       | 기존 계정을 연결한 시각                                            |

공급자·앱·외부 계정 조합은 하나의 회원에게 연결된다. 카카오는 앱마다 회원당 한 계정, 구글은 회원당 한 계정이라는 기존 제약을 `provider`, `user_scope`, `user_id`의 고유 인덱스로 유지한다.

이관할 때 공유 DB를 사용하는 구버전 서버를 종료하고 새 코드로 실행한다. `npm run db:init`과 서버 시작의 `initialize`가 다음 절차를 호출한다. [소셜 계정 이관 코드](../database/migrate-social-accounts.js)

1. 구형 테이블을 `_migration_kakao_accounts`, `_migration_google_accounts`로 바꾸어 복사 중 구버전 코드의 쓰기를 차단한다.
2. 테이블 구조와 연결 행을 `.local/backups/social-accounts-*.json`에 저장하고 저장 내용이 일치하는지 확인한다.
3. 트랜잭션 안에서 계정 식별자·회원 번호·연결 시각을 새 테이블에 복사한다. 이미 복사된 행은 모든 값이 일치하는지 확인하고, 다른 회원을 가리키면 이관을 중단한다.
4. 새 연결의 검증·커밋이 끝난 원본 임시 테이블을 정리한다. 중간에 중단되면 남아 있는 임시 테이블에서 다음 실행이 이어진다.

백업에는 계정 연결 정보가 들어 있으므로 서버의 비공개 `.local`에 보관한다. `.local`과 환경 설정은 Git·공유 ZIP 제외 대상이다. 원본 이름의 구형 테이블과 이관용 임시 테이블이 함께 발견되면 구버전 실행 여부를 확인한 뒤 다시 진행한다. 기존 `site_settings` 같은 다른 과거 테이블은 이 이관의 대상에 포함되지 않는다.

## 7. 회원 항목 스위치

학원 관리 → 가입·로그인 설정에는 아이디 사용과 카카오·구글 로그인이 있다. 닉네임은 신규 가입에 항상 필요하다. 관리 화면과 내 정보에서 기존 닉네임은 그대로 본다. 비워 둔 닉네임 대신 화면에 표시하는 회원 번호는 DB 값을 변경하지 않는다.

아이디나 소셜 공급자의 사용을 끄면 현재 관리자 및 승인 대기·활성 회원에게 남는 로그인 수단을 검사한다. 실제 설정을 마친 소셜 공급자를 하나 이상 켜 둔다. 기존 이메일 로그인은 과거에 활성화된 상태라면 계속 동작한다. 저장된 이메일은 기존 로그인 검증에서만 사용한다. [소셜 설정과 보호 규칙](social-login.md#관리자가-사용하는-체크-설정)

## 8. 회원가입·로그인·비밀번호 찾기

1. 가입 화면에서 카카오 또는 구글로 인증한다.
2. 닉네임을 입력하고 중복 확인 후 가입 신청한다.
3. 학원 관리 → 회원 관리에서 학생을 활성 상태로 승인하면 로그인할 수 있다.

가입 화면은 [RegisterPage.jsx](../client/src/pages/RegisterPage.jsx), 닉네임 중복 확인은 [register.service.js](../src/modules/auth/register.service.js), 소셜 가입은 [social.service.js](../src/modules/auth/social.service.js)에서 확인한다. 서버는 승인 대기 회원과 소셜 연결을 함께 저장하고 가입 확정 때도 닉네임 중복을 검사한다.

기존 회원은 내 정보에서 소셜 계정을 연결할 수 있다. 비밀번호 찾기는 연결된 공급자의 재인증을 통해 5분 복구 권한을 얻고, 새 비밀번호를 저장하면 이전 세션을 종료한다. 일회용 인증 상태, 회원 승인 상태, 세션 버전과 만료 시각을 검사한다.

## 9. 비밀번호 저장

`auth/password.js`의 PBKDF2-HMAC-SHA256은 비밀번호마다 임의 salt를 넣고 기본 **600,000회** 반복 계산한다. `PASSWORD_PBKDF2_ITERATIONS`로 600,000~2,000,000회 사이에서 설정할 수 있다. 저장값에는 알고리즘·반복 횟수·salt·해시가 들어간다. [OWASP 권고](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)를 참고했다.

기존 scrypt 해시는 기존 비밀번호로 검증하고 성공한 로그인 때 새 저장 형식으로 갱신한다. 과거의 짧은 비밀번호도 이 이전 과정은 허용하지만, 재설정은 8~128자만 받는다. 반복 횟수는 비밀번호 길이나 추측 용이성을 대신하지 않는다.

메일 가입 코드, 발신 계정 관리, 학생 발송, 관리자 초기화 메일 기능은 2026-12-11 작업에서 제거했다. 관련 DB 자료와 발신자 설정 파일은 보존되며 현재 앱의 인증·발송에 사용하지 않는다. 이전 흐름은 [변경 전 인수인계서](https://github.com/bhy0426/math/blob/5938ae8/docs/HANDOFF.md)에서 확인할 수 있다.

### 반 그룹과 시청 권한

**학원 관리 → 회원 그룹**에서 반 이름을 입력하고 만들기·이름 수정·삭제를 할 수 있다. 활성 상태의 일반 회원을 배정한다. 한 학생이 여러 반에 속할 수 있다.

그룹을 하나 고르면 권한 변경 대상이 표시된다. 변경하지 않을 학생의 체크를 해제한 뒤 강좌와 강의, 부여 또는 회수를 선택한다. 부여 기한은 기본 30일이며 만료일을 지정할 수 있다. 서버는 적용 시점에 학생의 그룹 소속과 승인 상태를 다시 확인한다. 저장 결과는 회원별 시청 권한이다. 이후 반에 들어온 학생은 별도 부여가 필요하고, 그룹에서 제외되거나 그룹 자체가 삭제돼도 이전 시청 권한은 해당 만료일까지 유지된다.

## 10. 강좌 화면과 영상

학생과 원장님은 같은 강좌 주소를 사용한다. 원장님은 **강좌 → 편집 모드**에서 강좌와 영상을 등록·수정할 수 있다. 학생별 시청 허가는 **학원 관리 → 회원 관리**에서 해당 학생을 선택해 처리한다. [영상 모듈 연결 위치](code-map.md)

### 영상·Nginx

```text
관리자 업로드 → 관리자 검사·Multer·파일 서명 검사 → Lecture 저장
  → PROCESSING → FFmpeg H.264/AAC HLS 변환 → READY 또는 FAILED
학생 재생 → 현재 권한 검사 → 보호된 원본 또는 HLS 주소
각 재생 목록·영상 조각 → 다시 권한 검사 → Express 또는 Nginx 내부 전송
```

영상은 MySQL에 넣지 않는다. 원본은 `UPLOAD_DIR`, 변환 결과는 `HLS_DIR` 또는 `UPLOAD_DIR/hls`에 보관한다. DB는 경로 식별자·상태·권한을 저장한다. 온라인 DB를 공유해도 각 PC 영상 파일은 자동 공유되지 않는다.

이 PC 도구 경로:

```text
.local/tools/ffmpeg/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe
.local/tools/nginx/nginx-1.30.6/nginx.exe
```

새 PC는 [FFmpeg](https://ffmpeg.org/download.html), [Nginx](https://nginx.org/en/download.html)를 별도로 준비하고 FFMPEG_PATH, NGINX_PATH, NGINX_PORT를 설정한다. 실행 파일은 공유 ZIP에 넣지 않는다.

```powershell
npm.cmd run media:check
npm.cmd run media:start
# http://127.0.0.1:8080/
npm.cmd run media:stop
```

템플릿은 `server/nginx.conf.template`, 생성 설정은 `.local/nginx`다. 보호 폴더는 internal이므로 직접 열 수 없다. 업로드 제한은 MP4/WebM·250MiB다. 변환은 한 프로세스 안에서 순서대로 처리한다. 서버를 시작하면 공유 DB의 `PROCESSING` 강의 중 이 서버에 원본이 있는 작업을 재개한다. 다른 PC에만 원본이 있는 작업은 상태를 유지한다. 수동 재변환도 로컬 원본을 확인한다. 재생 요청은 로컬 HLS 목록이 있으면 HLS, 원본만 있으면 원본 재생을 선택한다. 둘 다 없으면 404다.

교체 파일의 형식을 검사하고 변경을 DB에 저장한 후 기존 변환을 취소한다. 업로드 검증에서 잘못된 파일을 거절하면 기존 원본의 변환이 계속된다. 이 검사는 파일 헤더로 MP4·WebM을 구분한다. 파일 내용 전체의 재생 가능 여부는 FFmpeg 변환 결과에서 확인한다.

## 11. 검사와 연결 한도

```powershell
npm.cmd run db:start
npm.cmd test
npm.cmd run format:check
npm.cmd run db:stop
```

회원·강좌·게시판·소셜 인증·닉네임 중복 확인·회원 그룹을 Mocha로 검사한다. 테스트는 로컬 `mathsite_test` 합성 자료를 재생성한다. `.env.local`의 DB_HOST는 localhost 또는 127.0.0.1이어야 하며 테스트가 DB_NAME을 mathsite_test로 강제한다. 테스트용 DB·권한·로컬 MySQL은 미리 준비한다. 새 PC에서는 자신의 MySQL 서비스로 켜도 된다. 이 PC의 db:start/stop은 전용 MySQL 경로와 `.local/mysql-admin.env`가 필요한 보조 도구다. NAS에는 `mathsite_test` DB와 전용 계정이 준비되어 있고, 빌드가 곧 운영 반영이므로 `npm test --ignore-scripts`로 실행한다. 기준 결과와 Workbench 연결은 [NAS 작업 안내](NAS.md#5-테스트)에 있다. Nginx가 없는 환경에서는 실제 Nginx 시험이 pending으로 표시된다.

과거 Filess 공유 DB 연결 장애 당시 서버 쪽에는 유휴 상태(`Sleep`)인 세션 5개가 열려 있었다. 해당 세션을 정리한 후 API가 다시 응답했고 당시 가입을 검증했다. 유휴 세션도 계정의 동시 접속 한도를 사용한다.

원격 DB의 연결 한도는 사람 수나 수정 횟수가 아니라 **열린 연결 수**다. Workbench 탭·SQL 편집기·각 PC의 Node 서버가 따로 사용할 수 있다. Sequelize 풀은 PC당 max=1, min=0이며 10초 유휴 후 정리 대상이 된다. DB의 동시 접속 한도에 도달하면 API가 503과 Retry-After 헤더를 보낸다. 시작 중 한도에 걸려도 화면 서버는 열린다. 이때 서버가 20초마다 한 번씩 DB 준비를 재시도하고, 성공하면 정상 API 처리를 시작한다. 재연결과 데이터 준비 중에는 각 단계가 표시된다. 화면의 조회 요청은 서버가 보낸 시간 뒤에 다시 시도하며, 등록·수정 요청은 자동 재전송하지 않는다. 사용하지 않는 본인의 Workbench 연결이나 개발 서버를 닫은 뒤 다시 시도한다. DB가 새 접속까지 거절하면, 소유자가 Filess의 Shared → 해당 DB → Overview → Quick Actions → Kill connections에서 기존 연결을 일괄 종료할 수 있다. 팀원 작업도 끊긴다. 종료 직후의 연결 수는 종료 전 사용자를 알려 주지 않는다.

## 12. 공유·미완료 범위

공유 ZIP은 코드·package-lock·공개 CA·시험용 영상·문서만 포함한다. `.env`, `.env.local`, `.local`, 실제 영상·DB 백업·node_modules·dist는 제외한다. DB 원본 백업은 회원정보와 인증 데이터를 포함하므로 개인 보관 위치에 두고 Git이나 팀 인수인계 ZIP에 포함하지 않는다. 비밀값은 비공개 전달 후 각 PC에서 입력한다.

운영 사이트는 HTTPS로 공개되어 있고 닉네임 고유 제약을 적용했다. 외부 연결에서 남은 작업은 Google OAuth 클라이언트 등록과 현재 버전에서 카카오·구글 실계정 인증 확인이다. 과거 카카오 실계정 기록과 Mocha의 공급자 모의 응답 검사는 별도 검증이다. 보고서 PDF·대면 회의 사진·제출은 팀의 후속 작업이다.

## 13. 팀이 이어서 수정할 때

| 수정하려는 기능         | 먼저 열 파일                                                                                                                                                         | 변경 후 확인할 동작                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 관리자·학생의 강좌 화면 | [공용 강좌 페이지](../client/src/pages/courses/CoursesPage.jsx) → [강좌 라우터](../src/modules/courses/routes.js) → [강좌 서비스](../src/modules/courses/service.js) | 같은 주소에서 관리자에게 편집 버튼이 보이고, 학생의 직접 수정 요청은 서버가 거절한다.                                   |
| 강의 업로드·재생        | [강의 서비스](../src/modules/courses/lectures/service.js) → [변환 작업](../src/modules/courses/video.js)                                                             | 다른 PC의 원본이 없는 상태에서 서버를 켜도 변환 상태가 유지되는지, 잘못된 교체 요청 후 기존 영상이 재생되는지 확인한다. |
| 반 편성·일괄 권한       | [그룹 서비스](../src/modules/manager/groups.service.js)                                                                                                              | 반에서 학생을 제외했을 때 기존 권한과 일괄 변경 대상을 검증한다.                                                        |
| 가입·로그인 항목        | [회원 항목 서비스](../src/modules/user/member-fields.service.js) → [로그인 서비스](../src/modules/auth/service.js)                                                   | 공급자를 바꿨을 때 가입·복구와 기존 재로그인을 검증한다.                                                                |

강좌·강의·Q&A·공지의 요청 파일은 권한 미들웨어를 연결하고 HTTP 요청·응답을 처리한다. 입력 검증과 데이터 변경은 해당 모듈의 서비스에 모여 있다. 가입·프로필·관리자 수정도 동일한 회원 항목 규칙을 따르므로 필드를 추가할 때 세 화면과 로그인 테스트를 함께 본다.

관리자 화면에서 회원을 승인하거나 회원의 역할을 배정할 때는 [회원 서비스](../src/modules/manager/service.js)를, 역할 자체를 추가하거나 이름을 바꿀 때는 [역할 서비스](../src/modules/manager/roles.service.js)를 연다. 한 학생과 반 전체에 시청 권한을 줄 때는 같은 [기간 검사](../src/modules/courses/access.js)의 `accessPeriod`와 [권한 저장 함수](../src/modules/manager/lecture-access.service.js)의 `saveLectureGrants`를 사용한다. [모델 파일](code-map.md#모델-폴더-읽기)의 열 이름이나 관계를 바꿀 때는 해당 모델의 서비스와 [기존 DB 마이그레이션](../database/migrate.js)도 함께 살펴본다.

같은 브라우저의 다른 탭에는 설정 변경을 알리고, 다른 PC의 창은 다시 선택할 때 서버 설정을 읽는다. 계정이나 관리자 권한이 바뀌면 열어 둔 Q&A 상세와 같은 화면 상태를 비운다. 이 동작은 [로그인·설정 상태](../client/src/shared/auth.jsx)와 [공통 화면](../client/src/shared/components.jsx)에서 확인할 수 있다. [회원 항목 테스트](../tests/social.test.js)에서 설정 변경이 기존 회원 로그인과 가입·복구에 미치는 영향을 확인한다.

시연할 영상은 같은 저장소를 사용하는 서버에서 업로드·재생한다. 시연 전에 카카오·구글 가입 경로를 실제 계정으로 한 차례 확인한다. 보고서에 넣을 API 수와 각 라우터의 핵심 테스트, PDF와 대면회의 사진 준비 항목은 [기말 평가 점검표](requirements-status.md)에 모았다.
