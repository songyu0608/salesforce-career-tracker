# Salesforce Career Tracker

기업과 채용공고, 지원 단계, 면접 준비, 알림을 한곳에서 관리하는 Salesforce 애플리케이션입니다. 무료 Developer Edition에서 동작하도록 만들었습니다.

이 저장소에는 소스 코드와 가상 데이터만 있습니다. 화면과 데모에 나오는 기업, 공고, 지원 기록은 모두 지어낸 것입니다.

![지원 현황 화면. 전형 노선도, 확인할 일, 다가오는 면접과 마감이 보인다](docs/images/dashboard-desktop.png)

## 기능

| 기능               | 내용                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| 기업·채용공고 관리 | 관심도, 마감일, 근무 형태, 연봉 범위, 유입 경로를 기록합니다.                                               |
| 전형 상태 추적     | 보드에서 카드를 끌거나 메뉴로 단계를 옮깁니다. 허용되지 않는 이동은 막고, 모든 변경은 이력으로 남습니다.    |
| 면접 준비          | 면접을 등록하면 준비 체크리스트가 자동으로 생깁니다. 항목별 답변을 적고 준비율을 확인합니다.                |
| 자동 알림          | 면접 임박, 공고 마감, 할 일 기한, 응답 지연을 매일 8시에 점검해 대시보드와 Salesforce 알림으로 알려 줍니다. |
| 지원 현황          | 단계별 현재 건수, 통과율, 평균 체류일을 노선도로 보여 줍니다.                                               |

![전형 보드](docs/images/board-desktop.png)

## Salesforce 기술을 쓴 곳

| 기술                   | 쓴 곳                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------ |
| 데이터 모델            | 사용자 지정 개체 7개, 주종·조회 관계, 롤업 요약(준비율), 수식 필드, 유효성 검사 규칙 |
| Flow                   | 지원일 자동 입력(저장 전), 면접 등록 시 단계 이동(저장 후)                           |
| Apex                   | 전이 규칙과 이력(트리거), 알림 동기화(배치·예약), 화면용 컨트롤러                    |
| SOQL                   | 집계 쿼리, 하위 쿼리, `WITH USER_MODE` 권한 적용                                     |
| LWC                    | 대시보드, 드래그 앤 드롭 보드, 면접 준비(`@wire`, Lightning Data Service)            |
| 사용자 지정 메타데이터 | 면접 준비 템플릿과 알림 기준 일수. 코드를 고치지 않고 Setup에서 바꿉니다.            |

데이터 모델 그림, Flow와 Apex를 나눈 기준, 고려한 대안은 [설계 문서](docs/design.md)에 있습니다.

## 화면만 먼저 보기

Salesforce 계정이 없어도 실제 LWC를 가상 데이터로 띄울 수 있습니다. Node.js 22 이상이 필요합니다.

```bash
npm install
npm run preview   # http://localhost:3333
```

Apex 응답은 `preview/platform/server.js`가 흉내 냅니다. 저장한 내용은 새로 고치면 사라집니다.

## Developer Edition에 설치하기

준비물은 [무료 Developer Edition 조직](https://developer.salesforce.com/signup), [Salesforce CLI](https://developer.salesforce.com/tools/salesforcecli), Node.js 22 이상입니다.

**공개 데모용 조직과 개인용 조직은 따로 만드세요.** 이유는 [데이터 분리](#데이터-분리)에 있습니다.

### 데모 조직

```bash
sf org login web --alias career-demo
npm run deploy:demo
sf org assign permset --name Career_Tracker_User --target-org career-demo
sf apex run --file scripts/apex/load-demo-data.apex --target-org career-demo
sf org open --target-org career-demo
```

앱 실행기에서 **Career Tracker**를 엽니다. 데모 데이터는 실행한 날짜를 기준으로 만들어지므로, 시간이 지나 일정이 과거가 되면 `load-demo-data.apex`를 다시 실행하면 됩니다.

### 개인용 조직

```bash
sf org login web --alias career-personal
npm run deploy:personal
sf org assign permset --name Career_Tracker_User --target-org career-personal
sf apex run --file scripts/apex/schedule-reminders.apex --target-org career-personal
```

`schedule-reminders.apex`는 매일 8시(실행한 사용자의 시간대) 알림 점검을 예약합니다. 한 번만 실행하면 됩니다. 바로 점검하려면 `run-reminders-now.apex`를 실행합니다.

### 처음 설치한 뒤 확인할 것

- 기업, 채용공고, 지원 레코드 화면에 필드가 모두 보이는지 확인합니다. 빠져 있으면 Setup의 개체 관리자에서 페이지 레이아웃 할당을 확인합니다.
- Setup의 Flow 목록에서 `지원일 자동 입력`과 `면접 등록 시 전형 단계 이동`이 활성 상태인지 확인합니다.

## 데이터 분리

| 구분          | 데모 조직                 | 개인용 조직 |
| ------------- | ------------------------- | ----------- |
| 배포하는 폴더 | `force-app`, `demo-app`   | `force-app` |
| 데이터        | `DemoDataService`가 생성  | 직접 입력   |
| 공개 여부     | 화면을 공유해도 되는 조직 | 본인만 사용 |

실수로 섞이는 경우를 막는 장치는 다음과 같습니다.

- 데모 데이터 생성 코드는 별도 폴더에 있어 개인용 조직에는 배포되지 않습니다.
- 데모가 아닌 기업이 하나라도 있으면 `DemoDataService`가 실행을 거부합니다. 삭제할 때도 데모 표시가 있는 레코드만 지웁니다.
- 데모 조직에 데모 데이터가 있으면 일반 기업을 새로 등록하거나 복원할 수 없습니다. 이 제한은 `demo-app`에 있어 개인용 조직에는 적용되지 않습니다.
- 두 데이터가 섞인 조직에서는 대시보드와 보드가 내용을 숨기고 공유하지 말라는 경고를 표시합니다. 데모 데이터만 있을 때만 가상 데이터라고 안내합니다.
- `data/`, `private/`, CSV·Excel 파일, CLI 인증 정보는 `.gitignore`에 있습니다. 개인용 조직에서 내보낸 파일은 `private/`에 두세요.
- 커밋할 때와 CI에서 `scripts/check-private-data.mjs`가 이메일, 전화번호, 토큰·비밀번호 값, Salesforce 조직 주소, CLI 인증 파일, 비공개 폴더의 파일을 찾아 막습니다.

이 검사는 형식이 뚜렷한 값만 찾습니다. 실제 기업명이나 면접 메모를 소스에 직접 적는 것까지는 막지 못합니다. 데모 여부도 기업 단위로만 구분하므로, 데모 기업 아래에 실제 지원 기록을 적으면 가상 데이터로 취급됩니다.

## 테스트

```bash
npm test                 # LWC 단위 테스트, 검사 스크립트 테스트
npm run lint
npm run check:private-data
sf code-analyzer run --workspace force-app --workspace demo-app   # Apex 정적 분석
sf apex run test --test-level RunLocalTests --code-coverage --result-format human --wait 10 --target-org career-demo
```

### 검증 범위

| 대상                                                   | 확인 방법                               | 상태                                        |
| ------------------------------------------------------ | --------------------------------------- | ------------------------------------------- |
| LWC                                                    | Jest 39개, 접근성 규칙 포함             | 통과                                        |
| 화면 조작                                              | 미리보기를 Chromium에서 실행            | 끌기, 메뉴 이동, 알림 확인, 답변 저장 확인  |
| Apex 문법과 타입, 개체·필드 참조                       | apex-ls                                 | 오류 0건                                    |
| Apex 보안·품질                                         | Salesforce Code Analyzer(PMD 추천 규칙) | 심각도 1·2 위반 0건                         |
| 메타데이터 구조                                        | `sf project convert source`             | 변환 성공                                   |
| Apex 테스트 63개                                       | 로컬 Apex 실행 도구 aer 1.6.49          | 통과. 줄 커버리지 98.8%(테스트 클래스 제외) |
| Flow, 검증 규칙, 필드 권한                             | aer에서 각각 끄고 테스트 재실행         | 관련 테스트가 실패하는 것을 확인            |
| 실제 조직 배포, 조직에서의 테스트, 레이아웃, 알림 발송 | Developer Edition 조직 필요             | **확인하지 않음**                           |

aer는 Salesforce가 아닌 외부 업체가 만든 에뮬레이터라 실제 조직과 결과가 다를 수 있습니다. 배포한 뒤 `sf apex run test`로 다시 확인해야 합니다.

## AI 주도 개발 방식

사람이 목적과 제약을 정하고, AI(Claude Code)가 설계, 구현, 테스트를 맡았습니다. 품질은 다음 방법으로 관리합니다.

1. **규칙을 먼저 정합니다.** 단계 전이표와 데이터 분리 조건을 [설계 문서](docs/design.md)에 적고, 같은 내용을 테스트로 옮깁니다.
2. **LWC는 테스트부터 작성합니다.** 실패를 확인한 뒤 구현합니다.
3. **도구로 확인합니다.** 타입 검사, 정적 분석, 단위 테스트, 브라우저 조작 결과를 근거로 삼고, 확인하지 못한 것은 확인하지 못했다고 적습니다.
4. **사람이 최종 판단합니다.** 병합과 배포는 자동화하지 않습니다.

AI가 이 저장소에서 작업할 때 따르는 규칙은 [CLAUDE.md](CLAUDE.md)에 있습니다.

## 폴더 구조

```text
force-app/   애플리케이션 본체
demo-app/    데모 데이터 생성기. 데모 조직에만 배포
preview/     조직 없이 화면을 띄우는 미리보기
scripts/     데이터 생성·알림 예약용 Apex 스크립트, 개인정보 검사
test/        Jest용 Lightning 모듈 대역
docs/        설계 문서, 화면 이미지
```
