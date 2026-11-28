import { describe, expect, it } from "vitest";
import { collectRefNos, parseCitationMarks, parseMarkNumbers } from "../src/utils/citation";

describe("parseCitationMarks 解析回答里的引用上标", () => {
  it("单个引用切出文本段与上标段", () => {
    const segments = parseCitationMarks("订金全额退回[1]。");
    expect(segments).toHaveLength(3);
    expect(segments[0]).toEqual({ kind: "text", text: "订金全额退回" });
    expect(segments[1]).toMatchObject({ kind: "mark", refNos: [1], raw: "[1]" });
    expect(segments[2]).toEqual({ kind: "text", text: "。" });
  });

  it("多个并排编号解析成同一条上标的多个编号", () => {
    const segments = parseCitationMarks("折扣需要双签[3,4]。");
    const mark = segments.find((segment) => segment.kind === "mark");
    expect(mark).toMatchObject({ kind: "mark", refNos: [3, 4] });
  });

  it("全角逗号与顿号分隔也识别", () => {
    expect(parseMarkNumbers("2，3、4")).toEqual([2, 3, 4]);
  });

  it("连字符区间展开成连续编号且不重复", () => {
    const segments = parseCitationMarks("见文献[1-3]。");
    const mark = segments.find((segment) => segment.kind === "mark");
    expect(mark).toMatchObject({ refNos: [1, 2, 3] });
    expect(parseMarkNumbers("2-2")).toEqual([2]);
  });

  it("没有引用时只有一个文本段", () => {
    const segments = parseCitationMarks("这是一段不带引用的回答。");
    expect(segments).toHaveLength(1);
    expect(segments[0]).toEqual({ kind: "text", text: "这是一段不带引用的回答。" });
  });

  it("方括号里不是数字的片段原样保留为文本", () => {
    const segments = parseCitationMarks("备注[注]与说明。");
    expect(segments).toHaveLength(1);
    expect(segments[0]).toEqual({ kind: "text", text: "备注[注]与说明。" });
  });

  it("上标出现在开头与结尾时不产生空文本段", () => {
    const segments = parseCitationMarks("[1]结论[2]");
    expect(segments.filter((segment) => segment.kind === "text")).toHaveLength(1);
    expect(collectRefNos(segments)).toEqual([1, 2]);
  });

  it("嵌套括号里只解析真正的数字上标", () => {
    const segments = parseCitationMarks("（见附录）[2]（另一处）");
    expect(collectRefNos(segments)).toEqual([2]);
    const text = segments
      .filter((segment) => segment.kind === "text")
      .map((segment) => (segment.kind === "text" ? segment.text : ""))
      .join("");
    expect(text).toBe("（见附录）（另一处）");
  });

  it("collectRefNos 对重复编号去重并保留首次顺序", () => {
    const segments = parseCitationMarks("甲[2]乙[1]丙[2]");
    expect(collectRefNos(segments)).toEqual([2, 1]);
  });

  it("空字符串返回空数组", () => {
    expect(parseCitationMarks("")).toEqual([]);
  });
});
