# 카카오 연결

공통 동작과 구글 설정은 [소셜 로그인 안내](social-login.md)를 본다.

계정 연결 저장은 `social_accounts`의 `provider=kakao` 행과 공통 `auth/social.repository.js`가 담당한다. 이전 `kakao_accounts`의 앱 해시·카카오 회원번호·MathSite 회원번호·연결 시각은 [소셜 계정 이관](HANDOFF.md#소셜-계정-테이블-이관)으로 옮긴다.

2026-11-08 MathSite 전용 앱과 실제 카카오 로그인 연결을 확인한 기록이 있다. 2026-11-16에는 Sequelize·공통 인증 서비스·비밀번호 복구로 재구성했고 공급자 응답 대체 검사로 확인했다. **이번 변경의 실계정 로그인은 다시 확인하지 않았다.**

카카오 개발자 앱에서 카카오 로그인을 활성화하고 REST API 키와 활성화된 Client Secret을 준비한다. 개발자 콘솔에 실행 환경의 복귀 주소를 등록한다.

| 실행 환경                 | 등록할 복귀 주소                               |
| ------------------------- | ---------------------------------------------- |
| 운영 NAS                  | `https://math.cresero.com/auth/kakao/callback` |
| Windows 로컬(3000번 포트) | `http://127.0.0.1:3000/auth/kakao/callback`    |

`.env`에 `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`, 등록한 주소와 동일한 `KAKAO_REDIRECT_URI`를 입력한다. 서버를 다시 실행하고 **학원 관리 → 가입·로그인 설정**에서 카카오 로그인 사용을 켠다. `localhost`와 `127.0.0.1`은 다른 쿠키 호스트이므로 로그인 시작·연결·복귀에 같은 호스트와 포트를 사용한다.

기존 회원은 로그인한 뒤 **내 정보 → 카카오 연결**을 사용한다. 신규 회원은 카카오 인증 후 닉네임만 입력하고 중복 확인을 거쳐 가입을 신청한다. 관리자가 승인한 뒤 로그인할 수 있다.

비밀번호 찾기의 `/auth/kakao/recover`는 prompt=login으로 다시 인증하고, 기존 연결의 회원에게만 5분 복구 세션을 발급한다. 회원번호 원문은 서버에서 확인하며 브라우저 입력값을 신뢰하지 않는다. 토큰은 확인에만 사용하고 저장·노출하지 않는다.

공식 문서: [설정](https://developers.kakao.com/docs/ko/kakaologin/prerequisite), [REST API와 재인증](https://developers.kakao.com/docs/ko/kakaologin/rest-api).
