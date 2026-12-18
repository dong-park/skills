#!/usr/bin/env node
// 인수인계 문서의 모양을 검사한다. 내용의 좋고 나쁨은 보지 않는다.
// 쓰기: node check.mjs <문서.md>   오류가 있으면 exit 1, 경고만 있으면 exit 0.
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const TYPES = {
  개발: ["호출 흐름", "파일과 함수", "테스트"],
  기획: ["문제", "결정 배경", "대안"],
  운영: ["처리 절차", "예외", "복구 방법"],
  자동화: ["실행 조건", "의존성", "중단 방법"],
};

const COMMON_HEAD = ["한눈에", "바꿀 때 찾는 곳"];
const COMMON_TAIL = ["결정", "모르는 것", "출처"];
// 꼬리표를 요구하지 않는 절이다. 모르는 것은 질문 자체이고, 출처는 근거 목록이다.
const UNTAGGED = new Set(["모르는 것", "출처"]);
// 바꿀 때 찾는 곳에서 위치를 못 찾은 줄은 [질문]이면 백틱 없이 둔다.
// 어느 업무에나 붙는 말이다. 이 말만으로는 후임자가 찾아갈 곳이 없다.
const GENERIC = ["적절히", "필요 시", "필요시", "상황에 따라", "관련 코드", "관련 부서", "담당자와 협의", "케이스 바이 케이스"];

const TAG = /\[(근거|추론|질문)(?::\s*([^\]]*))?\]\s*$/;

export function check(text) {
  const errors = [];
  const warnings = [];
  const lines = text.split(/\r?\n/);

  const typeMatch = /^유형:\s*(\S+)\s*$/m.exec(text);
  const type = typeMatch?.[1];
  if (!type) errors.push("머리에 `유형: 개발|기획|운영|자동화` 줄이 없다");
  else if (!TYPES[type]) errors.push(`유형 「${type}」은 모르는 유형이다. 개발·기획·운영·자동화 중 하나를 쓴다`);
  if (!/^기준 시점:\s*\d{4}-\d{2}-\d{2}/m.test(text)) errors.push("머리에 `기준 시점: YYYY-MM-DD` 줄이 없다");

  // 절 나누기. 코드 블록 안 줄은 주장으로 보지 않는다.
  const sections = new Map();
  let current = null;
  let fenced = false;
  let comment = false;
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    // HTML 주석은 템플릿 안내라 주장으로 보지 않는다.
    if (comment) { if (line.includes("-->")) comment = false; return; }
    if (/^\s*<!--/.test(line)) { if (!line.includes("-->")) comment = true; return; }
    if (/^\s*```/.test(line)) { fenced = !fenced; return; }
    if (fenced) return;
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) { current = h[1]; if (!sections.has(current)) sections.set(current, []); return; }
    if (!current || !line.trim() || /^#\s/.test(line)) return;
    sections.get(current).push({ no: i + 1, text: line.trim() });
  });

  const required = [...COMMON_HEAD, ...(TYPES[type] ?? []), ...COMMON_TAIL];
  for (const name of required) if (!sections.has(name)) errors.push(`「## ${name}」 절이 없다`);

  // 출처 번호
  const sourceIds = new Set();
  for (const { text: t } of sections.get("출처") ?? []) {
    const m = /^-\s*(S\d+):\s*\S/.exec(t);
    if (m) sourceIds.add(m[1]);
  }

  let questionTags = 0;
  for (const [name, items] of sections) {
    if (UNTAGGED.has(name)) continue;
    for (const { no, text: t } of items) {
      const tag = TAG.exec(t);
      if (!tag) { errors.push(`${no}행 꼬리표가 없다: [근거: S번호] · [추론: 바탕] · [질문] 중 하나를 줄 끝에 단다`); continue; }
      const [, kind, body = ""] = tag;
      if (kind === "근거") {
        const ids = body.split(/[,\s]+/).filter(Boolean);
        if (!ids.length) errors.push(`${no}행 근거에 출처 번호가 없다`);
        for (const id of ids) if (!sourceIds.has(id)) errors.push(`${no}행 근거 ${id} 가 출처 절에 없다`);
      } else if (kind === "추론" && !body.trim()) {
        errors.push(`${no}행 추론에 바탕이 없다: [추론: 무엇을 보고 그렇게 보았나]`);
      } else if (kind === "질문") questionTags++;

      if (name === "결정" && !/^-\s*(현행|과거)/.test(t)) errors.push(`${no}행 결정 앞에 현행인지 과거인지 쓴다: \`- 현행 · …\` 또는 \`- 과거(~YYYY-MM) · …\``);
      if (name === "바꿀 때 찾는 곳" && !(t.includes("→") && (/`[^`]+`/.test(t) || kind === "질문"))) {
        errors.push(`${no}행 바꿀 때 찾는 곳은 "- <바꿀 것> → \`<위치>\`" 꼴로 쓴다. 위치를 모르면 [질문]을 단다`);
      }
      for (const g of GENERIC) if (t.includes(g)) warnings.push(`${no}행 「${g}」는 일반론이다. 찾아갈 위치나 사람·문서 이름으로 바꾼다`);
    }
  }

  const changeSpots = sections.get("바꿀 때 찾는 곳") ?? [];
  if (sections.has("바꿀 때 찾는 곳") && !changeSpots.length) errors.push("「## 바꿀 때 찾는 곳」 절이 비었다");

  const unknowns = (sections.get("모르는 것") ?? []).filter((x) => /^-\s/.test(x.text) && !/^-\s*없음\s*$/.test(x.text));
  if (questionTags && !unknowns.length) errors.push(`[질문] 꼬리표가 ${questionTags}개인데 「## 모르는 것」에 물을 것이 없다`);
  if (sections.has("모르는 것") && !(sections.get("모르는 것") ?? []).length) errors.push("「## 모르는 것」이 비었다. 없으면 `- 없음` 을 쓴다");
  if (sections.has("출처") && !(sections.get("출처") ?? []).length) errors.push("「## 출처」가 비었다. 없으면 `- 없음` 을 쓴다");

  return { type, errors, warnings };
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
  const file = process.argv[2];
  if (!file) { console.error("쓰기: node check.mjs <문서.md>"); process.exit(2); }
  const { errors, warnings } = check(readFileSync(file, "utf8"));
  for (const e of errors) console.log(`오류 ${e}`);
  for (const w of warnings) console.log(`경고 ${w}`);
  if (!errors.length && !warnings.length) console.log("통과");
  process.exit(errors.length ? 1 : 0);
}
