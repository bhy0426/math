# MathSite

React + Express + Sequelize + MySQL로 만드는 학원 사이트. 관리자가 학생을 승인하고 **개별 강의의 시청 권한**을 부여한다. 강좌 안에 여러 강의가 있다.

## 코드를 처음 볼 때

공지 하나가 DB에 저장되는 과정을 먼저 따라가면 다른 기능도 같은 방식으로 읽을 수 있다. [공지 화면](client/src/pages/BoardsPage.jsx)에서 저장을 누르면 `POST /api/boards`로 요청한다. [공지 라우터](src/modules/boards/routes.js)가 관리자 권한을 확인하고 `service.create`에 요청 값을 넘긴다. [공지 서비스](src/modules/boards/service.js)는 제목과 내용을 검사하고, [공지 모델](src/models/board.js)의 `Board.create`로 저장한다. [핵심 API 테스트](tests/api.test.js)에서 관리자와 학생의 결과를 비교할 수 있다.

DB 모델은 `src/models/` 안에서 테이블마다 파일 하나로 나뉜다. [회원 모델](src/models/user.js)의 `init`에서 열을, `associate`에서 다른 모델과의 관계를 읽는다. [모델 진입점](src/models/index.js)은 기존 DB 연결을 받아 전체 모델을 등록한 다음 관계를 연결한다. 전체 파일과 테이블의 대응은 [모델 구조 지도](docs/code-map.md#모델-폴더-읽기)에 있다.

1. [화면과 API 구조 지도](docs/code-map.md)에서 수정할 기능을 고른다. 화면은 `client/src`, 서버는 `src`에 있다.
2. [강좌 페이지](client/src/pages/courses/CoursesPage.jsx)에서 학생과 원장님이 같은 강좌를 여는 흐름을 본다. 원장님이 편집 모드를 켜면 강좌와 영상 편집 도구가 나타난다.
3. [관리자 화면](client/src/pages/manager/ManagerPage.jsx)에서 회원 관리, 회원 그룹, 가입·로그인 설정, 메일 관리, 메일 발송 탭을 연결한다.
4. [API 목록](docs/API.md)과 [파일·함수 안내](docs/functions.md)에서 해당 요청의 서버 코드와 Mocha 테스트를 찾는다.

공통 회원 항목 규칙은 `src/modules/user`, 관리자 설정 저장은 `src/modules/manager`, 발신 계정 등록·메일 전송은 `src/modules/mail`에서 읽는다. 카카오·구글 계정 연결은 `social_accounts` 테이블과 `auth/social.repository.js`를 공유한다. 기존 DB를 새 코드로 실행할 때는 [소셜 계정 이관 절차](docs/HANDOFF.md#소셜-계정-테이블-이관)를 따른다.

하연이가 영상 모듈을 연결할 곳은 [영상 입력 폼](client/src/pages/courses/LectureEditor.jsx)과 [재생 컴포넌트](client/src/pages/courses/VideoPlayer.jsx)다. 서버는 [강의 라우터](src/modules/courses/lectures/routes.js)에서 요청을 받아 강좌 소속과 시청 권한을 검사한다.

## 회원과 발신 메일

- **회원 관리**에서 학생을 선택해 가입을 승인하거나 정지하고 회원 정보·역할·강의별 시청 기간을 수정한다.
- **회원 그룹**에서 반을 만들고 학생을 배정한다. 그룹을 선택한 뒤 일부 학생을 제외하고 선택한 강의의 시청 권한을 일괄 부여·회수할 수 있다.
- **가입·로그인 설정**에서 아이디·닉네임·이메일과 카카오·구글 로그인의 사용 여부를 함께 저장한다. 회원가입은 켜 둔 항목마다 중복을 확인한다. 이메일이 켜져 있으면 메일 인증, 꺼져 있으면 켜 둔 소셜 계정을 사용한다. 기존 회원의 마지막 로그인 수단을 없애는 설정은 거절한다. [설정 조합·코드 읽는 순서](docs/social-login.md)
- **메일 관리**와 **메일 발송** 탭은 이메일 사용을 켜면 나타난다. 메일 관리에서 Gmail 또는 네이버 주소와 앱 비밀번호를 입력하고 그 주소에서 받은 코드로 등록한다. 등록한 뒤 탭을 열면 메일 서버 연결을 자동으로 검사한다. [등록·연결 상태 확인](docs/HANDOFF.md)
- **메일 발송**에서 등록된 발신 주소로 학생 안내를 보낸다. 그룹을 고르고 받지 않을 학생의 체크를 해제한 뒤 제목·본문·최종 수신자를 확인한다. 학생마다 별도 메일을 보낸다.

[인수인계서](docs/HANDOFF.md) · [기말 평가 항목](docs/requirements-status.md) · [카카오·구글 설정](docs/social-login.md)

## 현재 페이지에서 내용 편집하기

NAS 사이트에서 관리자로 로그인한 뒤 **페이지 편집**을 누르면 기존 페이지에서 WordPress 기본 글·사진 도구를 쓸 수 있다. 글 서식·정렬·사진 크기·교체와 미리보기·실행 취소를 지원한다. 본문 블록은 추가할 수 있고 새 기능 버튼은 제한한다. [사용법과 코드 읽는 순서](docs/page-editor.md)

## 실행

> **NAS(운영 서버)에서 작업한다면** [NAS 작업 안내](docs/NAS.md)를 먼저 본다. 실제 포트, 빌드·재시작, 테스트, 커밋 방법이 정리되어 있다. 아래 명령은 Windows PC 기준이다.

Node.js 22.13 이상. `.env.example`을 `.env`로 복사하고 본인의 DB·세션 설정을 입력한다. DB 자체와 접속 계정은 먼저 준비해야 한다.

```powershell
npm.cmd ci
npm.cmd run db:init
npm.cmd run dev
```

기본 주소는 `http://127.0.0.1:3000/`. `npm.cmd start`는 React를 빌드한 뒤 실행한다. 서버 시작 때 필요한 테이블을 확인·준비한다. 중복 회원을 삭제하거나 자동으로 이름을 바꾸는 초기화 코드는 없다.

## 검사

이 PC의 전용 MySQL과 `.env.local`, FFmpeg·Nginx를 준비한 뒤 실행한다. NAS에는 테스트 DB가 이미 준비되어 있으며 `npm test --ignore-scripts`로 실행한다. ([NAS 작업 안내 5절](docs/NAS.md#5-테스트))

```powershell
npm.cmd run db:start
npm.cmd test
npm.cmd run format:check
```

Mocha 통합 테스트에는 회원 중복 확인과 관리자 발신 계정 교체 검사도 포함된다. Nginx가 설치되지 않은 환경에서는 실제 Nginx 시험 1개가 pending(건너뜀)으로 표시된다. 테스트는 localhost의 `mathsite_test` 자료만 재생성하며 가입 코드는 테스트 편지함에서 확인한다.

## 공유

공백 4칸, `npm run format` 사용. `.env`, `.env.local`, `.local`, 영상·백업, `node_modules`, `dist`는 Git·공유 ZIP에서 제외한다. 새 PC의 연결 설정과 도구 준비는 [인수인계서](docs/HANDOFF.md)에 있다. 커밋은 NAS에서 각자 자기 계정으로 하고, PC로 옮겨야 하면 폴더 복사 대신 패치 파일을 쓴다. ([NAS 작업 안내 4절](docs/NAS.md#4-커밋하는-방법))
