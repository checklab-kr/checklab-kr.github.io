# 체크랩 (CHECKLAB) — 머니체크랩·건강체크랩 무료 계산기·체크기

유튜브 채널 **머니체크랩**(@moneychecklab)과 **건강체크랩**(@healthchecklab_kr) 영상 설명란에 연결해 운영하는
무료 정적 웹사이트입니다. 서버·결제·DB가 없으며, 모든 계산은 이용자의 브라우저에서만 처리됩니다.

## 페이지 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 메인 허브 — 5개 도구 카드, 사용법, 채널 안내 |
| `savings.html` | 적금·파킹통장 세후 실수령 계산기 (머니체크랩 1편 `VWSyGxejrlQ`) |
| `yearend.html` | 2027 연말정산 공제·환급금 체크기 (머니체크랩 2편 `MkaGO71Gj_U`) |
| `stock.html` | 주식 재무지표(PER·PBR·ROE·부채비율) 자가진단기 (주식 기초 1/4편 `YhWInfg6xh0`) |
| `supplement.html` | 영양제 1일 상한선·궁합 체크기 (건강체크랩 1편 `zIOs19P70mA`, 3편 `IuDkJjJ7L5g`, 4편 마그네슘 `X9a_llyBId4`) |
| `omega3.html` | 오메가3 EPA+DHA 합산 체크기 — 표시 총 함량 대비 순도·식약처 기준 위치·TOTOX (건강체크랩 5편 `kA8J6QHKpZ4`) |
| `about.html` | 사이트 소개·편집 원칙·면책 |
| `privacy.html` | 개인정보처리방침 |
| `404.html` | GitHub Pages 404 페이지 |
| `assets/style.css` | 공통 스타일 (모바일 퍼스트, 라이트/다크) |
| `assets/js/common.js` | 테마 전환 (localStorage `checklab-theme`만 저장) |
| `assets/js/savings.js` | 적금·파킹통장 계산 로직 + 화면 |
| `assets/js/yearend.js` | 연말정산 계산 로직 (기존 검증 로직 이식) + 화면 |
| `assets/js/stock.js` | 주식 재무지표 계산·진단 로직 + 화면 |
| `assets/js/supplement.js` | 영양제 상한·궁합 판정 로직 + 화면 |
| `assets/js/omega3.js` | 오메가3 EPA+DHA 합산·순도·기준 위치 계산 로직 + 화면 |

## GitHub Pages 배포 방법 (외부 배포는 아직 하지 않음)

1. GitHub에 새 저장소를 만듭니다(예: `checklab`).
2. 이 폴더(`sites/checklab/`)의 내용 전체를 저장소 루트에 올립니다.
3. 저장소 **Settings → Pages → Build and deployment**에서 Source를 `Deploy from a branch`,
   Branch를 `main` / `/ (root)`로 선택합니다.
4. 잠시 후 `https://<계정>.github.io/<저장소>/` 에서 열립니다. 모든 링크가 상대 경로라 하위 경로 배포에서도 동작합니다.
5. 커스텀 도메인을 연결하면 `CNAME` 파일을 이 폴더에 추가하세요.

> `.nojekyll` 파일이 있어 Jekyll 처리를 건너뜁니다.

## AdSense 코드 삽입 자리

광고/제휴 배치를 고려해 계산기와 아티클 사이, 아티클 하단에 여백을 두었습니다.
AdSense 승인 후 각 HTML의 해당 위치에 `<ins class="adsbygoogle">` 코드를 넣으면 됩니다.
권장 위치:
- 각 도구 페이지: `.calc-card` 아래 `related-video` 앞뒤 또는 `.article` 마지막 `disclaimer-box` 아래
- `index.html`: 도구 카드 섹션 아래
- `privacy.html`의 광고·쿠키 안내를 실제 광고 게재 시작 시 업데이트하세요.
- `ads.txt`는 승인 후 게시자 ID로 추가하세요.

## 검증

`work/checklab_tests/`의 테스트 스크립트로 다음을 확인했습니다(검증 기록은 작업 보고 참고):
- HTML 태그 균형·중복 id·내부 링크·JSON-LD 없음 등 정적 검사
- `savings.js`·`yearend.js`·`stock.js`·`supplement.js`의 순수 계산 로직을 Python 독립 구현과 대조
- 영상 공개 수치(월 30만·12개월·6% → 세전 117,000 / 세후 98,982, 파킹 1,000만·30만@8%·2.6% → 276,200 등) 일치 확인

## 기준일

2026년 12월 20일. 세법·금리·공시·영양소 섭취기준이 바뀌면 각 페이지의 계산 로직과 설명, 기준일을 함께 갱신합니다.
