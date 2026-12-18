// node --test skills/handover-guide/review/test_score.mjs
// review.md 의 판정 규칙을 가상 사례로 시험한다.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import test from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ITEMS, PASS_LINE, judge, render } from "./score.mjs";

const load = (name) => JSON.parse(readFileSync(new URL(`./examples/${name}.json`, import.meta.url), "utf8"));
const clone = (x) => structuredClone(x);

// 우수 사례(94점)에서 accuracy 를 깎아 원하는 총점을 만든다. 다른 판정 사유는 없다.
function withTotal(total) {
  const r = clone(load("good"));
  const others = Object.entries(r.scores).filter(([k]) => k !== "accuracy").reduce((s, [, v]) => s + v.score, 0);
  r.scores.accuracy = { score: total - others, reason: "경계 시험용", fix: total - others < 25 ? "경계 시험용" : undefined };
  return r;
}

test("배점은 다섯 항목 합 100점이고 통과선은 85점이다", () => {
  assert.deepEqual(ITEMS.map((i) => [i.key, i.max]), [["accuracy", 25], ["context", 20], ["operable", 25], ["exceptions", 15], ["readability", 15]]);
  assert.equal(ITEMS.reduce((s, i) => s + i.max, 0), 100);
  assert.equal(PASS_LINE, 85);
});

test("84점은 보완, 85점은 통과다", () => {
  const at84 = judge(withTotal(84));
  assert.equal(at84.total, 84);
  assert.equal(at84.verdict, "보완");
  assert.ok(at84.reasons.some((r) => r.includes("85점 미만")));
  const at85 = judge(withTotal(85));
  assert.equal(at85.total, 85);
  assert.equal(at85.verdict, "통과");
});

test("사실 오류가 하나라도 있으면 고득점이어도 탈락이다", () => {
  const r = clone(load("good"));
  r.claims.push({ text: "알림을 보내지 않는다", status: "오류", evidence: "가상: 2025-08 부터 알림 발송 커밋 있음" });
  const out = judge(r);
  assert.equal(out.total, 94);
  assert.equal(out.verdict, "탈락");
  assert.ok(out.reasons.some((x) => x.includes("사실 오류") && x.includes("알림을 보내지 않는다")));
});

test("만점이어도 사실 오류면 탈락이다", () => {
  const r = clone(load("good"));
  for (const i of ITEMS) r.scores[i.key] = { score: i.max, reason: "만점 반례" };
  r.claims[0].status = "오류";
  const out = judge(r);
  assert.equal(out.total, 100);
  assert.equal(out.verdict, "탈락");
});

test("근거가 상충하면 시점과 적용 범위를 구분해야 한다", () => {
  const good = load("good");
  assert.equal(judge(good).verdict, "통과", "구분한 문서는 통과");

  const merged = clone(good);
  merged.conflicts[0].docHandling = "누락";
  const m = judge(merged);
  assert.equal(m.verdict, "보완", "시점·범위를 뭉뚱그리면 점수와 무관하게 보완");
  assert.ok(m.reasons.some((x) => x.includes("쿠폰 유효기간") && x.includes("시점")));

  const stale = clone(good);
  stale.conflicts[0].docHandling = "과거를 현행으로";
  assert.equal(judge(stale).verdict, "탈락", "과거 정책을 현행으로 적으면 사실 오류");
});

test("검증자가 충돌 근거의 시점이나 범위를 안 적으면 채점지가 무효다", () => {
  const r = clone(load("good"));
  delete r.conflicts[0].sources[1].at;
  const out = judge(r);
  assert.equal(out.verdict, "무효");
  assert.ok(out.reasons.some((x) => x.includes("slack") && x.includes("시점")));

  const one = clone(load("good"));
  one.conflicts[0].sources = one.conflicts[0].sources.slice(0, 1);
  assert.equal(judge(one).verdict, "무효", "충돌은 출처가 둘 이상이어야 한다");
});

test("부실한 문서와 우수한 문서를 항목별 근거로 비교한다", () => {
  const poor = judge(load("poor"));
  const good = judge(load("good"));
  assert.equal(poor.total, 23);
  assert.equal(poor.verdict, "탈락");
  assert.equal(good.total, 94);
  assert.equal(good.verdict, "통과");
  for (const i of ITEMS) {
    const p = poor.items.find((x) => x.key === i.key);
    const g = good.items.find((x) => x.key === i.key);
    assert.ok(p.score < g.score, `${i.label}: 부실 ${p.score} < 우수 ${g.score}`);
    assert.ok(p.reason && g.reason, `${i.label}: 근거가 있다`);
    assert.ok(p.fix, `${i.label}: 만점이 아니면 보완할 대목이 있다`);
  }
});

test("만점이 아닌 항목에 보완할 대목이 없으면 채점지가 무효다", () => {
  const r = clone(load("good"));
  delete r.scores.context.fix;
  const out = judge(r);
  assert.equal(out.verdict, "무효");
  assert.ok(out.reasons.some((x) => x.includes("업무 맥락과 결정 배경") && x.includes("보완")));
});

test("근거 없는 점수와 배점을 넘는 점수는 무효다", () => {
  const noReason = clone(load("good"));
  noReason.scores.operable.reason = "";
  assert.equal(judge(noReason).verdict, "무효");
  const over = clone(load("good"));
  over.scores.exceptions.score = 16;
  assert.equal(judge(over).verdict, "무효");
});

test("확인하지 못한 사항은 사용자 질문으로 분리하고 점수에 섞지 않는다", () => {
  const good = judge(load("good"));
  assert.deepEqual(good.questions, ["기존 발급분을 14일로 둔 것이 의도인가? (기획 담당)"]);
  assert.equal(good.verdict, "통과", "질문이 있어도 판정은 확인된 사실로만 한다");

  const r = clone(load("good"));
  delete r.claims[4].question;
  assert.equal(judge(r).verdict, "무효", "미확인인데 질문이 없으면 무효");
});

test("작성자가 검증하거나 작성에 관여한 검증자는 무효다", () => {
  const same = clone(load("good"));
  same.verifier.id = same.author;
  assert.equal(judge(same).verdict, "무효");

  const noAuthor = clone(load("good"));
  delete noAuthor.author;
  assert.equal(judge(noAuthor).verdict, "무효", "작성자를 모르면 독립성을 확인할 수 없다");

  for (const flag of ["wroteDoc", "usedAuthorNotes", "sawAuthorScore"]) {
    const r = clone(load("good"));
    r.verifier[flag] = true;
    const out = judge(r);
    assert.equal(out.verdict, "무효", flag);
    assert.ok(out.reasons.some((x) => x.includes("독립")), flag);
  }

  const noSource = clone(load("good"));
  noSource.verifier.sources = [];
  assert.equal(judge(noSource).verdict, "무효", "원자료를 직접 열지 않은 검증");
});

test("사실 대조가 없으면 고득점이어도 무효다", () => {
  const empty = clone(load("good"));
  empty.claims = [];
  empty.conflicts = [];
  const out = judge(empty);
  assert.equal(out.verdict, "무효", "claims 0건");
  assert.ok(out.reasons.some((x) => x.includes("사실 대조")));

  const onlyUnknown = clone(load("good"));
  onlyUnknown.claims = onlyUnknown.claims.filter((c) => c.status === "미확인");
  assert.equal(judge(onlyUnknown).verdict, "무효", "확인·오류가 하나도 없으면 대조하지 않은 것");

  const noKey = clone(load("good"));
  delete noKey.conflicts;
  assert.equal(judge(noKey).verdict, "무효", "충돌을 찾아봤는지 conflicts 키로 남긴다");

  const none = clone(load("good"));
  none.conflicts = [];
  assert.equal(judge(none).verdict, "통과", "충돌이 없으면 빈 배열로 통과");
});

test("확인·오류 사실에는 근거가 있어야 한다", () => {
  const r = clone(load("good"));
  delete r.claims[0].evidence;
  assert.equal(judge(r).verdict, "무효");
});

test("무효는 탈락보다 앞선다", () => {
  const r = clone(load("poor"));
  r.verifier.id = r.author;
  assert.equal(judge(r).verdict, "무효");
});

test("결과 보고에 판정, 총점, 항목별 근거, 질문이 나온다", () => {
  const text = render(judge(load("good")));
  for (const s of ["통과", "94/100", "사실 정확성", "25/25", "보완할 대목", "확인할 것", "기존 발급분"]) assert.ok(text.includes(s), s);
});

test("score.mjs 를 심볼릭 링크 경로로 불러도 실제 경로와 같은 출력과 exit 코드를 낸다", () => {
  const real = realpathSync(fileURLToPath(new URL("./score.mjs", import.meta.url)));
  const tmp = mkdtempSync(join(tmpdir(), "handover-link-"));
  const link = join(tmp, "skill");
  symlinkSync(dirname(dirname(real)), link);
  try {
    const arg = realpathSync(fileURLToPath(new URL("./examples/poor.json", import.meta.url)));
    const run = (script) => spawnSync(process.execPath, [script, arg], { encoding: "utf8" });
    const a = run(real);
    const b = run(join(link, "review/score.mjs"));
    assert.equal(a.status, 1);
    assert.ok(a.stdout.length > 0);
    assert.deepEqual([b.status, b.stdout], [a.status, a.stdout]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
