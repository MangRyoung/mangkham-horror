# 망캄호러 제작기 — 고치기 전에 읽기

아컴호러 카드게임 팀 제작기. GitHub Pages 정적 사이트(빌드 없음), 전역 `MKH` 아래 모듈 하나 = 파일 하나.
망켓몬 도구들의 `알짜/코드_지침.md` 를 그대로 따른다. 아래는 이 저장소만의 약속.

## 쓰는 모양

- 들여쓰기 2칸 · 작은따옴표 · 줄 너비 150 (`.prettierrc.json`). 한 줄에 한 문장, 함수는 한 가지 일만.
- 같은 일을 하는 코드는 한 벌만: 카드 그리기는 `cardview`, 커스텀 카드 편집은 `cardedit`, 그림 칸은 `ui.imageSlotsHtml`, 덱 규칙은 `deckrules`.
- 글을 읽어 정하는 것은 표 하나로: 기호 `text.ICONS`, 카드 수치 `cardview.STATS` · `ROW_META`, 편집 칸 `cardedit.FIELDS`, 덱 주소 `deckimport.SOURCES`, 받는 범위 `sync.SCOPE`.
- 결정 주석은 함수(표) 위에 `/* 12-09 망령 「…」: 무엇을 왜 */`. 지우지 않는다.
- `data/` 는 `tools/build_data.py` 가 만든다. 손으로 고치지 않는다.

## 저장과 공유

- 이 브라우저 보관: `store`(열쇠 `mkh.docs.v1`), 묶음 = investigators · cards · sheets · scenarios · campaigns · translations.
- 팀 DB: 망켓몬 도구와 같은 Supabase 의 `docs` 표, kind 는 `mkh_*`. **실시간 구독 · 주기 폴링을 넣지 않는다**(요금). 열 때 한 번 받고 고칠 때만 올린다.
- 시나리오 문서와 그 카드는 `gmOnly: true` — GM 이 아니면 받지 않는다. 비밀 설정을 PL 에게 보이는 자리에 두지 않는다.

## push 전 점검

1. 바뀐 js 마다 `node --check`
2. `npx prettier@3 --check .`
3. `sh tools/bump.sh` (판 번호: index.html 의 `?v=` · `mkh-version` 과 `version.json`)
4. push → 라이브(https://mangryoung.github.io/mangkham-horror/)에서 데스크톱 · 모바일 둘 다 확인, 콘솔 오류 없음.
