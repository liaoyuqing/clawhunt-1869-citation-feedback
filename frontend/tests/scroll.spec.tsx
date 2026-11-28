import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { THREAD, renderChat, pageNode } from "./helpers";

describe("AC1 点击引用上标后面板滚动到并高亮对应编号", () => {
  let scrollSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    scrollSpy = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
  });

  it("四个步骤按 open → frame → scroll → highlight 的顺序发生，不跳步", async () => {
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getAllByTestId("citation-mark-3")[0]);

    await waitFor(() => {
      expect(pageNode().getAttribute("data-steps")).toBe("open,frame,scroll,highlight");
    });
    expect(pageNode().getAttribute("data-scroll-calls")).toBe("1");
  });

  it("滚动目标是第 3 条而不是列表顶部，且只有它带高亮", async () => {
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getAllByTestId("citation-mark-3")[0]);

    await waitFor(() => {
      expect(screen.getByTestId("source-3").getAttribute("data-active")).toBe("true");
    });
    for (const refNo of [1, 2, 4]) {
      expect(screen.getByTestId("source-" + refNo).getAttribute("data-active")).toBe("false");
    }
    expect(scrollSpy).toHaveBeenCalledTimes(1);
    const target = scrollSpy.mock.instances[0] as HTMLElement;
    expect(target.querySelector('[data-testid="source-3"]')).not.toBeNull();
  });

  it("四个编号逐个参数化：点谁就落在谁身上，且命中数恰为 1", async () => {
    const user = userEvent.setup();
    for (const refNo of [1, 2, 3, 4]) {
      const view = renderChat();
      await user.click(screen.getAllByTestId("citation-mark-" + refNo)[0]);
      await waitFor(() => {
        expect(screen.getByTestId("source-" + refNo).getAttribute("data-active")).toBe("true");
      });
      const active = document.querySelectorAll('article[data-active="true"]');
      expect(active).toHaveLength(1);
      expect(active[0].getAttribute("data-testid")).toBe("source-" + refNo);
      view.unmount();
    }
  });

  it("面板已经开着时再点上标不重复创建面板节点", async () => {
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getAllByTestId("citation-mark-1")[0]);
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());
    await user.click(screen.getAllByTestId("citation-mark-3")[0]);
    await waitFor(() => expect(screen.getByTestId("source-3").getAttribute("data-active")).toBe("true"));

    expect(screen.getAllByTestId("citation-panel")).toHaveLength(1);
    expect(screen.queryAllByTestId("source-1")).toHaveLength(1);
  });

  it("点「查看全部来源」只开面板，不滚动也不高亮任何条目", async () => {
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    expect(scrollSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("citation-panel").getAttribute("data-active")).toBe("");
    expect(document.querySelectorAll('article[data-active="true"]')).toHaveLength(0);
  });

  it("面板里的条目数与引用总数一致，编号连续不缺号（含无权查看那条）", async () => {
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("show-all-sources"));
    await waitFor(() => expect(screen.getByTestId("citation-panel")).toBeInTheDocument());

    expect(THREAD.citations.length).toBe(4);
    expect(screen.getByTestId("citation-panel").getAttribute("data-total")).toBe("4");
    for (const refNo of [1, 2, 3, 4]) {
      expect(screen.getByTestId("source-" + refNo)).toBeInTheDocument();
    }
  });
});
