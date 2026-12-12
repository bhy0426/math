# 카카오·구글 로그인과 비밀번호 복구

두 공급자는 `auth/social.service.js`의 인증 흐름과 `auth/social.repository.js`의 계정 저장 함수를 공유한다. 외부 API 통신은 `kakao.client.js`·`google.client.js`에서 각각 처리하고, 환경변수 설정은 `social.config.js`, 공급자별 서비스 구성은 `social-provider-services.js`에서 함께 처리한다.

연결 정보는 `social_accounts`에 저장한다. `provider`, `app_key_hash`, `provider_user_id`가 외부 계정을 식별하고 `user_id`가 기존 MathSite 회원을 가리킨다. `user_scope`로 카카오의 앱별 연결과 구글의 회원당 한 계정 제약을 보존한다. 기존 두 테이블의 연결·생성 시각은 백업 후 통합한다. [DB 이관 절차](HANDOFF.md#소셜-계정-테이블-이관)

## 관리자가 사용하는 체크 설정

학원 관리 → 가입·로그인 설정에서 아이디 사용과 카카오·구글 로그인을 설정한다. 닉네임은 신규 가입에 필수다. 소셜 로그인 설정을 끄더라도 회원이나 연결 계정은 삭제하지 않는다.

| 사용 체크 | 외부 연결 설정 | 화면과 서버 동작                                                                                                 |
| --------- | -------------- | ---------------------------------------------------------------------------------------------------------------- |
| 끔        | 어느 상태든    | 로그인·가입·내 정보 연결·복구에서 해당 버튼을 숨긴다. 인증 시작·연결·복구·콜백·소셜 가입을 직접 요청해도 404다.  |
| 켬        | 미완료         | 버튼은 `(준비 중)`으로 표시하고 누를 수 없게 한다. 관리 화면에서 연결 설정 필요를 안내한다. 인증 요청은 503이다. |
| 켬        | 완료           | 같은 기능을 카카오/구글의 기존 인증 경로로 이용한다.                                                             |

신규 가입은 소셜 인증을 마친 뒤 닉네임 하나를 입력한다. 기존 회원의 마지막 로그인 수단을 없애거나, 실제 연결을 마친 소셜 공급자를 모두 끄는 변경은 409로 거절한다. 설정 실패 시 개별 항목이 따로 저장되지 않는다.

진행 중인 인증·가입·복구 증명은 소셜 공급자 설정의 변경 번호를 확인한다. 해당 공급자를 껐다 켜면 다시 인증해야 한다. 서버는 외부 공급자 응답을 받은 뒤 저장 직전에 정책을 다시 확인한다.

## 코드를 수정할 때

1. `client/src/shared/SocialProviders.jsx`: 4개 화면이 공유하는 소셜 버튼과 연결/가입 상태 조회. `auth.jsx`가 사용 설정을 공유하고 설정 저장·화면 이동·포커스·주기 확인 때 갱신한다.
2. `client/src/pages/manager/MemberSettings.jsx`: 아이디 사용과 소셜 2항목을 같은 PATCH 요청으로 저장한다.
3. `src/modules/manager/member-settings.service.js`: 입력 검증, 마지막 로그인 수단 보호, 설정의 원자적 저장을 담당한다.
4. `src/modules/auth/login-options.service.js`: 켬/끔·연결 준비·정책 번호를 공통으로 읽고 인증 증명을 검사한다. 키·비밀값은 공개 응답에서 제외한다.
5. `social.service.js`와 `auth/service.js`: 실제 소셜 인증·가입·비밀번호 복구가 위 정책을 다시 확인한다.

기존 `member_fields` 테이블에 `kakao_login`, `google_login` 두 행과 `revision` 열을 사용한다. 기존 회원과 이메일 저장값은 보존된다. `users.password_login_enabled`는 사용자가 실제로 설정한 비밀번호인지 구분한다. 소셜 가입의 무작위 내부 해시를 로그인 가능한 비밀번호로 오판하지 않기 위한 값이다. 기존 회원의 값은 `null`로 보존하며, 소셜 연결이 있는 기존 회원은 비밀번호 로그인 또는 재설정을 성공해야 비밀번호 수단을 확인된 것으로 취급한다. 이 확인 전에는 마지막 소셜 로그인을 끄는 설정이 차단될 수 있다.

모든 변경은 Sequelize 모델과 마이그레이션으로 처리하며 새 API 경로나 새 테이블은 추가하지 않는다. 외부 키는 기존 비공개 `.env`에 유지한다. 체크 설정이 외부 OAuth 앱을 생성하거나 키를 발급하지는 않는다.

## Google Cloud 준비

실제 Google 계정 로그인에는 시연할 서버에 Google OAuth 클라이언트 설정이 필요하다.

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 MathSite용 프로젝트를 선택하거나 준비한다.
2. Google Auth Platform에서 앱 이름·지원 이메일 등 동의 화면 정보를 설정한다. 테스트 상태라면 사용할 테스트 계정을 등록한다.
3. OAuth 클라이언트 유형을 **웹 애플리케이션**으로 준비한다.
4. 승인된 리디렉션 URI에 아래 주소를 정확히 등록한다.

```text
https://math.cresero.com/auth/google/callback
```

5. NAS 서비스에서는 발급받은 값을 `/home/hayeon/MathSite/app/.env`에만 입력한다. PC의 이전 프로젝트 `.env`를 통째로 덮어쓰지 않는다.

```dotenv
GOOGLE_CLIENT_ID=본인_클라이언트_ID
GOOGLE_CLIENT_SECRET=본인_클라이언트_비밀값
GOOGLE_REDIRECT_URI=https://math.cresero.com/auth/google/callback
```

6. 서버를 재시작하고 관리 화면의 구글 로그인 사용을 켠다. 로그인 화면에서 구글 로그인 또는 내 정보에서 구글 연결을 확인한다. Windows 로컬에서는 `http://127.0.0.1:3000/auth/google/callback`을 개발자 콘솔에 추가하고 `.env`의 `GOOGLE_REDIRECT_URI`도 같은 값으로 설정한다.

현재 구현은 서버의 인가 코드 방식이며 openid 식별자만 요구한다. 서버가 토큰을 교환한 뒤 Google userinfo의 `sub`로 계정을 구분한다. 이메일·이름을 받아 기존 계정과 자동 병합하지 않는다. 직접 제출한 ID 토큰을 디코딩해서 인증으로 쓰는 경로는 없다. state·PKCE로 인증 시작과 callback을 연결하고 토큰은 DB·프론트·로그에 저장하지 않는다.

공식 문서: [웹 서버 OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [OpenID Connect와 sub](https://developers.google.com/identity/openid-connect/openid-connect).

## 공통 흐름

| 목적           | 시작 경로                                         | 결과                                                 |
| -------------- | ------------------------------------------------- | ---------------------------------------------------- |
| 로그인         | `/auth/google` 또는 `/auth/kakao`                 | 연결 회원의 기존 역할·승인 상태로 로그인             |
| 기존 회원 연결 | `/auth/google/link` 또는 `/auth/kakao/link`       | 로그인한 현재 회원에게만 연결                        |
| 비밀번호 찾기  | `/auth/google/recover` 또는 `/auth/kakao/recover` | 연결된 활성 회원의 5분 복구 세션                     |
| 신규 가입      | `POST /auth/{공급자}/register`                    | 공급자 인증 후 닉네임을 입력하면 승인 대기 학생 가입 |

공급자별 설정·가입 필요·연결 여부는 `GET /auth/{공급자}/status`로 읽는다. 인증 시작·연결·복구·콜백·가입도 `/auth/{공급자}` 아래에 있다. 공통 인증 설정은 `GET /api/auth/fields`, 가입 닉네임 중복 확인은 `POST /api/auth/register/check`를 사용한다. 키·비밀값은 응답하지 않는다.

## 실계정 확인 순서

로그인 화면은 기존 로그인 정보와 비밀번호 입력 → 일반 로그인 버튼 → 카카오 로그인 → Google로 로그인 순서다. 사용을 끈 공급자는 숨기고, 연결 설정이 없는 공급자는 `(준비 중)`으로 표시한다. 배치는 `LoginPage.jsx`와 `style.css`의 `page--login`, 공급자 버튼은 공통 `SocialProviders.jsx`에서 수정한다. 가입·연결·복구 버튼은 기존 동작과 배치를 유지한다.

로그인 심볼은 `client/src/assets`에 보관한다. 카카오 심볼은 [공식 로그인 리소스](https://developers.kakao.com/tool/resource/login)의 SVG 경로, Google G는 [공식 브랜드 가이드](https://developers.google.com/identity/branding-guidelines)의 이미지를 사용한다. 로그인 처리는 기존 서버 인가 코드 방식이며 별도 로그인 SDK는 추가하지 않았다.

기존 회원으로 로그인 → 내 정보에서 공급자 연결 → 로그아웃 → 공급자 로그인으로 동일 회원인지 확인 → 로그아웃 → 비밀번호 찾기에서 같은 공급자 인증 → 새 비밀번호 설정 → 일반 로그인 확인.

비밀번호 복구는 내 정보에서 미리 연결한 소셜 계정의 인증을 요구한다.

카카오는 [별도 설정](kakao-setup.md)을 본다. NAS에서는 HTTPS·실제 도메인 callback을 사용한다. 소셜 로그인도 같은 MySQL 세션 저장소를 사용한다. 같은 DB와 `SESSION_SECRET`으로 재시작하면 유효한 로그인 세션이 유지된다.

## 검증 범위

Mocha는 공급자 모의 응답으로 닉네임 가입, 승인 대기, 기존 소셜 연결 보존, 공급자 설정 변경, 비밀번호 재설정을 확인한다. 2026-12-12 운영 상태 API에서 카카오는 사용 가능했고 구글은 OAuth 설정이 비어 있었다. 공급자 상태 조회와 실계정 로그인은 별도 확인이다.
