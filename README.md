# skills

> **이 저장소는 보관됐다.** 스킬, 규칙, pi 확장은 [dong-park/dotagents](https://github.com/dong-park/dotagents)로 옮겼다.
> 스킬만 받으려면 `npx skills add dong-park/dotagents -g`를 쓴다.

내가 쓰는 에이전트 스킬 모음이다.

## 설치

```sh
npx skills add dong-park/skills -g
```

전부 받으려면 위 명령을, 하나만 받으려면 `--skill <이름>`을 붙인다.

## 스킬

| 이름 | 하는 일 |
|---|---|
| `android-login` | Android 에뮬레이터에 1Password 항목으로 로그인한다 |
| `asis-tobe` | 바뀐 화면을 전후 그림으로 비교해 보여준다 |
| `ios-sim` | iOS 시뮬레이터를 AXe로 조작하고 화면을 찍는다 |
| `chief` | 큐와 관제판을 모아 지금 볼 것을 골라 준다 |
| `delegate` | 터미널 블록에 하위 에이전트를 띄워 일을 맡긴다 |
| `queue` | 리포마다 스펙 큐에 일을 넣고 결과를 확인한다 |
| `remote-view` | 로컬 결과 파일을 Tailscale 기기에서 열 주소로 내준다 |
| `slack-post` | 이슈 폴더마다 글과 이미지를 슬랙 채널에 올린다 |
| `shorts` | 내용을 1~2분 세로 영상으로 만든다 |
| `skill-authoring` | 스킬을 만들고 고치는 기준이다 |
| `ticktick` | 틱틱 할 일을 브라우저로 읽고 고친다 |
| `voice` | 정해진 인격과 문장 규칙으로 글을 쓴다 |
| `work-board` | GitHub 보드에 주간 계획과 문서 항목을 쓴다 |
| `worktree` | `~/worktrees/` 아래에 git 워크트리를 만든다 |

## pi 확장

`pi/extensions/`에는 pi용 확장이 있다. `~/.pi/agent/extensions/`에 링크하거나 복사한다. 일부는 `@earendil-works/pi-coding-agent` 패키지가 필요하다.

| 확장 | 하는 일 |
|---|---|
| `auto-compact` | 컨텍스트가 기준을 넘으면 턴 끝에 압축한다 |
| `compact-paste` | 붙인 이미지 경로와 긴 글을 짧게 보여 준다 |
| `linked-images` | 답에 링크로 적은 로컬 이미지를 답 아래에 띄운다 |
| `mermaid-view` | mermaid 블록을 그림으로 보여 준다 |
| `model-fallback` | 모델 한도에 걸리면 역할의 다음 모델로 잇는다 |
| `plan-graph` | 의존성 그래프 계획을 체크리스트로 그린다 |
| `provider-limits` | provider 사용 한도를 아래 줄에 띄운다 |
| `rich-answer` | 제목과 비교 카드를 그려 답을 읽기 좋게 보여 준다 |
| `task-title` | 터미널 탭 제목에 요청을 띄운다 |
| `taxi-horse` | 일하는 동안 입력창 위에 택시 미터기 말이 달린다 |
| `work-hint` | 일하는 동안 입력창 테두리에 띠가 돈다 |

시험은 `node --test pi/test_<이름>.mjs`로 돌린다. `mermaid-view`는 먼저 `npm ci --prefix pi/extensions/mermaid-view`가 필요하다.

## 규칙

`rules/`에는 에이전트 공통 지침이 있다. 스킬이 아니라 시스템 지침으로 붙인다.

| 파일 | 내용 |
|---|---|
| `rules/AGENTS.md` | 전역 작업 원칙 |
| `rules/planning.md` | 계획 규칙 |
| `rules/verification.md` | 구현·검증 규칙 |
| `rules/easy.md` | 문장 규칙 |

붙이는 법은 에이전트마다 다르다. 예를 들어 Claude Code는 `~/.claude/rules/`에 링크하고 `~/.claude/CLAUDE.md`에서 부른다. pi는 `~/.pi/agent/APPEND_SYSTEM.md`에 합쳐 넣는다.

## 요구 사항

- Node.js 22.20 이상 (`npx skills`용)
- 스킬마다 필요한 도구는 각 `SKILL.md`에 적혀 있다

### queue

`queue` 스킬에는 `q/` 도구가 함께 들어 있다. 기기마다 한 번 `sh ~/.agents/skills/queue/q/install.sh`로 깐다.
일꾼을 띄우려면 `pi` CLI, `gh` CLI, `tmux`가 있어야 한다. 터미널 백엔드는 `term/term.mjs`를 쓴다.
`~/.pi/agent/model-roles.json`과 `~/context`는 있으면 쓰고 없으면 건너뛴다.

### delegate

`delegate`는 Rex 앱(`rex`)과 `term` 명령, pi 확장 `agent-status`·`model-fallback`, `pi-role`이 있어야 돈다.
이 도구들은 이 저장소에 들어 있지 않다. `term`이나 스크립트가 없으면 그대로 동작하지 않는다.
