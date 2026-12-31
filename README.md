# Salesforce Career Tracker와 한국어 실습

서류 심사 중인 가상의 지원 한 건에 예정 면접을 두 번 순서대로 등록하면 전형 단계도 두 번 바뀔까요? **면접별 준비 목록은 두 개, 면접 단계로 이동한 이력은 한 건**이어야 합니다. 이 규칙을 화면과 코드에서 따라가 볼 수 있습니다.

| 시작점                                                       | 해 볼 일                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| [면접 대기표 실습](#면접-대기표-실습)                        | 종이와 표로 Flow·SOQL·Apex의 역할 구분하기                  |
| [지역별 승인 설계](docs/learning/README.md)                  | 같은 견적에 다른 승인 경로가 필요한 이유 설명하기           |
| [자전거 수리점 이관](docs/data-migration-learning/README.md) | 원본 6행과 대상 3건을 대조하고 실패한 행만 재처리하기       |
| [앱 미리보기](#앱-미리보기)                                  | 합성 지원과 면접 준비율을 화면에서 바꿔 보기                |
| [앱 면접 리허설](docs/tracker-walkthrough.md)                | 요구사항을 데이터 모델, 저장 순서, 쿼리와 테스트로 설명하기 |

세 실습은 각각 독립적이며 Python만으로 대조할 수 있습니다. 앱은 별도의 [Salesforce DX 소스](force-app/main/default)와 [합성 데모 코드](demo-app/main/default)로 구성됩니다. **실제 Salesforce Org 인증·배포·실행은 검증하지 않았습니다.** 실습과 미리보기에는 합성 값만 사용하세요.

## 앱 미리보기

저장소 루트에서 Node.js 22 이상과 npm을 사용합니다. 최초 설치에는 패키지 다운로드가 필요합니다. 설치 시 이 저장소에 커밋 전 검사 훅이 설정됩니다.

```sh
npm ci
npm run preview
```

빌드 후 [http://127.0.0.1:3333/](http://127.0.0.1:3333/)를 엽니다. Ctrl+C로 종료합니다. 실제 LWC가 [메모리 안의 예제](preview/platform/server.js)를 읽습니다. 새로고침하면 초기 상태로 돌아갑니다.

1. **지원 현황**에서 진행 중인 지원 7건과 7일 안의 면접 2건을 확인합니다.
2. **데모테크 컨설팅 1차 면접**을 열고 ‘1분 자기소개’를 체크합니다. 지원 현황으로 돌아오면 이 면접만 2/7에서 3/7로 바뀝니다. 샘플클라우드는 5/7입니다.
3. **전형 보드**에서 ‘샘플클라우드 · Salesforce 개발자’ 카드 메뉴로 ‘지원 철회’를 선택합니다. 지원 현황에 진행 6건, 면접 1건이 남고 해당 면접 알림도 사라집니다.

![합성 대시보드의 단계별 건수, 확인할 일, 다가오는 면접과 마감](docs/images/dashboard-desktop.png)

[모바일 화면](docs/images/dashboard-mobile.png) · [전형 보드](docs/images/board-desktop.png) · [면접 준비](docs/images/prep-desktop.png) · [설계와 전이표](docs/design.md)

미리보기의 면접 준비와 보드 이동은 브라우저 안에서만 작동합니다. 일반 레코드 상세와 지원 추가는 안내만 표시합니다. 평균 체류일은 예시 고정값입니다. 알림 발송, Flow, SOQL, Apex와 사용자 권한 검사는 브라우저에서 실행되지 않습니다.

## 로컬 검증

```sh
npm run check:private-data
npm run format:check
npm run lint
npm test
npm run preview:build
python3 -B -m unittest discover -s lab -v
python3 -B -m unittest discover -s docs/learning -v
python3 -B -m unittest discover -s docs/data-migration-learning -v
```

- [브라우저 확인 스크립트](scripts/check-preview.py)는 선택 사항입니다. Python Playwright와 Chromium이 설치된 환경에서 미리보기를 실행해 둔 채 별도 터미널에서 `python3 -B scripts/check-preview.py`를 실행합니다.
- Node 테스트는 LWC Jest, 미리보기 모형, 검사기와 훅을 확인합니다. 세 Python 테스트는 업무 규칙을 계산합니다.
- 선택 사항으로 로컬 Apex 에뮬레이터 [aer](https://www.octoberswimmer.com/tools/aer/getting-started/) 1.6.49가 PATH에 있으면 `npm run test:apex:local`로 두 소스 폴더를 함께 검사합니다. 이 결과로 실제 Org의 컴파일, Flow 실행, 권한, 화면 배치와 알림 전달을 보증할 수 없습니다.
- [커밋 훅](.githooks/pre-commit)과 CI는 [검사기](scripts/check-private-data.mjs)로 Git 인덱스에 담긴 파일을 검사합니다. 로컬에서는 검토할 변경을 스테이징한 뒤 실행하세요. CSV는 원본 `lab/tickets.csv` 한 개만 허용합니다. 합성 화면 4장도 검토한 해시와 대조합니다. 실제 이름과 자유 메모, 알려지지 않은 인증 형식을 모두 걸러낼 수 없으므로 원본 데이터나 인증 파일을 넣지 마세요.

## 면접 대기표 실습

### 면접 취소석이 두 자리인데, 왜 두 표 모두 A일까?

가상의 채용팀에 면접 시간대 **A와 B에 한 자리씩** 빈자리가 생겼다. 대기표를 접수 순으로 정렬해 두 장을 꺼내면 B에도 한 장이 돌아갈까? 아래 여덟 장에서 직접 골라 보자.

Salesforce를 처음 배우는 사람을 위한 한국어 독학 자료다. 필요한 것은 표와 메모지뿐이다. 모든 대기표는 이 실습용으로 만든 합성 데이터다. 실제 지원자 정보, Salesforce 조직(Org), 계정, 인증 정보는 쓰지 않는다. 결과는 **시간대별 다음 대기표 미리보기**이며 예약 확정이나 연락은 일어나지 않는다.

### 먼저 두 장을 골라 보기

시간대는 희망하는 면접 구간이고, 접수 시각은 대기열에 들어온 시각이다. 모두 2032년 5월 10일 UTC 기준이다. `—`는 값이 비어 있다는 뜻이다. [원본 CSV](lab/tickets.csv)의 행 순서는 일부러 섞었다.

| 대기표 | 시간대 | 상태      | 접수 시각 |
| ------ | ------ | --------- | --------- |
| T03    | A      | Waiting   | 09:00     |
| T07    | C      | Waiting   | 08:30     |
| T01    | A      | Withdrawn | 08:15     |
| T06    | B      | Waiting   | —         |
| T04    | B      | Waiting   | 09:10     |
| T02    | A      | Waiting   | 09:00     |
| T05    | B      | Waiting   | 09:20     |
| T08    | —      | Waiting   | 08:00     |

1. 대기 중(`Waiting`)이고 시간대와 접수 시각이 모두 있는 표에 동그라미를 친다. `Withdrawn`은 철회다.
2. 동그라미 중 빈자리가 있는 시간대만 남긴다. 접수가 빠른 순으로, 같은 시각이면 표 번호가 작은 순으로 줄을 세운다.
3. 줄을 한 번 훑으면서 각 시간대에서 처음 본 표만 적는다. T02가 철회되면 어느 시간대의 결과가 달라질지도 적어 본다.

### Salesforce로 옮겨 읽기

Salesforce에서는 같은 종류의 데이터를 모은 단위를 **객체**, 한 건을 **레코드**, 항목을 **필드**라고 부른다. 가상 사용자 정의 객체 `InterviewTicket__c`에서 한 행이 대기표 한 장이다. 아래 이름은 코드와 설정에서 쓰는 API 이름이다. 이 실습의 사용자 정의 객체와 필드에는 `__c`가 붙는다.

| 필드          | 형식                   | 실습에서의 약속                                         |
| ------------- | ---------------------- | ------------------------------------------------------- |
| `Ticket__c`   | Text, 필수·고유        | T01 같은 고정 폭 번호. Salesforce 레코드 Id와 구별한다. |
| `Slot__c`     | Picklist, 선택         | A, B, C 중 한 값 또는 빈칸                              |
| `Status__c`   | Picklist, 필수         | Waiting 또는 Withdrawn                                  |
| `JoinedAt__c` | Date/Time, 선택        | CSV 끝의 `Z`는 UTC를 뜻한다.                            |
| `Ready__c`    | Checkbox, 기본값 false | 저장 전 판별 결과. 원본 CSV에서는 생략했다.             |

| 순서 | 연습                                                    | 끝나면 설명할 수 있는 것                      |
| ---- | ------------------------------------------------------- | --------------------------------------------- |
| 1    | [Flow로 대기표 한 장 판별하기](docs/01-flow.md)         | 철회 때도 자동화가 실행되어야 하는 이유       |
| 2    | [SOQL로 여러 장 읽고 정렬하기](docs/02-soql.md)         | `LIMIT 2`가 왜 시간대 하나를 놓치는지         |
| 3    | [Apex 반복문 손으로 실행하기](docs/03-apex.md)          | 표 번호와 시간대 중 어느 값을 기억해야 하는지 |
| 4    | [요구사항이 바뀌면 설계 다시 고르기](docs/04-design.md) | 조회, 저장, 권한, 동시 처리의 경계            |

### 내 답과 대조하기

저장소 최상위 폴더에서 Python 3.10 이상으로 실행한다. [오프라인 모형](lab/preview.py)은 표준 라이브러리만 사용하고 변경은 메모리에서만 적용한다. 첫 명령으로 원본을, 두 번째로 T02 철회를, 세 번째로 C에만 빈자리가 난 경우를 확인한다.

```sh
python3 lab/preview.py
python3 lab/preview.py --withdraw T02
python3 lab/preview.py --slots C
```

<details>
<summary>세 경우의 정답과 틀렸을 때 돌아갈 곳</summary>

| 조건              | 준비된 표 수 | 조회 순서       | 미리보기 순서 |
| ----------------- | ------------ | --------------- | ------------- |
| A, B              | 5            | T02 T03 T04 T05 | T02 T04       |
| A, B에서 T02 철회 | 4            | T03 T04 T05     | T03 T04       |
| C만 열림          | 5            | T07             | T07           |

준비된 수가 다르면 1장의 기본 분기부터, 순서가 다르면 2장의 두 번째 정렬 필드부터 확인한다. 조회는 맞는데 두 장 모두 A라면 3장의 집합에 무엇을 넣었는지 살핀다.

</details>

[모형 테스트](lab/test_preview.py)는 다음 명령으로 실행한다.

```sh
python3 -B -m unittest discover -s lab -v
```

Python은 업무 규칙을 대조하는 도구다. 대기표 실습의 가상 객체는 위 앱의 Salesforce 메타데이터에 포함되지 않는다. Apex 컴파일, 실제 SOQL 실행, Flow 디버그와 권한별 동작은 [4장의 미검증 항목](docs/04-design.md)에 정리했다.
