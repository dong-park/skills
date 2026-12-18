// node --test skills/handover-guide/scripts/check.test.mjs
// 인수인계 문서 검사기가 유형별 절, 근거 꼬리표, 수정 지점, 결정 상태를 보는지 확인한다.
// 예시 폴더의 가상 사례가 모두 통과하는지도 본다.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { check, TYPES } from "./check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const examples = join(here, "..", "examples");
const read = (p) => readFileSync(p, "utf8");

const DEV = `# 인수인계: 쿠폰 계산
유형: 개발
기준 시점: 2026-01-05

## 한눈에
- 주문 금액에 쿠폰 할인을 적용한다 [근거: S1]

## 바꿀 때 찾는 곳
- 할인 상한을 바꾸려면 → \`src/coupon/limit.ts\` \`capDiscount()\` [근거: S1]

## 호출 흐름
- \`checkout()\` → \`applyCoupon()\` → \`capDiscount()\` [근거: S1]

## 파일과 함수
- \`src/coupon/limit.ts\` \`capDiscount()\`: 상한을 자른다 [근거: S1]

## 테스트
- \`npm test -- coupon\` 이 상한을 본다 [근거: S1]

## 결정
- 현행 · 상한은 주문 금액의 30% · 까닭: 적자 방지 [근거: S2]

## 모르는 것
- 없음

## 출처
- S1: 가상 리포 \`shop\` main 브랜치, 2026-01-05
- S2: 가상 회의록 「쿠폰 정책」, 2025-11-02
`;

const errorsOf = (text) => check(text).errors;

test("네 업무 유형과 유형별 필수 절이 정해져 있다", () => {
  assert.deepEqual(Object.keys(TYPES), ["개발", "기획", "운영", "자동화"]);
  assert.deepEqual(TYPES["개발"], ["호출 흐름", "파일과 함수", "테스트"]);
  assert.deepEqual(TYPES["기획"], ["문제", "결정 배경", "대안"]);
  assert.deepEqual(TYPES["운영"], ["처리 절차", "예외", "복구 방법"]);
  assert.deepEqual(TYPES["자동화"], ["실행 조건", "의존성", "중단 방법"]);
});

test("모양을 지킨 문서는 오류가 없다", () => {
  assert.deepEqual(errorsOf(DEV), []);
});

test("유형이 없거나 모르는 유형이면 잡는다", () => {
  assert.match(errorsOf(DEV.replace("유형: 개발", "유형: 영업")).join("\n"), /유형/);
  assert.match(errorsOf(DEV.replace("유형: 개발\n", "")).join("\n"), /유형/);
});

test("유형별 필수 절이 빠지면 그 절 이름을 알려 준다", () => {
  const errs = errorsOf(DEV.replace("## 테스트\n- `npm test -- coupon` 이 상한을 본다 [근거: S1]\n", ""));
  assert.ok(errs.some((e) => e.includes("테스트")), errs.join("\n"));
});

test("꼬리표 없는 주장은 줄 번호와 함께 잡는다", () => {
  const errs = errorsOf(DEV.replace("주문 금액에 쿠폰 할인을 적용한다 [근거: S1]", "주문 금액에 쿠폰 할인을 적용한다"));
  assert.ok(errs.some((e) => /^\d+행/.test(e) && e.includes("꼬리표")), errs.join("\n"));
});

test("출처 목록에 없는 근거 번호는 잡는다", () => {
  const errs = errorsOf(DEV.replace("[근거: S2]", "[근거: S9]"));
  assert.ok(errs.some((e) => e.includes("S9")), errs.join("\n"));
});

test("추론에는 바탕을 적어야 한다", () => {
  const errs = errorsOf(DEV.replace("상한을 자른다 [근거: S1]", "상한을 자른다 [추론]"));
  assert.ok(errs.some((e) => e.includes("추론")), errs.join("\n"));
  assert.deepEqual(errorsOf(DEV.replace("상한을 자른다 [근거: S1]", "상한을 자른다 [추론: 함수 이름]")), []);
});

test("질문 꼬리표가 있으면 모르는 것 절에 항목이 있어야 한다", () => {
  const withQ = DEV.replace("상한을 자른다 [근거: S1]", "상한을 자른다 [질문]");
  assert.ok(errorsOf(withQ).some((e) => e.includes("모르는 것")));
  assert.deepEqual(errorsOf(withQ.replace("## 모르는 것\n- 없음", "## 모르는 것\n- 상한 외 예외가 있나 → 가상 결제팀")), []);
});

test("결정은 현행인지 과거인지 앞에 적어야 한다", () => {
  const errs = errorsOf(DEV.replace("- 현행 · 상한은", "- 상한은"));
  assert.ok(errs.some((e) => e.includes("현행") && e.includes("과거")), errs.join("\n"));
});

test("수정 지점은 화살표와 위치(백틱)를 가져야 한다", () => {
  const generic = DEV.replace(
    "- 할인 상한을 바꾸려면 → `src/coupon/limit.ts` `capDiscount()` [근거: S1]",
    "- 필요 시 관련 코드를 적절히 수정한다 [추론: 일반론]",
  );
  const { errors, warnings } = check(generic);
  assert.ok(errors.some((e) => e.includes("바꿀 때 찾는 곳")), errors.join("\n"));
  assert.ok(warnings.some((w) => w.includes("적절히")), warnings.join("\n"));
});

test("위치를 못 찾은 수정 지점은 [질문]이면 백틱 없이 둔다", () => {
  const text = DEV.replace(
    "## 모르는 것\n- 없음",
    "## 모르는 것\n- 쿠폰 문구 위치 → 가상 디자이너",
  ).replace("## 호출 흐름", "- 쿠폰 문구를 바꾸려면 → 위치를 모른다 [질문]\n\n## 호출 흐름");
  assert.deepEqual(errorsOf(text), []);
});

test("HTML 주석 안 줄은 꼬리표를 요구하지 않는다", () => {
  const text = DEV.replace("## 호출 흐름\n", "## 호출 흐름\n<!-- 안내\n개발: ## 호출 흐름\n-->\n<!-- 한 줄 주석 -->\n");
  assert.deepEqual(errorsOf(text), []);
});

test("코드 블록 안 줄은 꼬리표를 요구하지 않는다", () => {
  const text = DEV.replace(
    "## 호출 흐름\n",
    "## 호출 흐름\n```\ncheckout\n  └ applyCoupon\n```\n",
  );
  assert.deepEqual(errorsOf(text), []);
});

for (const name of ["dev.md", "planning.md", "ops.md", "automation.md", "unsourced.md"]) {
  test(`가상 사례 ${name} 는 검사를 통과한다`, () => {
    const { errors, warnings } = check(read(join(examples, name)));
    assert.deepEqual(errors, []);
    assert.deepEqual(warnings, []);
  });
}

test("네 가상 사례가 네 유형을 하나씩 맡는다", () => {
  const types = ["dev.md", "planning.md", "ops.md", "automation.md"].map((n) => /^유형:\s*(\S+)/m.exec(read(join(examples, n)))[1]);
  assert.deepEqual(types, ["개발", "기획", "운영", "자동화"]);
});

test("출처 없는 메모에서 만든 문서에는 근거 꼬리표가 없고 추론과 질문만 있다", () => {
  const out = read(join(examples, "unsourced.md"));
  assert.doesNotMatch(out, /\[근거:/);
  assert.match(out, /\[추론: /);
  assert.match(out, /\[질문\]/);
  // 메모의 문장마다 결과 문서에 대응 줄이 있다: 메모의 핵심 낱말이 결과에 남는다.
  const memo = read(join(examples, "unsourced-input.md"));
  const keys = [...memo.matchAll(/「([^」]+)」/g)].map((m) => m[1]);
  assert.ok(keys.length >= 3, "메모에 「핵심 낱말」 표시가 3개 이상 있어야 한다");
  for (const k of keys) assert.ok(out.includes(k), `결과에 「${k}」가 없다`);
});

test("가상 사례의 일반론 문서는 수정 지점 오류로 떨어진다", () => {
  const { errors } = check(read(join(here, "fixtures", "generic.md")));
  assert.ok(errors.some((e) => e.includes("바꿀 때 찾는 곳")), errors.join("\n"));
});

test("check.mjs 를 심볼릭 링크 경로로 불러도 실제 경로와 같은 출력과 exit 코드를 낸다", () => {
  const real = realpathSync(fileURLToPath(new URL("./check.mjs", import.meta.url)));
  const tmp = mkdtempSync(join(tmpdir(), "handover-link-"));
  const link = join(tmp, "skill");
  symlinkSync(dirname(dirname(real)), link);
  try {
    const arg = realpathSync(fileURLToPath(new URL("./fixtures/generic.md", import.meta.url)));
    const run = (script) => spawnSync(process.execPath, [script, arg], { encoding: "utf8" });
    const a = run(real);
    const b = run(join(link, "scripts/check.mjs"));
    assert.equal(a.status, 1);
    assert.ok(a.stdout.length > 0);
    assert.deepEqual([b.status, b.stdout], [a.status, a.stdout]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
