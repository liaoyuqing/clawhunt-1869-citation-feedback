import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { THREAD, renderChat } from "./helpers";

const DENIED = THREAD.citations.find((citation) => !citation.canView)!;
const READABLE = THREAD.citations.filter((citation) => citation.canView);
const NEWER = THREAD.citations.find((citation) => citation.hasNewer)!;

describe("AC4 无权查看的引用在面板中不显示片段原文", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
  });

  it("无权条目只显示「该内容已无权查看」，整条卡片文本不含片段原文", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    const card = screen.getByTestId("source-" + DENIED.refNo);
    expect(card.getAttribute("data-visible")).toBe("false");
    expect(within(card).getByTestId("denied-" + DENIED.refNo).textContent).toBe("该内容已无权查看");

    const text = card.textContent ?? "";
    expect(text).toContain("该内容已无权查看");
    expect(text).not.toContain(DENIED.snippet);
    expect(text).not.toContain("季度分成按 7 比 3 结算");
    expect(text).not.toContain("差额部分在下季度首月冲抵");
  });

  it("无权条目没有片段节点，也没有「在知识库中打开」按钮", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    expect(screen.queryByTestId("snippet-" + DENIED.refNo)).toBeNull();
    expect(screen.queryByTestId("snippet-mark-" + DENIED.refNo)).toBeNull();
    expect(screen.queryByTestId("open-article-" + DENIED.refNo)).toBeNull();

    const card = screen.getByTestId("source-" + DENIED.refNo);
    expect(card.querySelectorAll("mark")).toHaveLength(0);
  });

  it("反向对照：可读条目仍然有片段与高亮，不是把整块都屏蔽了", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    for (const citation of READABLE) {
      const snippet = screen.getByTestId("snippet-" + citation.refNo);
      expect(snippet.textContent).toBe(citation.snippet);
      expect(citation.snippet).toBeTruthy();
      const marks = snippet.querySelectorAll("mark");
      expect(marks.length).toBeGreaterThan(0);
      expect(screen.getByTestId("open-article-" + citation.refNo)).toBeInTheDocument();
    }
  });

  it("无权条目仍然保留编号、标题与分类，编号不跳号", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    const card = screen.getByTestId("source-" + DENIED.refNo);
    expect(card.textContent).toContain(DENIED.title);
    expect(card.textContent).toContain(DENIED.category);
    expect(screen.getByTestId("source-no-" + DENIED.refNo).textContent).toBe("[" + DENIED.refNo + "]");
    expect(THREAD.citations.map((citation) => citation.refNo)).toEqual([1, 2, 3, 4]);
  });
});

describe("来源卡片字段与新版本提示", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
  });

  it("每条卡片给出分类、版本号与更新时间", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    for (const citation of THREAD.citations) {
      expect(screen.getByTestId("source-category-" + citation.refNo).textContent).toBe(citation.category);
      expect(screen.getByTestId("source-version-" + citation.refNo).textContent).toBe("v" + citation.version);
      expect(screen.getByTestId("source-updated-" + citation.refNo).textContent).toBe(citation.updatedAt);
    }
  });

  it("有新版本的条目显示 v2 → v3 提示与指向新版本的链接", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    const notice = screen.getByTestId("newer-" + NEWER.refNo);
    expect(notice.textContent).toContain("v" + NEWER.version + " → v" + NEWER.newVersion);
    expect(screen.getByTestId("newer-link-" + NEWER.refNo).textContent).toBe("查看新版本 v" + NEWER.newVersion);
  });

  it("没有新版本的条目不渲染提示块", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    for (const citation of THREAD.citations.filter((item) => !item.hasNewer)) {
      expect(screen.queryByTestId("newer-" + citation.refNo)).toBeNull();
    }
  });
});

describe("在知识库中打开走工作台内部路由", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
  });

  it("点击后进入 /workbench/kb/article/{id}，不新开窗口", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    await user.click(screen.getByTestId("open-article-1"));

    await waitFor(() => expect(screen.getByTestId("kb-article-page")).toBeInTheDocument());
    expect(screen.getByTestId("kb-article-id").textContent).toBe(THREAD.citations[0].articleId);
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("新版本链接打开的是同一条目的知识库路由", async () => {
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    await user.click(screen.getByTestId("newer-link-" + NEWER.refNo));
    await waitFor(() => expect(screen.getByTestId("kb-article-page")).toBeInTheDocument());
    expect(screen.getByTestId("kb-article-id").textContent).toBe(NEWER.articleId);
  });
});
