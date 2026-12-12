# NAS 작업 안내

운영 사이트가 돌아가는 NAS(Linux)에서 코드를 고치고, 테스트하고, 반영하고, 커밋하는 방법을 정리한다. Windows PC용 명령은 [README](../README.md)와 [인수인계서](HANDOFF.md)에 있다.

NAS의 `app/` 폴더는 **운영 사이트가 직접 읽는 폴더**다. 여기서 빌드하면 화면이 바로 바뀌고, 서버를 재시작하면 서버 코드가 바로 바뀐다. 그래서 아래 순서를 지킨다.

1. RelayList의 **작업 현황**에 먼저 등록한다. ([AGENTS.md](../AGENTS.md))
2. 코드를 고치고 테스트한다. (이 문서 5절)
3. 필요하면 빌드·재시작으로 반영한다. (2절)
4. 내 계정으로 커밋·push한다. (4절)
5. RelayList에 결과와 커밋 번호를 적는다.

## 1. 구성과 포트

```text
브라우저 → Cloudflare → Caddy(4000) ─┬→ Express 앱(4010)  : React 화면, /api, /auth
                                     └→ WordPress(4001)   : 페이지 편집기, 공개 페이지 본문
                     Express·WordPress → MySQL(3307)
```

| 프로그램          | 포트 | systemd 서비스 (`systemctl --user`) | 설정                     |
| ----------------- | ---- | ----------------------------------- | ------------------------ |
| Caddy (공개 입구) | 4000 | `mathsite-headless-gateway`         | `../deploy/Caddyfile`    |
| Express 앱        | 4010 | `mathsite-app`                      | `app/.env`               |
| WordPress         | 4001 | `mathsite-wordpress`                | `../wordpress/Caddyfile` |
| MySQL             | 3307 | `mathsite-mysql`                    | `../mysql-dev/my.cnf`    |

세 포트(4010·4001·3307)는 모두 `127.0.0.1`에서만 열려 있어 NAS 밖에서 직접 접속할 수 없다. 밖에서 DB를 보려면 SSH 터널을 쓴다. (6절)

`../deploy/Caddyfile`에는 `{$MATHSITE_EDGE_PORT:4100}`, `{$MATHSITE_APP_PORT:4000}`처럼 다른 숫자가 보인다. 이것은 환경변수가 없을 때 쓰는 **기본값**이다. 운영에서는 systemd가 `MATHSITE_EDGE_PORT=4000`, `MATHSITE_APP_PORT=4010`을 넣어 주므로 실제 값은 위 표와 같다. 지금 값은 아래처럼 확인한다.

```bash
systemctl --user show mathsite-headless-gateway -p Environment
systemctl --user show mathsite-app -p Environment
```

`3000`번은 이 프로젝트가 아닌 다른 프로그램이 쓰고 있다. NAS에서 `npm run dev`(기본 3000번)를 실행하지 않는다.

## 2. 실행 명령

NAS에는 프로젝트 전용 Node.js가 `../runtime/bin`에 있다. 운영에서 확인한 버전은 **24.22.3**이다. 터미널을 열 때마다 먼저 경로를 잡는다.

```bash
cd /home/hayeon/MathSite/app
export PATH=/home/hayeon/MathSite/runtime/bin:$PATH
node -v        # 운영에서 확인한 버전은 v24.22.3
```

| 하고 싶은 일              | 명령                                      | 언제 반영되나                                                  |
| ------------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| 화면(`client/`) 수정 반영 | `npm run build`                           | **빌드가 끝나는 즉시** 운영 화면이 바뀐다                      |
| 서버(`src/`) 수정 반영    | `systemctl --user restart mathsite-app`   | 재시작 후. 같은 DB와 세션 비밀값을 유지하면 유효한 로그인 유지 |
| 서버 상태 확인            | `curl -s http://127.0.0.1:4010/health`    | —                                                              |
| 서버 로그 보기            | `journalctl --user -u mathsite-app -n 50` | —                                                              |
| 형식 검사                 | `npm run format:check`                    | —                                                              |

운영 Caddy는 공개 HTTPS 요청의 프로토콜을 Express에 전달한다. Express는 루프백 프록시를 신뢰하고 HTTPS 세션에 `Secure`를 적용한다. 로컬 HTTP 개발 환경에서도 로그인이 가능하다.

WordPress와 Express를 다른 포트로 연결할 때는 WordPress 서비스에도 `MATHSITE_APP_PORT`를 설정한다. WordPress 편집기의 로그인 복귀 주소는 WordPress 홈 주소 설정을 사용한다.

MySQL 세션으로 처음 전환할 때 서버가 `web_sessions`를 준비한다. 이전 메모리 세션으로 접속한 회원은 한 번 다시 로그인한다.

빌드는 운영 화면을 바로 덮어쓴다. 작업 중인 화면 코드가 있으면 다른 사람의 미완성 화면까지 함께 반영될 수 있으니 `git status`로 먼저 확인한다.

## 3. 패키지를 바꾼 뒤에는 `npm ci`

`package.json`이나 `package-lock.json`이 바뀐 커밋을 받았다면(`git pull`) NAS에서도 패키지를 다시 설치한다.

```bash
npm ci
npm run build
systemctl --user restart mathsite-app
```

**왜 필요한가:** `git pull`은 코드만 받아 오고 `node_modules`는 바꾸지 않는다. 2026-12-10에 `package-lock.json`에는 `@wordpress/block-library` 등 3개 패키지가 있었지만 NAS의 `node_modules`에는 없어서 빌드와 페이지 편집기 테스트가 실패했다.

`npm install`이 아니라 `npm ci`를 쓰는 이유: `npm ci`는 `package-lock.json`에 적힌 버전 그대로 설치하고 lock 파일을 바꾸지 않는다. 그래서 모두의 환경이 같아진다.

## 4. 커밋하는 방법

NAS의 리눅스 계정 하나(`hayeon`)를 두 사람이 같이 쓰고, GitHub 계정은 사람마다 다르다. 그래서 **NAS 전체의 git 설정은 비워 두고**, 각자 자기 터미널에서만 자기 이름을 쓴다.

### 4-1. NAS에서 바로 커밋 (기본 방법)

처음 한 번, 자기 이름으로 설정 파일을 만든다. `.local/`은 Git에 올라가지 않는다.

```bash
# app/.local/git-이름.sh  (예: .local/git-hayeon.sh)
export GIT_AUTHOR_NAME="본인 이름"
export GIT_AUTHOR_EMAIL="GitHub에 등록한 이메일"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME"
export GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
```

커밋할 때마다 **VS Code 원격 접속 창의 터미널**에서 실행한다.

```bash
cd /home/hayeon/MathSite/app
source .local/git-이름.sh      # 이 터미널 창에만 내 이름이 적용된다
git status                     # 바뀐 파일 확인
git add 내가-고친-파일1 내가-고친-파일2
git diff --staged              # 올라갈 내용 확인
git commit -m "무엇을 왜 바꿨는지"
git push                       # 내 PC VS Code의 GitHub 로그인으로 처리된다
```

- `source`는 그 터미널 창에만 적용된다. 창을 새로 열면 다시 실행한다.
- push 로그인은 VS Code가 내 PC의 GitHub 계정으로 처리하므로 NAS에 비밀번호·토큰이 저장되지 않는다.
- 파일을 지운 경우에도 지운 파일 경로를 `git add`에 적으면 "삭제"가 커밋에 들어간다.

**하지 말 것**

| 하지 말 것                             | 이유                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| `git add .` / `git add -A`             | 같은 폴더에서 다른 사람이 작업 중인 파일까지 내 커밋에 들어간다                       |
| `git config --global user.name ...`    | NAS 계정 전체에 적용되어 다른 사람의 커밋도 내 이름으로 올라간다                      |
| `git config credential.helper store`   | 내 GitHub 토큰이 NAS에 저장되어 다른 사람이 내 계정으로 push할 수 있다                |
| `git stash`                            | 같은 폴더를 쓰는 다른 사람의 작업 중인 변경까지 함께 치워진다                         |
| VS Code 왼쪽 "소스 제어" 버튼으로 커밋 | 위의 `source` 설정을 읽지 못해 "작성자를 알 수 없음" 오류가 난다. 터미널에서 커밋한다 |

한 단계의 작업은 커밋 하나로 만든다. 문제가 생기면 그 커밋만 되돌릴 수 있다(`git revert 커밋번호`).

### 4-2. PC로 옮겨서 커밋해야 할 때: 패치 파일

NAS에서 push할 수 없는 상황이면 **폴더를 복사하지 말고 패치 파일**을 옮긴다.

**왜 폴더 복사가 위험한가:** 2026-12-10에 NAS의 `app` 폴더를 PC로 복사해 커밋했는데, 복사가 일부 실패해 파일 24개가 **0바이트**로 커밋·push되었다(`9e73a70`). 화면에서는 오류가 바로 보이지 않았다. 패치 파일은 바뀐 줄만 담고, 적용할 때 내용이 맞지 않으면 git이 거절하므로 이런 사고가 나지 않는다.

```bash
# ① NAS: 바뀐 파일을 올리고 패치로 만든다
git add 내가-고친-파일들
git diff --cached --binary > ../my-change.patch
```

`--cached`는 `git add`로 올린 변경을, `--binary`는 이미지 같은 파일까지 담는다. `git add`를 했는데 `--cached` 없이 `git diff`만 쓰면 빈 패치가 나온다.

```powershell
# ② PC: 최신 저장소에 패치를 적용한다 (my-change.patch는 저장소 폴더 밖에 둔다)
git clone https://github.com/bhy0426/math.git app
cd app
git apply --check ..\my-change.patch    # 오류가 없어야 한다
git apply ..\my-change.patch
git status                              # 바뀐 파일 목록이 NAS와 같은지 확인
git add 바뀐-파일들
git commit -m "무엇을 왜 바꿨는지"
git push
```

```bash
# ③ NAS: push한 내용을 받아 NAS와 GitHub를 맞춘다
git restore --staged 내가-고친-파일들   # git add 취소
git restore 내가-고친-파일들            # 패치로 옮긴 변경만 되돌린다 (push한 내용은 pull로 다시 받는다)
git pull
```

12-10 사고는 이 방법으로 복구했다(`3759e4a`). NAS에 남아 있던 원본으로 패치를 만들어 PC의 새 clone에 적용하고 push했다.

## 5. 테스트

### 준비된 것

| 항목        | 내용                                                                                |
| ----------- | ----------------------------------------------------------------------------------- |
| 테스트 DB   | NAS MySQL(3307)의 `mathsite_test`. 운영 DB `mathsite`와 분리되어 있다               |
| 테스트 계정 | `mathsite_test@127.0.0.1`. `mathsite_test` DB에만 권한이 있어 운영 DB를 볼 수 없다  |
| 설정 파일   | `app/.env.local` (Git 제외). DB 접속 정보와 `UPLOAD_DIR=.local/test-uploads-shared` |
| FFmpeg      | 설치되어 있다 (`/usr/bin/ffmpeg`)                                                   |
| Nginx       | 설치되어 있지 않다. Nginx 통합 시험 1개는 자동으로 건너뛴다(pending)                |

테스트는 실행할 때마다 `mathsite_test`의 자료를 지우고 새로 만든다. 운영 DB는 건드리지 않는다.

### 실행

```bash
cd /home/hayeon/MathSite/app
export PATH=/home/hayeon/MathSite/runtime/bin:$PATH
export TMPDIR=$PWD/.local/tmp && mkdir -p $TMPDIR
npm test --ignore-scripts
```

**기준 결과: 133 passing, 1 pending, 0 failing** (2026-12-11). 리팩토링 전과 후의 결과가 같으면 기존 동작이 유지된 것이다.

| 옵션                        | 이유                                                                                                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--ignore-scripts`          | `npm test`는 시작 전에 `pretest`로 화면을 빌드한다. NAS에서는 빌드가 곧 운영 반영이라, 테스트만 해도 작업 중인 화면이 사이트에 나가 버린다. 이 옵션은 `pretest`만 건너뛰고 테스트는 그대로 실행한다 |
| `TMPDIR`                    | 구형 소셜 데이터 이관 테스트의 임시 폴더를 시스템 `/tmp` 대신 `app/.local/tmp` 아래에 만든다                                                                                                        |
| `.env.local`의 `UPLOAD_DIR` | 테스트 업로드 기본값을 운영 업로드 폴더와 분리한다. 테스트 파일에서 전용 경로를 지정한 경우에는 그 경로를 사용한다                                                                                  |

한 묶음만 돌릴 때는 `npm run test:api --ignore-scripts`처럼 실행한다. 묶음 이름은 `package.json`의 `test:*`에 있다.

### Nginx 시험이 pending인 이유

강의 영상 조각(HLS)을 보내는 방법은 두 가지다. Nginx를 거쳐 들어온 요청은 Express가 권한만 검사하고 `X-Accel-Redirect`로 Nginx에 전송을 맡긴다. 그 밖의 요청은 Express가 `sendFile`로 직접 보낸다. 운영 NAS는 Nginx가 아니라 Caddy를 쓰므로 항상 Express가 직접 보낸다. 실제 Nginx를 띄우는 시험은 Nginx가 설치된 PC에서만 실행되고, NAS에서는 "이 환경에서 확인할 수 없음"(pending)으로 표시된다. 실행 파일이 없을 때(ENOENT)만 건너뛰고, 다른 오류는 그대로 실패로 나온다.

## 6. MySQL Workbench로 테스트 DB 보기

MySQL은 NAS 안(`127.0.0.1:3307`)에서만 접속을 받으므로, **SSH로 NAS에 접속한 다음 그 연결을 통해** MySQL에 들어간다. VS Code 원격 접속과 같은 SSH를 쓴다.

| 항목                        | 값                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------- |
| Connection Method           | **Standard TCP/IP over SSH**                                                          |
| SSH Hostname                | VS Code 원격 접속에 쓰는 NAS 주소 `:22`                                               |
| SSH Username / Password·Key | VS Code 원격 접속과 같게                                                              |
| MySQL Hostname              | `127.0.0.1` (NAS 입장에서 본 주소)                                                    |
| MySQL Server Port           | `3307`                                                                                |
| Username                    | `mathsite_test`                                                                       |
| Password                    | NAS 터미널에서 `grep DB_PASSWORD app/.env.local`로 확인. 문서·채팅에 붙여 넣지 않는다 |
| Default Schema              | `mathsite_test`                                                                       |

- 이 계정으로는 `mathsite_test`만 보인다.
- 보이는 회원·강좌는 테스트가 넣은 샘플이다. 직접 넣은 자료는 다음 테스트 때 지워진다.
- **테스트를 돌리는 동안에는 Workbench 연결을 끊는다.** 테스트가 테이블을 지우고 다시 만들 때 Workbench가 그 테이블을 잡고 있으면 테스트가 기다리다 시간 초과로 실패할 수 있다.
- SSH 키가 거절되면 Workbench 버전이 그 키 형식을 지원하지 않는 경우가 있다. SSH Password 방식으로 바꿔 본다.
