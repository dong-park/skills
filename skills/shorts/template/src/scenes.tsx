import React from "react";
import { Appear, C, Card, Count, Frame, Highlight, Pill, Row, Shake, Strike, useAt } from "./kit";

type P = { index: number };

/* 견본 장면 둘. script.json 의 id 마다 장면 하나를 만들고 아래 SCENES 에 등록한다. */

const Hook: React.FC<P> = ({ index }) => {
  const at = useAt("hook");
  return (
    <Frame id="hook" index={index} mock={false} title={<>환불했는데<br /><span style={{ color: C.red }}>숫자가 안 맞는다?</span></>}>
      <Appear at={at(1)} from="pop">
        <div style={{ fontSize: 64, fontWeight: 850, textAlign: "center" }}>
          ⏱ <span style={{ color: C.green }}>1분</span> 만에 정리
        </div>
      </Appear>
    </Frame>
  );
};

const Change: React.FC<P> = ({ index }) => {
  const at = useAt("change");
  return (
    <Frame id="change" index={index} tag={<Pill kind="to">바뀐 뒤</Pill>} title={<>최종금액이<br /><span style={{ color: C.green }}>저절로 줄어요</span></>}>
      <Card>
        <Row first l={<Strike at={at(0, 0.3)}>🛍 상품 B</Strike>} r={<Strike at={at(0, 0.3)}>12,000원</Strike>} />
        <Row
          l={<b>최종금액</b>}
          r={<span style={{ fontSize: 90, fontWeight: 850, color: C.green }}><Count from={50000} to={38000} start={at(1)} suffix="원" /></span>}
        />
      </Card>
      <Appear at={at(2)}>
        <div style={{ fontSize: 48, fontWeight: 800, textAlign: "center" }}>
          <Shake at={at(2, 0.2)}>🙌</Shake> <Highlight at={at(2, 0.3)}>손댈 일 없음</Highlight>
        </div>
      </Appear>
    </Frame>
  );
};

export const SCENES: Record<string, React.FC<P>> = { hook: Hook, change: Change };
