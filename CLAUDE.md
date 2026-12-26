# 작업 규칙

Salesforce DX 프로젝트입니다. 설계 근거는 `docs/design.md`에 있습니다.

## 지킬 것

- 이 저장소는 Public입니다. 실제 기업명, 지원 기록, 이메일, 전화번호, 조직 주소, 인증 정보를 어떤 파일에도 적지 않습니다. 예시는 지어낸 이름과 `example.com`을 씁니다.
- `force-app`에는 데모 데이터나 데모 전용 코드를 넣지 않습니다. 데모 전용 코드는 `demo-app`에 둡니다.
- 사용자가 요청하지 않으면 조직에 배포하거나 `main`에 병합하지 않습니다.
- 실행해 보지 않은 테스트를 통과했다고 적지 않습니다.

## 코드 기준

- 단계 이름과 전이 규칙은 `ApplicationStage`에만 둡니다. 바꾸면 `docs/design.md`의 표와 `preview/platform/server.js`도 고칩니다.
- 화면에서 부르는 SOQL은 `WITH USER_MODE`, DML은 `as user`를 씁니다. 시스템이 관리하는 레코드는 `as system`을 명시합니다. API 67.0부터 생략하면 사용자 모드이므로 테스트의 준비·검증 코드도 `as system`과 `WITH SYSTEM_MODE`를 적습니다.
- `@AuraEnabled` 메서드의 매개변수와 반환형에 내부 클래스를 쓰지 않습니다. 최상위 클래스로 만듭니다.
- 새 필드를 추가하면 `Career_Tracker_User` 권한 집합과 페이지 레이아웃에도 추가합니다. 필수 필드와 주종 필드는 권한 집합에 넣을 수 없습니다.
- LWC에서 날짜만 있는 값은 `c/careerUtils`의 `toLocalDate`로 해석합니다.

## 확인 명령

```bash
npm run format:check
npm run lint
npm test
npm run check:private-data
npm run preview:build
```

Apex 테스트는 조직이 있어야 합니다. `sf apex run test --test-level RunLocalTests --code-coverage --wait 10 --target-org <별칭>`
