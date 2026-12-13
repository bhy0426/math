# MathSite

React + Express + Sequelize + MySQL로 만드는 학원 사이트. 관리자가 학생을 승인하고 **개별 강의의 시청 권한**을 부여한다. 강좌 안에 여러 강의가 있다.

## 코드를 처음 볼 때

[공지 화면](client/src/pages/BoardsPage.jsx)은 새 공지를 저장할 때 등록 키(`Idempotency-Key`)와 함께 `POST /api/boards`를 보낸다. [공지 라우터](src/modules/boards/routes.js)가 관리자 권한을 확인하고 [서비스](src/modules/boards/service.js)의 `create`를 호출한다. 서비스는 처음이면 새 공지를 저장하고 같은 요청을 재시도하면 기존 공지를 반환한다. [공지 테스트](tests/board-qa.test.js)에서 두 경우를 비교할 수 있다.

DB 모델은 `src/models/` 안에서 테이블마다 파일 하나로 나뉜다. [회원 모델](src/models/user/user.js)의 `init`에서 열을, `associate`에서 다른 모델과의 관계를 읽는다. [모델 진입점](src/models/index.js)은 기존 DB 연결을 받아 전체 모델을 등록한 다음 관계를 연결한다. 전체 파일과 테이블의 대응은 [모델 구조 지도](docs/code-map.md#모델-폴더-읽기)에 있다.

1. [화면과 API 구조 지도](docs/code-map.md)에서 수정할 기능을 고른다. 화면은 `client/src`, 서버는 `src`에 있다.
2. [강좌 페이지](client/src/pages/courses/CoursesPage.jsx)에서 학생과 원장님이 같은 강좌를 여는 흐름을 본다. 원장님이 편집 모드를 켜면 강좌와 영상 편집 도구가 나타난다.
3. [관리자 화면](client/src/pages/manager/ManagerPage.jsx)에서 회원 관리, 회원 그룹, 가입·로그인 설정 탭을 연결한다.
4. [API 목록](docs/API.md)과 [파일·함수 안내](docs/functions.md)에서 해당 요청의 서버 코드와 Mocha 테스트를 찾는다.

공통 회원 항목 규칙은 `src/modules/user`, 관리자 설정 저장은 `src/modules/manager`에서 읽는다. 카카오·구글 계정 연결은 `social_accounts` 테이블과 `auth/social.repository.js`를 공유한다. 기존 DB를 새 코드로 실행할 때는 [소셜 계정 이관 절차](docs/HANDOFF.md#소셜-계정-테이블-이관)를 따른다.

하연이가 영상 모듈을 연결할 곳은 [영상 입력 폼](client/src/pages/courses/LectureEditor.jsx)과 [재생 컴포넌트](client/src/pages/courses/VideoPlayer.jsx)다. 서버는 [강의 라우터](src/modules/courses/lectures/routes.js)에서 요청을 받아 강좌 소속과 시청 권한을 검사한다.

## 회원가입과 승인

카카오 또는 구글 인증을 마친 신규 사용자가 닉네임을 입력하고 중복 확인 후 가입을 신청한다. 관리자가 회원 관리에서 승인하면 로그인할 수 있다. 기존 회원의 비밀번호 로그인과 소셜 계정 연결은 계속 사용할 수 있다. 예전에 로그인에 쓰던 이메일은 기존 계정 인증에만 사용한다.

학원 관리에는 회원 관리, 회원 그룹, 가입·로그인 설정이 있다. 그룹과 강의 시청 권한은 기존대로 관리할 수 있다. 소셜 공급자 설정과 복구 절차는 [카카오·구글 로그인 안내](docs/social-login.md)에 있다.

## 현재 페이지에서 내용 편집하기

원장은 화면 맨 위의 **페이지 편집**을 눌러 편집 도구를 켠다. 메인·학원 소개·강좌 목록·공지사항과 **학원 관리 → 가입·로그인 설정** 안의 로그인·회원가입 안내에서 사용할 수 있다. 평소에는 영역 경계와 **객체 편집** 버튼이 숨겨진다. 강좌 관리, 질문 답변, 공지 작성 같은 업무는 기존 메뉴에서 처리한다.

- **메인 배치**에서 왼쪽 손잡이를 다른 영역 위로 끌거나 ↑·↓를 눌러 순서를 바꾼다. 오른쪽 아래 손잡이 또는 **배치**에서 너비와 최소 높이를 조절한다. 데스크톱은 12칸 중 4~12칸을 쓰고 작은 화면은 한 줄에 하나씩 표시한다. **미리보기** 후 **배치 저장**을 누르거나 **변경 취소**로 되돌린다.
- PC에서 **자유 배치**를 누르면 기존 영역의 표시 위치에서 시작한다. 영역 왼쪽 손잡이를 빈 곳이나 다른 영역 위로 끌어 놓는다. 전체 폭이면 먼저 오른쪽 아래를 끌어 너비를 줄인다. 손잡이를 선택하고 방향키로 1px, Shift와 방향키로 10px씩 조정할 수 있다.
- 겹친 곳은 상단 **영역** 목록에서 큰 번호가 앞에 표시된다. 가려진 영역도 목록에서 선택한 뒤 앞뒤로 보내거나 **위치·크기**에서 좌표를 바꿀 수 있다. **자동 정렬**은 자유 좌표를 지우고 현재 순서대로 12칸에 배치한다. 미리보기로 확인한 뒤 **배치 저장**을 누른다. 980px 이하에서는 현재 순서로 한 열에 표시한다.
- **영역 추가**로 메인에 글·사진 자유 영역을 최대 8개 만들 수 있다. 자유 영역은 **배치**에서 복제·삭제할 수 있다. 기본 5개 영역은 유지된다. 배너·바로가기·강좌·공지 목록·자유 영역의 **객체 편집 → 저장**은 미저장 배치도 함께 공개한다. 학원 안내 본문은 따로 저장하므로 배치를 먼저 저장하거나 취소한다.
- **객체 편집**을 열면 해당 영역의 도구가 나온다. 배너와 자유 배치에는 **프레임**을 펼쳐 글·사진 묶음을 추가할 수 있다. 묶음 전체를 옮기거나 개별 상자를 수정한다. 한 영역 안에는 최대 16개 상자를 쓰며 회전·정렬·겹침 순서·링크도 설정할 수 있다. **영역 프레임**은 영역 바깥의 선·배경을 바꾼다.
- **안내 본문**에서는 Gutenberg로 글·사진을 편집한다. 기본 틀을 고르거나 **자유 배치 추가**로 선택한 블록 뒤에 새 작업 영역을 만든다. **배치 적용 → 미리보기 → 저장**으로 공개한다. 로그인 폼, 질문, 강좌 및 공지 데이터는 이 도구에서 변경되지 않는다.

[공통 캔버스](client/src/shared/canvas-editor/CanvasStudio.jsx)를 배너, 메인 자유 영역, [본문 자유 배치 블록](client/src/shared/page-editor/CanvasBlock.jsx)이 함께 쓴다. 메인 순서와 크기는 [메인 영역 설정](shared/home-sections.mjs)의 선택 항목 `layout`에 저장한다. 자유 배치에서는 각 항목의 `position`에 왼쪽 위치와 폭(10000이 본문 전체 폭), 위쪽 위치(px)를 저장한다. 겹침 순서는 배열 순서로 정한다. 별도 라우터나 테이블은 필요 없다. 기존 설정에 배치가 없으면 기본 순서를 사용한다.

## 실행

> **NAS(운영 서버)에서 작업한다면** [NAS 작업 안내](docs/NAS.md)를 먼저 본다. 실제 포트, 빌드·재시작, 테스트, 커밋 방법이 정리되어 있다. 아래 명령은 Windows PC 기준이다.

Windows에서는 설치·빌드를 확인한 **Node.js 26.13.0**을 사용한다. `node -v`로 현재 버전을 확인한다. MySQL 데이터베이스와 접속 계정을 먼저 만들고, `.env.example`을 `.env`로 복사한 뒤 DB 접속 정보와 고유한 `SESSION_SECRET`을 입력한다.

예시 파일에는 NAS 주소가 들어 있다. Windows에서 실행할 때 `PORT=3000`, `APP_URL=http://127.0.0.1:3000`으로 바꾼다. 로컬 소셜 로그인을 사용하면 외부 개발자 콘솔과 `.env`에 `http://127.0.0.1:3000/auth/kakao/callback` 또는 `http://127.0.0.1:3000/auth/google/callback`을 동일하게 등록한다.

빈 DB에서 최초 관리자를 만들려면 `npm.cmd run db:init` 전에 `ADMIN_EMAIL`과 `ADMIN_PASSWORD`를 입력한다. `ADMIN_NICKNAME`과 `ADMIN_USERNAME`은 선택이다. 설정 순서는 [새 PC 설정](docs/HANDOFF.md#4-실행과-새-pc-설정)을 참고한다.

```powershell
npm.cmd ci
npm.cmd run db:init
npm.cmd run dev
```

`LOGIN_ATTEMPT_LIMIT`과 `LOGIN_ATTEMPT_WINDOW_SECONDS`의 기본값은 계정당 60초에 8회다. 로그인 시도는 MySQL에서 관리한다. `PASSWORD_PBKDF2_ITERATIONS`는 600,000~2,000,000 사이에서 지정할 수 있다. 값을 높이면 다음 로그인에서 기존 해시를 검증한 뒤 갱신한다.

기본 주소는 `http://127.0.0.1:3000/`. `npm.cmd start`는 React를 빌드한 뒤 실행한다. 서버 시작 때 필요한 테이블을 확인·준비한다. 중복 회원을 삭제하거나 자동으로 이름을 바꾸는 초기화 코드는 없다.

### sample DB로 바로 실행하기 (제출 확인용)

MySQL(3306)에 DB `sample`과 계정 `sample`(비밀번호 `1234`)이 있으면 `.env`를 만들지 않고 실행할 수 있다. 두 명령은 [.env.sample](.env.sample)의 값을 읽는다. FFmpeg는 `npm ci` 때 함께 설치된다.

```powershell
npm.cmd ci
npm.cmd run db:init:sample
npm.cmd run start:sample
```

`http://127.0.0.1:3000/login`에서 아이디 `admin`(또는 `admin@example.com`), 비밀번호 `admin1234!`로 관리자 로그인한다. 관리자 계정은 회원이 한 명도 없을 때만 만들어진다. 이 설정은 로컬 시험 전용이며 소셜 로그인은 동작하지 않는다.

## 검사

테스트는 로컬 MySQL의 전용 스키마 `mathsite_test`에서만 실행한다. 운영 서버와 분리된 환경에서 `.env.local`에 테스트 계정과 테스트 파일 폴더를 지정한다. 테스트 데이터를 초기화하므로 동시에 두 시험을 실행하지 않는다.

- `npm run test-api`로 라우터별 API 테스트를 실행한다. DB가 없으면 생성 권한이 필요하다. 이미 있으면 그대로 사용한다.
- `npm run test-api:boards`처럼 [package.json](package.json)의 라우터 이름을 붙이면 해당 파일만 실행한다. `-- --grep "검색어"`로 사례를 고를 수 있다.
- `npm run test:core`로 그룹 쪽지, 강좌 조회, 강의 재생 권한 3건을 시연한다.
- `npm test --ignore-scripts`로 기존 통합·회귀 테스트도 별도로 실행한다. 이 옵션은 공유 작업 폴더에서 운영 화면을 다시 빌드하지 않게 한다.

소셜 인증은 공급자 모의 응답으로 확인한다. 소셜 키 설정 저장은 [별도 테스트](tests/social-keys.test.js)에서 임시 설정 파일로 검증한다.

## 공유

공백 4칸, `npm run format` 사용. `.env`, `.env.local`, `.local`, 영상·백업, `node_modules`, `dist`는 Git·공유 ZIP에서 제외한다. 새 PC의 연결 설정과 도구 준비는 [인수인계서](docs/HANDOFF.md)에 있다. 커밋은 NAS에서 각자 자기 계정으로 하고, PC로 옮겨야 하면 폴더 복사 대신 패치 파일을 쓴다. ([NAS 작업 안내 4절](docs/NAS.md#4-커밋하는-방법))
