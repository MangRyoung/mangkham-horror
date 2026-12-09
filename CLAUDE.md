# 망캄호러 제작기 — 고치기 전에 읽기

아컴호러 카드게임 팀 제작기. GitHub Pages 정적 사이트(빌드 없음), 전역 `MKH` 아래 모듈 하나 = 파일 하나.
망켓몬 도구들의 `알짜/코드_지침.md` 를 그대로 따른다. 아래는 이 저장소만의 약속.

## 쓰는 모양

- 들여쓰기 2칸 · 작은따옴표 · 줄 너비 150 (`.prettierrc.json`). 한 줄에 한 문장, 함수는 한 가지 일만.
- 카드 그림 칸은 `locmap.sprite` 하나로 그린다. TTS 묶음 시트(7500px)를 통째로 배경에 깔지 않는다 — `js/cardimg.js` 가 시트를 한 번 받아 카드 칸을 잘라 IndexedDB(`mkh-cardimg`)에 넣어 두고 쓴다(판 위는 폭 300 작은 그림, 크게 보기는 `big: true` 원본 크기. 12-09 렉).
- 같은 일을 하는 코드는 한 벌만: 카드 그리기는 `cardview`, 커스텀 카드 편집은 `cardedit`, 카드 글 칸(기호 딱지 · 굵게 · 특성 단추 — 저장은 전과 같은 표기)은 `richtext`, 그림 칸은 `ui.imageSlotsHtml`, 덱 규칙은 `deckrules`, 조사자 한 장 보기(조사자 카드 앞뒤 · 덱 분석 · 덱 카드 그림 — 12-09 21:54 망령)는 `sheetview`(시트 탭 · 팀 시트 탭 · 웹툴 탁자 창 `onepage` 가 같이 씀).
- **커스텀 카드 제작기**(12-09 14:22 망령 「커스텀 카드 제작기 기능도 추가해둬. 스크립트도 구문으로」): 커스텀 탭의 「카드」 갈래(`js/custom.js`)에서 덱에 넣는 카드(`player: true`)를 만든다. 고치는 칸은 `js/cardedit.js`(전용 카드 · 시나리오 카드와 한 벌), 틀 그림 위에 그리는 것은 `js/cardart.js`(그리는 차례 표 `LAYERS` · 틀 표 `TEMPLATES` · 일러스트 자리 `ART_BOX`). 틀 자료 `data/cardart.json` · `img/cardart/` 는 `python -I tools/build_cardart.py <ArkhamCardEditor templates 폴더> <PSD 폴더들의 부모>` 가 만든다(손으로 고치지 않는다 — 새 틀은 그 도구의 `TYPES`(편집기 틀) · `PSD_TYPES`(시나리오 카드 PSD — 적 · 음모 · 장소 · 주요사건 · 주요목적, 12-09 15:53 망령 「자」)에 줄을 더한다. 두 폴더가 다 있어야 한다 · `psd-tools` 필요). 시나리오 카드 틀은 직업 색이 없고 수치를 글자로 그리며, 주요사건 · 주요목적은 가로 틀이라 목록 · 탁자용 그림은 눕혀서 만든다(`cardart.face` — 공식 그림 시트와 같은 모양). 12-09 16:05 망령 「전부다」: 약점 적 · 시나리오 자산 · 이야기 · 참조 · 열쇠 · 조사자 앞뒤 · 뒷면(장소 공개 전 · 주요사건/목적 뒷면 · 참조 어려움 — 표 `cardart.BACKS`, 글은 `back_text`) · 장소 연결 기호(`card.icon` · `card.connections` — 표 `cardart.SYMBOLS`, 탁자의 길은 `data.locationLinks` 가 같은 칸을 읽는다) · 조사자당 표시(`health_per_investigator` · `clues_fixed`)도 그린다. 틀마다 다른 그리기는 표 `cardart.STYLE`. 다른 면의 그림이 있는지는 `locmap.hasBack` 으로 묻는다(공식 · 커스텀 한 벌). PSD 폴더 인자는 「캠페인 제작 관련」 · 「조사자 제작 관련」 · 「뒷면 이미지」의 부모 폴더. 평행 조사자 틀은 조사자 문서의 `parallel`, 뒷면의 배경 이야기는 `flavor`. 탁자의 덱 더미 뒷면 그림은 `img/cardart/back_encounter.webp` · `back_player.webp`(같은 도구가 만든다 — `css/room.css`). 원본 편집기의 글꼴(한양 · 산돌 · 아캄_AC)은 싣지 않는다 — 공개 글꼴(`cardart.FONTS`)과 `fonts/arkham-icons.woff`(기호 글자 표 `text.GLYPHS`)로 그린다. 덱 목록 · 탁자에 보이는 카드 그림은 **저장하지 않는다** — `cardart.face` 가 보는 자리에서 그려 그 화면의 기억에만 두고 `locmap.sprite` 가 쓴다(12-09 15:10 망령 「용량 문제가 있지 않나」 — Supabase 에는 일러스트만, 그것도 그림 주소를 붙여 넣으면 안 올라간다), 자동화 구문은 문서의 `auto`(본보기 · 확인은 `auto.cardGuide` · `auto.check` — 본보기는 구문 표 줄의 넷째 칸).
- **오리지널 시나리오 제작**(12-09 15:37 망령 「자작 시나리오 제작도 저거랑 연동해서, 또 ui를 참고해서 개선해둬」): `js/scenario.js` — 갈래 표 `CUSTOM_PANES`(① 구성 카드 ② 조우 세트 · 준비 ③ 탁자 자동화 ④ 진행 기록), 빈 묶음 풀이 `TYPE_HINTS`, 펴기 전에 볼 것 `CHECKS`, 새 카드 기본값 `NEW_CARD`. 카드는 커스텀 카드와 같은 편집 칸(`cardedit` · `richtext`)이고 「이야기 자산」은 자산 틀로, 적 · 음모 · 장소 · 주요사건 · 주요목적 · 이야기 · 열쇠 · 참조 카드는 시나리오 카드 틀로 그려진다. 시나리오 구문은 참조 카드의 `auto` 에 — 본보기는 구문 표 줄의 넷째 칸(`auto.sceneGuide`), 본보기의 `<카드>` 자리는 카드 딱지(`data-cautocode`)를 눌러 번호로 채운다.
- 글을 읽어 정하는 것은 표 하나로: 기호 `text.ICONS`, 카드 수치 `cardview.STATS` · `ROW_META`, 편집 칸 `cardedit.FIELDS`, 덱 주소 `deckimport.SOURCES`, 받는 범위 `sync.SCOPE`.
- 결정 주석은 함수(표) 위에 `/* 12-09 망령 「…」: 무엇을 왜 */`. 지우지 않는다.
- `data/` 는 `tools/build_data.py` 가 만든다. 손으로 고치지 않는다.
- **한국어 본문 덧붙임**(12-09 망령 「이미 한글 번역 되있는 이미지들 … 그거 효과에 넣어둬」): 공식 자료에 한국어 본문이 없는 조우 카드는 한국어판 카드 그림의 본문을 `tools/text_manual.json`(카드 번호 → `text` · `back_text`, 기호는 `[willpower]` · `<b>폭로</b>` 꼴)에 옮겨 적고 `python -I tools/build_text.py` 로 `data/kotext.json` 을 만든다(같은 카드의 다른 판에도 저절로). `js/data.js` 가 본문이 영어인 카드에만 덮는다. 그림에 적힌 글 그대로 옮긴다. 그림이 영어인 카드만 영어 본문에서 옮기고 그 줄에 `"by": "감우"` 를 적어 둔다(12-09 11:16 망령 「한국어로 옮겨」 — 용어는 공식 번역 꼴: 급증 · 위험 · 먹잇감 · 주요사건). 장소 · 주요 사건 · 목적 · 이야기 카드도 같은 길로 하되 **효과 글만** 옮긴다 — 이야기 글(분위기 글)은 옮기지 않는다(12-09 11:58 망령 「효과 글만. 이야기 글은 뭐 확대해서 읽을 수 있으면 되지」 — 카드 크게 보기로 그림에서 읽는다). 12 · 13 처럼 그림이 팬 번역인 묶음도 그림대로 둔다(12-09 11:45 「일단은 그림대로 두고」). 카드 이름 · 부제 · 뒷면 이름 · 특성이 영어뿐인 카드(13 · 71 ~ 73 · 81 · 82 · 85 ~ 87 · 89 등)는 `tools/name_manual.json` 에 적는다 — 같은 `build_text.py` 가 kotext.json 에 넣고 `data.js` `applyKoreanNames` 가 영어인 칸에만 덮는다(12-09 21:12 망령 「이름도 옮겨두면 되는게?」). 그림이 한국어인 묶음(81 · 82)은 그림의 이름, 영어 그림 묶음은 본문에 쓴 이름과 같게.
- **시나리오 끝 정산**(12-09 23:00 망령 「끝나면 경험치 정산하고 다음 시나리오 매끄럽게」): 탁자의 「시나리오 끝내기」가 자리마다 경험치 · 외상을 진행 기록 `log[시나리오].settle[시트 id]` 에 남기고, 세션 노트 조사자 시트가 「정산 넣기」로 받는다(넣은 것은 시트의 `settled` 에 `진행:시나리오`). 탁자는 시트를 고치지 않는다. 끝낸 뒤 「다음 시나리오 펴기」는 시트를 다시 받아 같은 진행 · 난이도 · 조사자로 펴기 창을 연다(다음 = `roomscene.nextOf` — 목록에서 같은 묶음의 다음).
- **캠페인 기록지**: `data/logs.json` 은 `python -I tools/build_logs.py <SCED-downloads>` 가 만든다(기록지 그림 주소 + 체크 · 수치 · 글 칸의 자리와 이름). 화면은 `js/logsheet.js`, 적은 값은 캠페인 진행 문서의 `sheet`(고른 기록지) · `sheets[기록지 id]`.
- **자동화 구문 DB**(12-09 망령 「카드 자동화 · 시나리오 자동화는 구문 DB · 기본 DB 에서」): `data/auto.json` 은 `python -I tools/build_auto.py <SCED> <SCED-downloads>` 가 TTS 모드 자료에서 만든다(그림 주소 `assets` · 카드 구문 `cards` · 시나리오 구문 `scen`). 손으로 보태는 줄은 `tools/auto_manual.json` 에 적고 다시 만든다(SCED 폴더가 없으면 `python -I tools/build_auto.py --manual` — 지금 자료 위에 새로 적은 줄만 얹는다). 구문의 꼴은 `js/auto.js` 의 표 `SYNTAX` 하나 — 탁자(room/)는 카드 · 시나리오별 동작을 코드에 박지 않고 이 줄을 읽는다. 커스텀 카드 · 오리지널 시나리오는 문서의 `auto` 칸에 같은 꼴로. 시나리오 준비는 「세팅: …」 · 「시작 적: …」 · 「알림: …」 줄을 적힌 차례대로 실행한다(`room/state.js` 의 표 `SETUP_STEPS`) — TTS 도우미 스크립트를 옮길 때 시나리오 이름으로 갈리는 코드를 쓰지 않고, 동작이 모자라면 구문과 표에 한 줄씩 더한다. 펴기 전에 물을 것은 `질문 <키>: <글> = <답>|<답>`, 답에 따라 갈리는 줄은 앞에 `[<키>=<답>] `. 진행 중에 누르는 시나리오의 단추는 `진행 단추 <이름>: <일>; <일>`(이름 뒤 ` (한 번)`이면 한 번만 — <일>은 세팅 줄에서 `세팅: `을 뗀 것이고 같은 표 `SETUP_STEPS` 로 실행한다. 탁자에는 `helpers` 로 적혀 「시나리오 단추」 칸에 뜬다. 칸 번호는 준비 때의 칸 기준이고 음수도 된다 — 판이 밀리면 `shift` 가 따라간다). 조건의 답은 `[<키>=<답>|<답>] ` 처럼 `|` 로 여럿 적을 수 있다. 참조 카드가 둘인 상자는 두 번호 모두에 같은 줄 · 같은 구성이 들어간다. 카드에 달린 단추는 `단추 <이름>: <일>; <일>`(일의 꼴은 `js/auto.js` 의 표 `EFFECTS`, 실행은 `room/state.js` 의 표 `CARD_EFFECTS`), 장소에 들어온 조사자에게 거는 강제 효과는 `들어오면: <일>`(같은 표 `EFFECTS` — 다락방 「공포 +1」 · 지하실 「피해 +1」, 실행은 `room/state.js` `enterEffects`), 재앙을 뽑자마자 하는 일은 `폭로: <일>; <일>`(판정 `판정 의지 3` · `실패하면 모자란 만큼 피해` · `실패하면 공포 +1` · `파멸 +1` · `위협 영역에` · `장소에 붙이기` — 실행은 `room/state.js` `revealShown`, 다른 판정이 열려 있으면 미뤄 두고 공개한 카드의 「폭로 처리」로), 카드의 조사 · 전투 · 회피 능력은 `행동 <이름>: <전투|조사|회피>; <비용 일>; 능력 의지; 보정 +1; 추가 피해 +1; 기호면 공포 +1`(꾸밈 표 `js/auto.js` `ACT_PARTS`, 실행 `room/state.js` `pressAct`), 늘 붙는 수치는 `능력치: 의지 +1`(뒤에 ` 조사 중` · ` 전투 중` · ` 회피 중`이면 그 판정에서만 — 플레이 · 위협 영역의 카드를 `seatStat` 이 센다), 차례마다 행동 더하기는 `행동: +1`(12-09 23:00 망령 「폭로 무기/주문 공격 · 능력치 상시 상승」). 이 넷은 꼴이 정해진 영어 원문(`text_en`, 없으면 영어 `text`)에서 `build_auto.py` 의 표(`ACT_SENTENCES` · `REVEAL_SENTENCES` · `STAT_LINE`)가 저절로 만든다 — 못 읽는 문장이 하나라도 있으면 만들지 않고, 같은 종류의 줄이 이미 있는 카드는 건드리지 않는다(손으로 고칠 때는 `auto_manual.json`). 12-09 23:45 망령 「더 공통 자동화 할만한 것들이 있는지 검토하고 넣어봐」로 같은 길에 넷 더: `키워드: 급증|냉담|사냥꾼`(급증 = 한 장 더 뽑기, 냉담 = 교전 없이 놓임, 사냥꾼 = 적 단계 「적의 공격」 앞에 가장 가까운 조사자 쪽으로 한 걸음 — `state.js` `huntersMove`, 길은 `data.locationLinks`), `출현: <장소 이름>`(판에 그 이름(한국어 · 영어)의 장소가 있으면 거기에), `올리면: 성공하면 카드 뽑기 1` · `올리면: 추가 피해 +1` · `올리면: 추가 단서 +1`(판정에 올린 기술 카드 — 성공 효과는 「판정 끝내기」 때), `내면: 자원 +3`(손에서 낸 사건 — 일 `단서 발견 1` 도). 덱에서 뽑은 약점 재앙은 `폭로:` 줄이 있으면 뽑자마자 한다(`revealWeakness`). 토큰 봉인은 `봉인: …` · `봉인 풀어 쓰기: …`, 뽑은 토큰 무르기는 `다시 뽑기: …`. `auto_manual.json` 의 `@스크립트 이름` 열쇠는 그 TTS 스크립트가 달린 카드 모두에 적는다. 따로 쌓아 두고 뽑는 덱은 「더미」(`세팅: 더미 <이름>: …` — TTS 의 이름 붙은 덱은 `build_auto.py` 가 저절로 적고, 손으로 더미를 적은 시나리오는 손으로 적은 것이 우선).

## 저장과 공유

- 이 브라우저 보관: `store`(열쇠 `mkh.docs.v1`), 묶음 = investigators · cards · sheets · scenarios · campaigns · translations.
- 팀 DB: 망켓몬 도구와 같은 Supabase 의 `docs` 표, kind 는 `mkh_*`. **실시간 구독 · 주기 폴링을 넣지 않는다**(요금). 열 때 한 번 받고 고칠 때만 올린다.
- 시나리오 문서와 그 카드는 `gmOnly: true` — GM 이 아니면 받지 않는다. 비밀 설정을 PL 에게 보이는 자리에 두지 않는다.

## 다른 도구에 붙는 조각 (12-09 망령 「DB 는 거기 두되, 세션 노트 가서 방별로 편하게 제작」 · 「저장소는 분리」 — 저장소는 이것 하나, 폴더로 나눈다)

- `notes/` = 세션 노트(mangketmon-notes)의 아컴호러 방에 붙는 화면. 세션 노트에는 연결 줄(`js/mkh_link.js`)만 있고 `notes/embed.js` 를 불러 간다. 판 번호는 `version.json` 을 읽어 따라온다.
  - `embed.js` 들머리(부르는 차례 `SCRIPTS` · 화면 표 `VIEWS`) · `store.js` 그 방의 세션 노트 문서에 저장(자리 문서 `pc.mkh` · `pc.mkhc`, GM 문서 `mkhi` · `mkhc` · `mkhs` · `mkhr`) · `host.js` 알림과 「나」.
  - 화면 조각은 `js/` 의 것을 그대로 쓴다(시트 · 팀 시트 · 커스텀 조사자 · 시나리오). **`js/` 조각을 고치면 세션 노트 안에서도 열어 본다.**
- `room/` = 웹툴(oremas)의 아컴호러 방(방 설정 `rp.sys = 'mkh'`)에 붙는 탁자. 웹툴에는 연결 줄(`js/mkh_link.js`)만 있고 `room/embed.js` 를 불러 간다(판 번호는 `version.json`).
  - `embed.js` 들머리(부르는 차례 `SCRIPTS`) · `host.js` 웹툴 방 상태 `battle.mkh` 읽고 쓰기 · 채팅 한 줄 · 화자 올리기 · `store.js` 이어 둔 세션 노트 캠페인의 시트 · 커스텀 · 진행을 읽기만 · `state.js` 규칙 동작(화면을 모른다) · `scene.js` 펼 시나리오 목록과 구성(공식 · 배치 자료 없는 공식 · 오리지널) · `says.js` 채팅에 남길 줄 만들기 · `log.js` 그 줄을 채팅 카드로 그리기(`css/roomlog.css` — 웹툴 문서에 걸린다) · `view.js` 그리기 · `dialogs.js` 창 · `table.js` 눌림(동작 표 `ACTIONS`).
  - 움직임 · 효과음(12-09 망령 「효과음이나 모션 작업도」): 화면 조각에 `data-fx="종류:무엇"` 만 달면 `fx.js` 가 앞 화면과 견줘 새로 생긴 것에 움직임 class 를 붙이고 소리 하나를 낸다(종류 표 `KINDS`, 소리 표 `sound.js` 의 `SOUNDS` — 웹툴 `sfx/` 의 효과음 파일, 한 번에 한 소리). 카드 조각의 `data-code` 는 마우스를 올리면 크게 보여 주는 데 쓴다(`peek.js`).
  - 끌어서 놓기(`drag.js`): 화면 조각에 `data-drag="종류"`(끄는 것) · `data-drop="자리"`(놓는 곳 — 장소 칸은 저절로)만 달고, 하는 일은 `table.js` 의 표 `DROPS`(`'종류>자리'`)에 줄을 더한다. 마우스일 때만.
  - 값을 적는 칸(`view.js` `numberInput`)은 적은 값과 전 값의 차이를 그 − + 동작에 넘긴다(`table.js` `onChange`) — 값 넣기 동작을 따로 만들지 않는다.
  - 자리의 일시 보정은 `seat.mods`(능력치 · 체력 · 정신력 최대치 — `state.js` `seatStat`), 슬롯 칸은 기본 + 구문 「칸: 조력자 +1」 + `seat.slots`(`slotBonus`).
  - 탁자를 바꾸는 동작은 `table.js` 의 `change()` 하나를 거친다(사본을 고쳐 바뀐 칸만 씀). 새 동작은 `ACTIONS` 에 줄을 더하고 화면에는 `data-do` 만 단다.
  - 동기화는 웹툴 방의 기존 쓰기 줄 · 방 신호뿐. 실시간 통로 · 폴링을 새로 만들지 않는다. GM 전용 동작을 두지 않는다(12-09 망령 「다 같이 하는 거라 GM 이란 개념이 잘 없지」).
  - 팀 번역은 `js/teamtr.js` 한 벌을 세션 노트 쪽 · 웹툴 쪽 보관소가 같이 쓴다.
- 붙는 자리는 shadow root 다. 그래서:
  - `document.getElementById` · `document.querySelector` 를 쓰지 않는다 → `MKH.dom.byId` 또는 그 탭의 `root()`.
  - 늦춰 부르는 처리(`debounce`)에 이벤트를 넘기지 않는다(끝난 이벤트의 `target` 이 빈다) → 글 칸을 넘긴다.
  - 색은 `:root, :host` 의 `light-dark()` 한 벌. `prefers-color-scheme` 을 따로 쓰지 않는다(붙은 쪽 테마를 `color-scheme` 으로 따른다).
  - 저장은 `MKH.store` 로만, 만들 수 있는지는 `MKH.store.canCreate`, 고칠 수 있는지는 `MKH.sign.canEdit` 로 묻는다(붙은 곳마다 답이 다르다).
  - 자료 주소는 `MKH.config.base` 를 앞에 붙인다.

## push 전 점검

1. 바뀐 js 마다 `node --check`
2. `npx prettier@3 --check .`
3. `sh tools/bump.sh` (판 번호: index.html 의 `?v=` · `mkh-version` 과 `version.json`)
4. push → 라이브(https://mangryoung.github.io/mangkham-horror/)에서 데스크톱 · 모바일 둘 다 확인, 콘솔 오류 없음.
