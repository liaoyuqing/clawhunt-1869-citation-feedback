import { describe, expect, it } from "vitest";
import { buildSpans, pickTerms, splitSnippet } from "../src/utils/highlight";

const QUESTION = "会员取消预订订金怎么退？线索分配后多久要跟进？";
const SNIPPET = "会员在活动开始前 48 小时取消预订的，订金全额退回。会员重复取消会记录在案。";

describe("命中片段高亮只覆盖问题与片段的交集", () => {
  it("挑出的词必须同时出现在问题与片段里", () => {
    const terms = pickTerms(QUESTION, SNIPPET);
    expect(terms.length).toBeGreaterThan(0);
    for (const term of terms) {
      expect(QUESTION.includes(term)).toBe(true);
      expect(SNIPPET.includes(term)).toBe(true);
    }
  });

  it("只在片段里出现的词不高亮（反向对照）", () => {
    const terms = pickTerms("订金怎么退", SNIPPET);
    expect(terms).not.toContain("记录在案");
    expect(terms).not.toContain("活动开始前");
  });

  it("同一个词出现多次就有多段高亮", () => {
    const terms = ["会员"];
    const spans = buildSpans(SNIPPET, terms);
    expect(spans).toHaveLength(2);
    expect(spans.every((span) => SNIPPET.slice(span.start, span.end) === "会员")).toBe(true);
  });

  it("高亮区间按起点升序且互不重叠", () => {
    const spans = buildSpans(SNIPPET, pickTerms(QUESTION, SNIPPET));
    for (let index = 1; index < spans.length; index += 1) {
      expect(spans[index].start).toBeGreaterThanOrEqual(spans[index - 1].end);
    }
  });

  it("零命中时返回单段纯文本且不报错", () => {
    const terms = pickTerms("完全无关的问题", SNIPPET);
    expect(terms).toEqual([]);
    const spans = buildSpans(SNIPPET, terms);
    expect(spans).toEqual([]);
    const pieces = splitSnippet(SNIPPET, spans);
    expect(pieces).toEqual([{ text: SNIPPET, highlighted: false }]);
  });

  it("拼接回原始文本：去标签后与原文逐字相同", () => {
    const pieces = splitSnippet(SNIPPET, buildSpans(SNIPPET, pickTerms(QUESTION, SNIPPET)));
    expect(pieces.map((piece) => piece.text).join("")).toBe(SNIPPET);
  });
});
