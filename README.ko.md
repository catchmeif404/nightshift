<div align="center">

<img src="docs/images/wordmark.svg" alt="nightshift" width="420">

<br>

**티켓을 올려 두면 한 모델이 만들고, 다른 모델이 검토하고, 사람이 정할 일만 남겨 둡니다.**

[![npm](https://img.shields.io/npm/v/@catchmeif404/nightshift?color=2f6beb&labelColor=black&logo=npm&style=flat-square)](https://www.npmjs.com/package/@catchmeif404/nightshift)
[![GitHub Stars](https://img.shields.io/github/stars/catchmeif404/nightshift?color=e3b341&labelColor=black&style=flat-square)](https://github.com/catchmeif404/nightshift/stargazers)
[![Node](https://img.shields.io/node/v/@catchmeif404/nightshift?color=white&labelColor=black&logo=nodedotjs&style=flat-square)](docs/INSTALL.md)
[![License](https://img.shields.io/github/license/catchmeif404/nightshift?color=white&labelColor=black&style=flat-square)](LICENSE)

[English](README.md) | [한국어](README.ko.md)

<br>

<img src="docs/images/demo.ko.gif" alt="실제 실행을 다시 재생한 화면: 티켓을 넣으면 Claude Code sonnet이 자기 브랜치에서 만들고, opus가 검토하다가 새 slugify가 한글과 악센트를 망가뜨리는 버그를 찾아 고치고, 머지는 사람에게 남깁니다." width="900">

<sub>실제 실행을 기다리는 시간만 잘라 재생했습니다. sonnet이 24초 만에 만들었고, opus가 33초 동안 검토하면서 개발 모델이 놓친 버그를 잡았습니다.</sub>

</div>

<br>

## 설치

```sh
npm install -g @catchmeif404/nightshift
nightshift init --repo-path ~/code/my-app
nightshift add "slugify 함수 추가" --project my-app
nightshift run
```

[10분 안에 처음 시작하기 →](docs/ko/GETTING-STARTED.md)

<br>

## 무엇인가

nightshift는 내 컴퓨터에서 도는 무인 개발 큐입니다. 보드(마크다운 파일 폴더, GitHub Issues, Notion)에 티켓을 올려
두면, nightshift가 티켓마다 코딩 에이전트의 개발 실행(기본 Claude Code `sonnet`, 또는 Codex)을 띄워 자기 브랜치에서
만들게 하고, 따로 검토 실행(기본 `opus`, Codex로도 가능)을 띄워 CTO처럼 확인하게 합니다. 작은 문제는 검토자가 직접
고치고, 큰 문제는 한 번 더 고치라고 돌려보내고, 사람이 정해야 하는 일(돈, 법률 문구, 데이터 삭제, 외부 공개)은
머지하지 않고 멈춥니다.

**nightshift는 코드를 직접 짜지 않습니다.** 만들고 검토하는 건 코딩 에이전트이고, nightshift는 아무도 안 볼 때 틀어지기
쉬운 그 주변을 맡습니다. 다음 티켓 고르기, 티켓마다 worktree 만들기, 에이전트 실행을 띄우고 끊기면 이어 가기, 실행이
남긴 결과 파일로만 끝을 인정하기, 재작업 돌려보내기, (허용하면) 통과한 것 머지하기, 티켓 상태와 메모 쓰기.

우리 제품을 만드는 러너에서 나왔고, 지금은 그 러너 자리를 대신해 우리 제품을 만들고 있습니다. 이전 bash 러너는 처음
12일 동안 **티켓 225개**를 만들고 검토했고, **84%**가 1회차 검토를 통과했습니다(통과는 AI 검토자의 판정입니다).

> 상태: 초기(0.3). 에이전트: **Claude Code**(기본)와 **Codex**, 두 역할 어디에나, 섞어서도.
> 보드: **로컬 마크다운**(기본), **GitHub Issues**, **Notion**, 그 밖의 트래커는 작은 스크립트로.

**문서:** [설치](docs/ko/INSTALL.md) · [처음 시작하기 (10분)](docs/ko/GETTING-STARTED.md) · [사용법·문제 해결](docs/ko/USAGE.md)

## 동작 방식

![nightshift 내부 구조: 보드가 배차에 티켓을 주고, 배차는 프로젝트마다 슬롯 하나에 작업자를 띄우고, 작업자는 티켓마다 worktree를 만들고, 개발·검토 단계가 코딩 에이전트(Claude Code, Codex, 아무 CLI)를 실행하고, 검토는 재작업으로 돌려보낼 수 있고, 마지막 단계가 보드의 티켓을 옮기고 통과한 것을 머지합니다.](docs/images/internals.ko.svg)

```
할 일 티켓 ──► 그 프로젝트의 작업자 (프로젝트당 1명, 여러 프로젝트 동시)
               │
               ├─ 빌드  (개발 모델) 전용 git worktree 에서 ─► PR <url> | BRANCH <이름> | BLOCKED <사유>
               ├─ 검토  (검토 모델) 테스트 직접 실행, 작은 건 고침 ─► PASS | REWORK | NEEDS_HUMAN | BLOCKED
               │     REWORK ─► 검토 의견을 들고 다시 빌드, 한 번 더 검토
               └─ 티켓에 반영
                        PASS ─► 사람이 머지하도록 "review" (autoMerge 면 머지)
                        NEEDS_HUMAN / BLOCKED ─► "blocked", 사유를 티켓에 남김
```

아무도 안 볼 때도 버티는 이유:

- **테스트는 말이 아니라 러너가 직접 돌립니다.** `testCommand`를 넣으면 검토가 통과한 뒤 그 티켓의 worktree에서 러너가
  실행하고, 실패나 시간 초과면 머지하지 않고 재작업으로 돌려보내거나 막습니다. 검토자가 직접 고친 코드는 보고에
  "검토자 수정 +12/-3"으로 보입니다.
- **실행의 말이 아니라 파일을 믿습니다.** 단계는 정해진 형식의 결과 파일 한 줄을 써야 끝난 것으로 칩니다.
  못 읽는 결과는 따로 치워 두고 그 단계를 다시 돌립니다.
- **끊겨도 이어서 합니다.** 단계마다 세션 ID를 정해 두고, 재부팅·강제 종료 뒤 다음 배차가 그 세션을 이어 갑니다.
  3번 끊기면 마지막 로그 한 줄을 사유로 남기고 막힘으로 둡니다.
- **사용량 한도는 실패가 아니라 기다림입니다.** 에이전트가 "You've hit your limit · resets 3:30pm"이라고 하면 시도 횟수로
  세지 않고, 적힌 시각까지 아무것도 띄우지 않았다가 같은 세션으로 이어 갑니다.
- **서브에이전트를 쓰지 않습니다.** 단계마다 따로 실행하므로 자식을 기다리다 잘리는 일이 없습니다.
- **내 작업 폴더는 건드리지 않습니다.** 티켓마다 자기 worktree와 브랜치에서 일합니다.
- **두 모델, 두 역할.** 코드를 쓴 모델이 그 코드를 승인하지 않습니다.
- **사람이 정할 일은 사람이.** 머지는 설정한 게이트에서 멈추고, `autoMerge`는 기본으로 꺼져 있습니다.
- **믿을 수 없는 이슈는 돌리지 않습니다.** GitHub에서는 `trustedAuthors`가 연 이슈만 집습니다. 이슈는 곧 프롬프트이니까요.

## 우리가 쓰는 방식: 맥 한 대 위의 제품 팀

> 실제 사례로 보여 드리는 우리 회사 설정입니다. **여러분은 이 중 아무것도 필요 없습니다.** Hermes도, Notion도, 연결
> 스크립트도요. 마크다운 티켓 폴더나 GitHub Issues와 nightshift만 있으면 됩니다. [빠른 시작](#빠른-시작)부터 보세요.

catchmeif404는 사람 한 명과 AI 팀원들로 일합니다. 팀 보드는 Notion이고, 기획과 운영은
[Hermes Agent](https://github.com/NousResearch/hermes-agent) 위의 봇들이 cron 일정에 맞춰 하고, 개발팀이 nightshift입니다.

| 누가 | 하는 일 | 어디서 |
|---|---|---|
| 대표 | 텔레그램으로 요청하고, Notion 결정 요청 페이지에 답합니다 | 휴대폰 |
| PM 봇(한결) | 30분마다(cron) 보드·로드맵·에러 리포트를 읽고, 요청을 티켓으로 만들고, 팀원에게 나눠 주고, 후속을 챙깁니다. 텔레그램으로 보고하고, 대표가 확인할 건 Notion 링크로 알려 줍니다 | Hermes Agent |
| 마케팅·리서치·운영·출시와 정책·CS·디자인 봇 | PM이 넘긴 카드를 처리합니다: 초안, 조사, 5분 간격 에러 감시, 출시 점검, 고객 답장, 시안 | Hermes Agent |
| 개발자와 CTO | 모든 코드 티켓: `sonnet`이 자기 브랜치에서 만들고 `opus`가 검토·머지합니다. 머지 뒤 QA 스모크 테스트, 우리 앱이면 출시 판단까지 | nightshift + Claude Code |
| 보드 | 티켓, 결정 요청, 회의록, 릴리스, 지표 | Notion |

요청은 이렇게 흘러갑니다. 대표가 텔레그램에 "진열장에 정렬 버튼 추가해 줘"라고 쓰면, PM 봇이 개발 티켓으로 Notion에
올립니다. Notion 훅이 nightshift 서비스를 바로 깨우고(서비스도 2분마다 스스로 확인합니다), nightshift는 작은 연결
스크립트(`notion_bridge.py`)로 티켓을 읽어 개발·검토 실행을 돌리고, PR을 머지한 뒤 PM 봇의 cron을 깨웁니다. PM 봇은
티켓에 남은 결과를 읽고 텔레그램으로 대표에게 알립니다(Notion 링크와 함께). 대표만 정할 수 있는 일(돈, 법률 문구, 외부 공개)은 결정 요청 페이지가 되고,
대표가 댓글로 답하면 PM 봇이 티켓을 다시 큐에 넣습니다. nightshift는 예전에 쓰던 bash 러너를 대신하고 있고,
`nightshift service uninstall` 하나로 코드 작업 전체를 멈춥니다.

![우리 제품 팀: 대표, 30분마다 도는 Hermes 위의 PM 봇, Notion 티켓 DB, Notion 연결 스크립트, nightshift 서비스, nightshift, 개발하는 Claude Code sonnet과 검토하는 opus, 머지된 PR, 머지 뒤 훅.](docs/images/usage.ko.svg)

## 리뷰 프롬프트 실험

Claude Opus 5.5로 같은 코드 네 쌍을 총 8회 검토했습니다. 두 방식 모두 심어 둔 결함 2건을 고쳤고, 검증 절차를 추가한 방식은 전체 가중 토큰을 12.8% 더 사용했습니다. [조건별 결과와 프롬프트, 재현 방법](https://github.com/catchmeif404/nightshift/tree/main/bench/pilot)을 공개합니다.

## 빠른 시작

Node 20 이상, git, 로그인된 [Claude Code](https://docs.anthropic.com/en/docs/claude-code) CLI가 필요합니다.

전체 따라 하기는 [처음 시작하기](docs/ko/GETTING-STARTED.md)에 있습니다.

```sh
npm install -g @catchmeif404/nightshift
mkdir ~/nightshift-queue && cd ~/nightshift-queue
nightshift init --repo-path ~/code/my-app
nightshift doctor
nightshift add "slugify 함수 추가" --project my-app --body "소문자, 대시, 기존 테스트 옆에 테스트"
nightshift run                     # 작업자를 백그라운드로 띄우고 바로 끝남
nightshift logs -f                 # 지켜보기
nightshift status                  # 상태별 티켓
nightshift service install         # 이제부터 새 티켓을 알아서 가져감 (2분마다)
nightshift ui                      # 로컬 웹 콘솔: 현황, 설정, doctor
```

티켓은 다른 티켓을 기다릴 수 있습니다: `nightshift add "..." --depends T-1,T-2` 는 T-1, T-2 가 끝난 뒤에만 시작합니다.

로컬 보드에서는 티켓이 `.tickets/` 안의 파일이고, 러너가 `ready → working → review | blocked → done` 으로 옮기며
각 파일에 메모를 덧붙입니다.

### 콘솔 (`nightshift ui`)

설정은 대시보드에서도 할 수 있습니다. `nightshift ui`는 이 컴퓨터(127.0.0.1)에서만 열리는 웹 콘솔입니다. 돌고 있는
작업자와 상태별 티켓(대기 중인 티켓은 왜 기다리는지까지)을 보여 주고, 저장소 경로, 보드, 작업자·검토자, 동시 작업 수,
티켓 양식, 경로 승인, 채팅 알림을 고칠 수 있습니다. 저장 전에 값을 검사하고, 저장하면 `nightshift.json`만 씁니다.
작업을 시작하지는 않습니다. doctor 버튼은 `nightshift doctor`와 같은 검사를 돌립니다. 자세한 건 [로컬 콘솔](docs/ko/USAGE.md#로컬-콘솔-nightshift-ui).

<p align="center">
<img src="docs/images/console.ko.png" alt="nightshift 콘솔: 실행 중인 워커 없음과 ready·review·blocked로 나뉜 티켓이 보이는 현황 카드, 그 아래 저장소 경로·보드·작업자와 검토자 모델·동시 작업 수·티켓 양식·경로 승인·채팅 알림과 저장 전 검사·저장·다시 불러오기 버튼이 있는 설정 카드" width="720">
</p>

### 아침 보고 (`nightshift report`)

`nightshift report`는 밤새 무엇이 끝났고 무엇이 나를 기다리는지 보여 줍니다. 보드를 새로 긁지 않고 러너가 남긴 기록만
읽습니다. 통과, 재작업 후 통과, 막힘, 사람 판단 필요로 묶고 줄마다 프로젝트·티켓·제목·PR·토큰·소요 시간을 보여 준 뒤
합계와 지금 할 일 목록을 붙입니다. `--since 24h|3d|YYYY-MM-DD`로 기간을 고르고, `--json`은 스크립트용 출력, `--send`는
`notify` 채팅과 `notifyCommand`로 보냅니다. `"dailyReportAt": "08:00"`을 넣으면 서비스가 하루 한 번 알아서 보내고,
콘솔에도 같은 요약 카드가 뜹니다. 자세한 건 [아침 보고](docs/ko/USAGE.md#아침-보고-nightshift-report).

### 정리 (`nightshift clean`)

`nightshift clean`은 남은 것을 나열합니다. `done` 티켓의 worktree(커밋 안 된 변경이 없을 때만), git이 모르는
`worktrees` 하위 폴더, `keepDays`가 지난 `done` 티켓의 results·work 파일입니다. `--apply`를 붙이기 전에는 아무것도
지우지 않고, `blocked`·`review` 티켓의 파일은 절대 건드리지 않습니다. `nightshift doctor`가 비울 수 있는 용량을
보여 줍니다. 자세한 건 [정리](docs/ko/USAGE.md#정리-nightshift-clean).

### GitHub Issues

```sh
nightshift init --board github --repo you/my-app --repo-path ./my-app
```

설정 파일을 쓰고, `nightshift:*` 라벨을 만들고, 로그인한 `gh` 사용자를 믿을 수 있는 작성자로 넣습니다(더하려면
`--trusted a,b`). 그다음 이슈에 `nightshift:ready` 라벨을 달면 됩니다. 작업자가 PR을 열고, 검토자가 검토하고, 이슈가 `nightshift:review`로 갑니다
(`autoMerge`면 머지되고 닫힙니다). 혼자 돌아야 하는 티켓에는 `nightshift:release`를 답니다.

### 다른 트래커 (command 보드)

Notion은 내장 보드가 있습니다([설정](docs/ko/USAGE.md#notion을-보드로)). Linear, Jira, 스프레드시트 등은
`board.command`에 작은 스크립트를 지정하면 보드로 씁니다. 스크립트는
`list <상태>`(티켓 JSON 배열 출력), `set-status <id> <상태> <사유>`, `note <id>`(메모는 stdin) 세 명령만 알면 됩니다.
사유(`needs-human`, `merged`, `cut-off` 등)를 보고 결정 요청 페이지를 여는 식으로 트래커 쪽 동작을 붙일 수 있습니다.
`language: "ko"`로 두면 러너가 티켓에 남기는 메모가 한국어가 됩니다.

설정 키 전체는 [영어 README](README.md#config-nightshiftjson)에 있습니다. 티켓 본문에 `결과물:`, `확인 방법:` 같은 항목을 꼭 넣게 하려면 `ticketSections`를 쓰세요(기본 꺼짐, [설명](docs/ko/USAGE.md)). 정해진 경로(예: `db/migration/**`)가 바뀌면 검토 결과와 상관없이 사람에게 넘기려면 `gatePaths`를 쓰세요(기본 꺼짐, 같은 문서). 실험 옵션 `reviewHandoff`(기본 꺼짐)를 켜면 개발자가 변경 요약·바뀐 파일·테스트 결과를 인계 파일로 남기고 검토자가 이를 받아 처음부터 다시 둘러보지 않습니다. 머지 충돌로 실패하면 개발자를 같은 worktree 에서 다시 돌려 충돌을 풀고 머지를 재시도하는 횟수 `maxConflictRetries`(기본 1, 0 = 바로 review, [사용법](docs/ko/USAGE.md)), 프로젝트별 `testCommand`·`testTimeoutMinutes`, 멈춘 티켓을 알리는 `staleHours`, 한 번의 에이전트 실행 시간을 제한하는 `stageTimeoutMinutes`, `nightshift clean`이 쓰는 `keepDays`(기본 14일), 서비스와 작업자에 넘기는 `env`도 같은 표와 [사용법](docs/ko/USAGE.md)에 있습니다. 설정만으로 Telegram·Slack·Discord 알림을 켜려면 `notify`를 쓰세요(기본 꺼짐, 비밀값은 환경변수 이름만, 같은 문서).

## 안전

nightshift는 worktree 안에서 파일을 고치고 명령을 실행할 권한으로 코딩 에이전트를 무인 실행합니다. 그래도 괜찮은
컴퓨터와 저장소에서 돌리고, 믿을 수 있을 때까지 `autoMerge`는 끄고, `trustedAuthors`는 짧게 두세요. 쓰는 에이전트
서비스의 약관이 무인 실행을 허용하는지도 확인하세요.

## 함께 쓰는 것

<table>
<tr><td width="200"><b><a href="https://docs.anthropic.com/en/docs/claude-code">Claude Code</a></b><br>Anthropic</td><td>기본 개발자(<code>sonnet</code>)와 검토자(<code>opus</code>).</td></tr>
<tr><td width="200"><b><a href="https://github.com/openai/codex">Codex CLI</a></b><br>OpenAI</td><td>어느 역할이든, Claude Code와 섞어서도.</td></tr>
<tr><td width="200"><b><a href="https://github.com/NousResearch/hermes-agent">Hermes Agent</a></b><br>Nous Research</td><td><a href="#우리가-쓰는-방식-맥-한-대-위의-제품-팀">우리가 쓰는 방식</a>의 PM 봇과 다른 팀원들을 돌립니다. nightshift를 쓰는 데는 필요 없습니다.</td></tr>
</table>

nightshift는 독립 프로젝트이며 Anthropic, OpenAI, Nous Research와 관계가 없습니다.

## 함께해요

> [!TIP]
> 아직 0.3입니다. 써 보시고 어디서 막히는지 알려 주시는 게 지금 가장 큰 도움이 됩니다.
>
> <table>
> <tr><td width="140"><a href="https://github.com/catchmeif404/nightshift/issues"><img alt="Open an issue" src="https://img.shields.io/github/issues/catchmeif404/nightshift?label=Issues&logo=github&style=flat-square&labelColor=black&color=2f6beb"></a></td><td>어디서 막혔는지, 뭐가 필요한지, 어떻게 쓰고 계신지. 이슈는 전부 읽습니다.</td></tr>
> <tr><td width="140"><a href="https://github.com/catchmeif404/nightshift"><img alt="Star" src="https://img.shields.io/github/stars/catchmeif404/nightshift?label=Star&logo=github&style=flat-square&labelColor=black&color=e3b341"></a></td><td>쓸 만하다면 스타 하나가 다른 사람이 찾는 데 도움이 됩니다.</td></tr>
> <tr><td width="140"><a href="https://github.com/catchmeif404"><img alt="Follow on GitHub" src="https://img.shields.io/github/followers/catchmeif404?label=Follow&logo=github&style=flat-square&labelColor=black&color=24292f"></a></td><td><a href="https://github.com/catchmeif404">catchmeif404</a>의 릴리스와 다른 프로젝트.</td></tr>
> </table>

## 라이선스

MIT
