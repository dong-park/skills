#!/usr/bin/env node
// 인수인계 문서 검증 채점지(JSON)를 받아 판정한다. 규칙은 ../review.md 다.
// 쓰기: node score.mjs <채점지.json> [...]
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ITEMS = [
  { key: "accuracy", label: "사실 정확성", max: 25 },
  { key: "context", label: "업무 맥락과 결정 배경", max: 20 },
  { key: "operable", label: "실제 업무 수행 가능성", max: 25 },
  { key: "exceptions", label: "예외 및 과거 장애", max: 15 },
  { key: "readability", label: "가독성과 탐색성", max: 15 },
];
export const PASS_LINE = 85;
const CLAIM = ["확인", "오류", "미확인"];
const HANDLING = ["구분", "누락", "과거를 현행으로"];
const blank = (s) => typeof s !== "string" || !s.trim();

// 판정 순서: 무효 > 탈락 > 보완 > 통과.
export function judge(r) {
  const invalid = [];
  const fail = [];
  const fix = [];

  // 1. 검증자 독립성
  const v = r.verifier ?? {};
  if (blank(r.author)) invalid.push("독립성: 작성자가 적혀 있지 않아 검증자와 다른지 확인할 수 없다");
  if (blank(v.id) || v.id === r.author) invalid.push("독립성: 작성자와 다른 검증자가 채점해야 한다");
  if (v.wroteDoc !== false) invalid.push("독립성: 검증자가 문서 작성에 관여했거나 확인되지 않았다");
  if (v.usedAuthorNotes !== false) invalid.push("독립성: 검증자가 작성자의 조사 메모로 원자료를 대신했거나 확인되지 않았다");
  if (v.sawAuthorScore !== false) invalid.push("독립성: 검증자가 작성자의 자체 평가를 먼저 봤거나 확인되지 않았다");
  if (!Array.isArray(v.sources) || !v.sources.length || v.sources.some((s) => blank(s.kind) || blank(s.ref)))
    invalid.push("독립성: 검증자가 직접 연 원자료(종류·위치)가 없다");

  // 2. 항목 점수
  const items = ITEMS.map((i) => {
    const s = r.scores?.[i.key] ?? {};
    const out = { ...i, score: s.score, reason: s.reason ?? "", fix: s.fix ?? "" };
    if (!Number.isInteger(s.score) || s.score < 0 || s.score > i.max) invalid.push(`${i.label}: 점수는 0~${i.max} 정수여야 한다`);
    if (blank(s.reason)) invalid.push(`${i.label}: 배점 근거가 없다`);
    if (Number.isInteger(s.score) && s.score < i.max && blank(s.fix)) invalid.push(`${i.label}: 만점이 아닌데 보완할 대목이 없다`);
    return out;
  });
  const total = items.reduce((t, i) => t + (Number.isInteger(i.score) ? i.score : 0), 0);

  // 3. 사실 대조: 대조한 사실이 없으면 사실 정확성 점수를 믿을 수 없다.
  const questions = [];
  if (!Array.isArray(r.claims) || !r.claims.some((c) => c.status === "확인" || c.status === "오류"))
    invalid.push("사실 대조: 원자료와 맞춰 본 사실(확인·오류)이 한 건도 없다");
  if (!Array.isArray(r.conflicts)) invalid.push("근거 충돌: 찾아본 결과를 conflicts 로 남겨야 한다 (없으면 빈 배열)");
  for (const c of r.claims ?? []) {
    if (!CLAIM.includes(c.status)) invalid.push(`사실 "${c.text}": 상태는 ${CLAIM.join("·")} 중 하나다`);
    else if (c.status === "미확인") {
      if (blank(c.question)) invalid.push(`사실 "${c.text}": 미확인인데 사용자 질문이 없다`);
      else questions.push(c.question);
    } else if (blank(c.evidence)) invalid.push(`사실 "${c.text}": ${c.status} 근거가 없다`);
    if (c.status === "오류") fail.push(`사실 오류: "${c.text}" (${c.evidence ?? "근거 없음"})`);
  }

  // 4. 근거 충돌
  for (const k of r.conflicts ?? []) {
    const src = k.sources ?? [];
    if (src.length < 2) invalid.push(`충돌 "${k.topic}": 출처가 둘 이상이어야 한다`);
    for (const s of src) {
      if (blank(s.at)) invalid.push(`충돌 "${k.topic}": ${s.kind} 근거의 시점이 없다`);
      if (blank(s.scope)) invalid.push(`충돌 "${k.topic}": ${s.kind} 근거의 적용 범위가 없다`);
    }
    if (blank(k.current)) invalid.push(`충돌 "${k.topic}": 현행 기준이 무엇인지 적지 않았다`);
    if (!HANDLING.includes(k.docHandling)) invalid.push(`충돌 "${k.topic}": 문서 처리는 ${HANDLING.join("·")} 중 하나다`);
    else if (k.docHandling === "과거를 현행으로") fail.push(`사실 오류: "${k.topic}"의 과거 근거를 현행으로 적었다 (현행: ${k.current})`);
    else if (k.docHandling === "누락") fix.push(`근거 충돌: "${k.topic}"의 시점과 적용 범위를 문서가 구분하지 않았다`);
  }

  if (total < PASS_LINE) fix.unshift(`총점 ${total}점: ${PASS_LINE}점 미만`);

  const verdict = invalid.length ? "무효" : fail.length ? "탈락" : fix.length ? "보완" : "통과";
  const reasons = invalid.length ? invalid : fail.length ? [...fail, ...fix] : fix;
  return { doc: r.doc, verdict, total, items, questions, reasons };
}

export function render(o) {
  const lines = [`## ${o.doc ?? "문서"} · ${o.verdict} · ${o.total}/100`, ""];
  if (o.reasons.length) lines.push("판정 사유:", ...o.reasons.map((x) => `- ${x}`), "");
  lines.push("| 항목 | 점수 | 근거 | 보완할 대목 |", "|---|---:|---|---|");
  for (const i of o.items) lines.push(`| ${i.label} | ${i.score}/${i.max} | ${i.reason} | ${i.fix || "-"} |`);
  if (o.questions.length) lines.push("", "확인할 것(사용자 질문):", ...o.questions.map((q, n) => `${n + 1}. ${q}`));
  return lines.join("\n");
}

// 링크 경로(~/.agents/skills 링크, macOS /tmp 등)로 불러도 실행되게 실제 경로로 견준다.
const isMain = () => {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};

if (isMain()) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error("쓰기: node score.mjs <채점지.json> [...]");
    process.exit(2);
  }
  let worst = 0;
  for (const f of files) {
    const o = judge(JSON.parse(readFileSync(f, "utf8")));
    console.log(render(o) + "\n");
    if (o.verdict !== "통과") worst = 1;
  }
  process.exit(worst);
}
