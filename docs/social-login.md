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

신규 가입은 소셜 인증 뒤 닉네임만 받는다. 사용 가능한 소셜 공급자가 하나라도 있으면 체크 변경으로 모두 끌 수 없다. 승인 대기·활성 회원의 마지막 로그인 수단이 사라지는 변경도 409로 거절한다.

## 마스터의 키 관리

1. [마스터 계정을 준비](HANDOFF.md#마스터-계정-설정)하고 `APP_URL`과 같은 출처로 접속한다. 운영은 HTTPS, 개발은 로컬 루프백 주소에서만 HTTP를 쓴다. 마스터와 유효한 `APP_URL`이 있어야 **학원 관리 → 가입·로그인 설정 → 소셜 로그인 키 관리**가 보인다.
2. 공급자 콘솔에서 앱을 준비하고 화면에 표시된 리디렉션 URI를 그대로 등록한다. 카카오는 `/auth/kakao/callback`, 구글은 `/auth/google/callback`을 사용한다. 앱을 만들거나 공급자에게 키를 발급받는 작업은 각 콘솔에서 한다.
3. **키 등록** 또는 **키 수정**을 눌러 아래 두 값과 MathSite 마스터 비밀번호를 입력한다. 로그인 사용 체크는 따로 저장한다.
4. **키 조회**도 매번 마스터 비밀번호를 다시 확인한다. 조회한 값은 요청 시작부터 최대 20초 동안 보이고 창이나 탭을 벗어나면 닫힌다. 비밀번호 확인 실패는 같은 회원의 로그인 시도 한도에 포함된다.

| 공급자                                    | Client ID                              | Client Secret          |
| ----------------------------------------- | -------------------------------------- | ---------------------- |
| [카카오](https://developers.kakao.com/)   | REST API 키 `KAKAO_REST_API_KEY`       | `KAKAO_CLIENT_SECRET`  |
| [구글](https://console.cloud.google.com/) | 웹 앱 클라이언트 ID `GOOGLE_CLIENT_ID` | `GOOGLE_CLIENT_SECRET` |

Client ID는 공급자의 인증 화면으로 이동할 때 `client_id`로 전달하는 공개 식별자다. Client Secret은 서버가 인증 코드를 토큰으로 바꿀 때 사용하는 비밀값이다. 관리 화면이 처음 받는 `keyAccess.publicKey`는 키 관리 요청용 공개키다. 시크릿과 비밀번호는 화면 캡처·로그·문서에 남기지 않는다.

### 저장 후 확인

서버는 ID·시크릿과 `APP_URL`에서 만든 복귀 주소를 비공개 `.env`에 저장한다. 파일에는 평문으로 보관하므로 파일과 백업의 읽기 권한을 제한한다. DB에는 해당 공급자 설정의 `revision`을 올리고 커밋 후 현재 서버 프로세스에 반영한다. 이 프로세스는 재시작할 필요가 없다.

같은 키를 다시 저장해도 해당 공급자에서 진행 중이던 가입·복구·인증은 처음부터 다시 시작한다. 앱 ID 교체 시 기존 연결이 새 앱으로 자동 이전되지 않는다. 마지막 로그인 수단을 잃는 회원이 있으면 저장이 거절된다. 설정 버전이나 파일 충돌로 409가 나오면 변경 내용을 확인한 뒤 화면을 다시 연다.

화면의 **등록됨**은 설정 형식이 갖춰졌다는 의미다. 사용 체크를 켜고 실제 인증 화면에서 로그인과 복귀를 확인한다. [키 관리 API](API.md#소셜-로그인-키-관리)

## 코드를 수정할 때

1. [MemberSettings.jsx](../client/src/pages/manager/MemberSettings.jsx)와 [회원 설정 서비스](../src/modules/manager/member-settings.service.js)는 로그인 사용 체크와 마지막 수단 보호를 담당한다.
2. [SocialKeys.jsx](../client/src/pages/manager/SocialKeys.jsx) → [공통 전송 모듈](../shared/key-envelope.mjs) → [키 관리 서비스](../src/modules/manager/social-keys.service.js) → [파일 저장](../src/modules/auth/social-env.js) 순으로 조회·저장을 따라간다.
3. [로그인 옵션](../src/modules/auth/login-options.service.js)에서 사용 여부와 버전을 읽고 [소셜 인증](../src/modules/auth/social.service.js)과 [비밀번호 복구](../src/modules/auth/service.js)에서 다시 검증한다.

기존 `member_fields` 테이블에 `kakao_login`, `google_login` 두 행과 `revision` 열을 사용한다. 기존 회원과 이메일 저장값은 보존된다. `users.password_login_enabled`는 사용자가 실제로 설정한 비밀번호인지 구분한다. 소셜 가입의 무작위 내부 해시를 로그인 가능한 비밀번호로 오판하지 않기 위한 값이다. 기존 회원의 값은 `null`로 보존하며, 소셜 연결이 있는 기존 회원은 비밀번호 로그인 또는 재설정을 성공해야 비밀번호 수단을 확인된 것으로 취급한다. 이 확인 전에는 마지막 소셜 로그인을 끄는 설정이 차단될 수 있다.

## Google Cloud 준비

[Google Cloud 콘솔](https://console.cloud.google.com/)에서 프로젝트와 동의 화면을 준비하고 **웹 애플리케이션**용 OAuth 클라이언트를 발급받는다. 테스트 상태인 경우 사용할 테스트 계정을 등록한다. 승인된 리디렉션 URI에는 키 관리 화면에 표시된 구글 주소를 입력한다. 로컬과 운영의 주소가 다르면 각각 등록한다.

서버는 `openid` 범위로 인증하고 `state`와 PKCE를 확인한다. 토큰 교환 후 Google userinfo의 `sub`로 회원을 식별한다. 이메일이나 이름이 같아도 기존 회원과 자동 병합하지 않는다. [웹 서버 OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) · [OpenID Connect와 sub](https://developers.google.com/identity/openid-connect/openid-connect)

## 공통 흐름

| 목적           | 시작 경로                                         | 결과                                                 |
| -------------- | ------------------------------------------------- | ---------------------------------------------------- |
| 로그인         | `/auth/google` 또는 `/auth/kakao`                 | 연결 회원의 기존 역할·승인 상태로 로그인             |
| 기존 회원 연결 | `/auth/google/link` 또는 `/auth/kakao/link`       | 로그인한 현재 회원에게만 연결                        |
| 비밀번호 찾기  | `/auth/google/recover` 또는 `/auth/kakao/recover` | 연결된 활성 회원의 5분 복구 세션                     |
| 신규 가입      | `POST /auth/{공급자}/register`                    | 공급자 인증 후 닉네임을 입력하면 승인 대기 학생 가입 |

`GET /auth/{공급자}/status`에서 공급자 설정 상태와 가입 필요·연결 여부를 읽는다. 공통 인증 설정은 `GET /api/auth/fields`, 가입 닉네임 중복 확인은 `POST /api/auth/register/check`에서 처리한다. 이 응답들은 OAuth 앱 ID와 시크릿을 포함하지 않는다.

## 실계정 확인 순서

로그인 화면은 기존 로그인 정보와 비밀번호 입력 → 일반 로그인 버튼 → 카카오 로그인 → Google로 로그인 순서다. 사용을 끈 공급자는 숨기고, 연결 설정이 없는 공급자는 `(준비 중)`으로 표시한다. 배치는 `LoginPage.jsx`와 `style.css`의 `page--login`, 공급자 버튼은 공통 `SocialProviders.jsx`에서 수정한다. 가입·연결·복구 버튼은 기존 동작과 배치를 유지한다.

로그인 심볼은 `client/src/assets`에 보관한다. 카카오 심볼은 [공식 로그인 리소스](https://developers.kakao.com/tool/resource/login)의 SVG 경로, Google G는 [공식 브랜드 가이드](https://developers.google.com/identity/branding-guidelines)의 이미지를 사용한다. 로그인 처리는 기존 서버 인가 코드 방식이며 별도 로그인 SDK는 추가하지 않았다.

기존 회원으로 로그인 → 내 정보에서 공급자 연결 → 로그아웃 → 공급자 로그인으로 동일 회원인지 확인 → 로그아웃 → 비밀번호 찾기에서 같은 공급자 인증 → 새 비밀번호 설정 → 일반 로그인 확인.

비밀번호 복구는 내 정보에서 미리 연결한 소셜 계정의 인증을 요구한다.

소셜 로그인도 MySQL 세션 저장소를 사용한다. 같은 DB와 `SESSION_SECRET`으로 재시작하면 유효한 로그인 세션이 유지된다. 서버가 재시작되면 키 관리용 전송 공개키가 바뀌므로 열어 둔 설정 화면을 새로고침한다.

## 검증 범위

`npm run test:social`은 공급자 모의 응답으로 가입·연결·승인 대기·비밀번호 복구를 검사한다. `npm run test:social-keys`는 합성 키와 임시 설정 파일로 마스터 권한, 비밀번호 재확인, 키 조회·저장, 재전송과 설정 충돌 거절, 마지막 로그인 수단 보호를 검사한다. 두 시험 모두 실제 공급자 로그인은 별도로 확인해야 한다.
