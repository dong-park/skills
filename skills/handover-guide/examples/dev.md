# 인수인계: 적립금 계산
유형: 개발
기준 시점: 2026-03-02
넘기는 사람: 가상 백엔드 개발자 A
받는 사람: 가상 백엔드 개발자 B

## 한눈에
- 주문이 배송 완료되면 결제 금액의 일부를 적립금으로 쌓는다 [근거: S1]
- 후임자가 처음 맡을 일은 봄 행사용 적립률 2배 이벤트다 [근거: S3]

## 바꿀 때 찾는 곳
- 기본 적립률을 바꾸려면 → `config/points.yaml` 의 `base_rate` [근거: S1]
- 이벤트 기간 적립률을 더하려면 → `src/points/rate.ts` `resolveRate()` 의 이벤트 분기 [근거: S1]
- 적립 시점을 바꾸려면 → `src/order/events.ts` `onDelivered()` [근거: S1]
- 적립 제외 상품을 바꾸려면 → `src/points/exclude.ts` `EXCLUDED_CATEGORIES` [근거: S1]

## 호출 흐름
- 배송 완료 웹훅이 `onDelivered()` 를 부르고, `grantPoints()` → `resolveRate()` → `savePoints()` 순서로 간다 [근거: S1]
- 부분 취소 때는 `onPartialCancel()` 이 `revokePoints()` 로 쌓인 적립금을 비율대로 뺀다 [근거: S1]

```
배송 완료 웹훅
  └ onDelivered()            src/order/events.ts
      └ grantPoints()        src/points/grant.ts
          ├ resolveRate()    src/points/rate.ts
          └ savePoints()     src/points/store.ts
```

## 파일과 함수
- `src/points/rate.ts` `resolveRate()`: 기본 적립률에 회원 등급 가산과 이벤트 가산을 더한다 [근거: S1]
- `src/points/grant.ts` `grantPoints()`: 제외 상품을 빼고 원 단위 버림으로 적립금을 계산한다 [근거: S1]
- `src/points/store.ts` `savePoints()`: 같은 주문에 두 번 쌓이지 않게 주문 번호로 막는다 [추론: 주문 번호에 유일 제약이 걸린 마이그레이션 `0042_points_unique.sql`]

## 테스트
- `npm test -- points` 가 등급별 적립률과 원 단위 버림을 본다 [근거: S1]
- 이벤트 가산과 등급 가산이 겹칠 때의 테스트는 없다 [근거: S1]
- 부분 취소 회수 테스트가 실제 웹훅 순서를 따르는지는 모른다 [질문]

## 결정
- 현행 · 적립은 결제 때가 아니라 배송 완료 때 한다 · 까닭: 취소분을 되돌리는 일이 잦았다 [근거: S2]
- 과거(~2025-09) · 결제 직후 적립 · 바뀐 까닭: 취소 회수 오류로 적립금이 음수가 되었다 [근거: S2]
- 현행 · 이벤트 가산은 등급 가산과 더한다 · 까닭: 행사 문구가 "추가 적립"이다 [근거: S3]

## 모르는 것
- 부분 취소 테스트가 웹훅 순서를 따르나 → 가상 QA 담당 C
- 등급 가산과 이벤트 가산의 합에 상한이 있나 → 가상 기획자 D

## 출처
- S1: 가상 리포 `moonlight-shop` main 브랜치, 2026-03-02
- S2: 가상 회의록 「적립 시점 변경」, 위키 개발/회의록, 2025-09-14
- S3: 가상 기획서 「봄 행사 적립 2배」, 위키 기획/행사, 2026-02-20
