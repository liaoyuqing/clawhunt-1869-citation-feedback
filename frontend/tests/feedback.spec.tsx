import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { confirmButton, confirmDisabled, jsonResponse, renderChat, stubFetch } from "./helpers";

const OK_BODY = (rating: string, reason: string | null) => ({
  message_id: "msg-0001",
  user_id: "user-1001",
  rating,
  reason,
  note: null,
  created: false,
  priority: reason === "越权内容" ? "high" : "normal",
  escalated: reason === "越权内容",
  audit_queued: reason === "越权内容",
  updated_at: "2026-11-28T02:00:00+00:00",
});

describe("点赞与点踩", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
  });

  it("点赞后按钮进入已选态，并提交 up", async () => {
    const calls = stubFetch(async () => jsonResponse(OK_BODY("up", null)));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-up"));

    await waitFor(() => expect(screen.getByTestId("feedback-up").getAttribute("data-selected")).toBe("true"));
    expect(screen.getByTestId("feedback-down").getAttribute("data-selected")).toBe("false");
    expect(screen.getByTestId("feedback-up").getAttribute("aria-pressed")).toBe("true");
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ rating: "up", reason: null });
  });

  it("点踩必须先选原因，未选时提交按钮禁用", async () => {
    const calls = stubFetch(async () => jsonResponse(OK_BODY("down", "答非所问")));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-down"));
    await waitFor(() => expect(screen.getByTestId("reason-dialog")).toBeInTheDocument());

    expect(confirmDisabled()).toBe(true);
    expect(calls).toHaveLength(0);

    await user.click(screen.getByTestId("reason-答非所问"));
    await user.click(confirmButton());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ rating: "down", reason: "答非所问" });
  });

  it("原因选项正好是需求里的五个", async () => {
    stubFetch(async () => jsonResponse(OK_BODY("down", "其他")));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-down"));
    await waitFor(() => expect(screen.getByTestId("reason-dialog")).toBeInTheDocument());

    const labels = ["答非所问", "引用错误", "内容过时", "越权内容", "其他"];
    for (const label of labels) {
      expect(screen.getByTestId("reason-" + label)).toBeInTheDocument();
    }
    expect(screen.getByTestId("reason-dialog").querySelectorAll("input[type=radio]")).toHaveLength(5);
  });

  it("补充说明 200 字可以提交，计数器显示 200 / 200", async () => {
    const calls = stubFetch(async () => jsonResponse(OK_BODY("down", "其他")));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-down"));
    await waitFor(() => expect(screen.getByTestId("reason-dialog")).toBeInTheDocument());
    await user.click(screen.getByTestId("reason-其他"));
    await user.type(screen.getByTestId("feedback-note"), "补".repeat(200));

    expect(screen.getByTestId("note-counter").textContent).toBe("200 / 200");
    expect(screen.getByTestId("note-counter").getAttribute("data-over-limit")).toBe("false");
    await user.click(confirmButton());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect((calls[0].body as { note: string }).note).toHaveLength(200);
  });

  it("补充说明 201 字禁止提交并给出提示", async () => {
    const calls = stubFetch(async () => jsonResponse(OK_BODY("down", "其他")));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-down"));
    await waitFor(() => expect(screen.getByTestId("reason-dialog")).toBeInTheDocument());
    await user.click(screen.getByTestId("reason-其他"));
    await user.type(screen.getByTestId("feedback-note"), "补".repeat(201));

    expect(screen.getByTestId("note-counter").textContent).toBe("201 / 200");
    expect(screen.getByTestId("note-counter").getAttribute("data-over-limit")).toBe("true");
    expect(screen.getByTestId("note-warning").textContent).toContain("最多 200 字");
    expect(confirmDisabled()).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("提交失败时按钮回到未选中态并提示重试，不假装成功", async () => {
    stubFetch(async () => jsonResponse({ detail: "boom" }, 500));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-up"));

    await waitFor(() => expect(screen.getByTestId("feedback-error")).toBeInTheDocument());
    expect(screen.getByTestId("feedback-error").textContent).toBe("提交失败，请重试");
    expect(screen.getByTestId("feedback-up").getAttribute("data-selected")).toBe("false");
    expect(screen.queryByTestId("feedback-state")).toBeNull();
  });

  it("提交越权内容后已选态带上原因，供用户回看", async () => {
    stubFetch(async () => jsonResponse(OK_BODY("down", "越权内容")));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-down"));
    await waitFor(() => expect(screen.getByTestId("reason-dialog")).toBeInTheDocument());
    await user.click(screen.getByTestId("reason-越权内容"));
    await user.click(confirmButton());

    await waitFor(() => expect(screen.getByTestId("feedback-state")).toBeInTheDocument());
    expect(screen.getByTestId("feedback-state").textContent).toContain("越权内容");
    expect(screen.getByTestId("feedback-down").getAttribute("data-selected")).toBe("true");
  });

  it("请求路径是 /api/assistant/messages/{id}/feedback", async () => {
    const calls = stubFetch(async () => jsonResponse(OK_BODY("up", null)));
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByTestId("feedback-up"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].url).toBe("/api/assistant/messages/msg-0001/feedback");
  });
});

describe("反馈状态保持", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("先点赞再点踩，最终选中态只有点踩一个", async () => {
    let rating = "up";
    stubFetch(async () => jsonResponse(OK_BODY(rating, rating === "down" ? "引用错误" : null)));
    const user = userEvent.setup();
    renderChat();

    await user.click(screen.getByTestId("feedback-up"));
    await waitFor(() => expect(screen.getByTestId("feedback-up").getAttribute("data-selected")).toBe("true"));

    rating = "down";
    await user.click(screen.getByTestId("feedback-down"));
    await waitFor(() => expect(screen.getByTestId("reason-dialog")).toBeInTheDocument());
    await user.click(screen.getByTestId("reason-引用错误"));
    await user.click(confirmButton());

    await waitFor(() => expect(screen.getByTestId("feedback-down").getAttribute("data-selected")).toBe("true"));
    expect(screen.getByTestId("feedback-up").getAttribute("data-selected")).toBe("false");
    expect(document.querySelectorAll('[data-selected="true"]')).toHaveLength(1);
  });
});
