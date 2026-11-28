import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AssistantChatPage } from "../src/pages/workbench/assistant/chat/AssistantChatPage";
import { KbArticlePage } from "../src/pages/workbench/kb/article/KbArticlePage";
import mockThread from "../src/services/mock/citations.json";

export const THREAD = mockThread;

export function renderChat() {
  return render(
    <MemoryRouter initialEntries={["/workbench/assistant/chat"]}>
      <Routes>
        <Route path="/workbench/assistant/chat" element={<AssistantChatPage />} />
        <Route path="/workbench/kb/article/:articleId" element={<KbArticlePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** The page root lives in the render container, not in the drawer portal. */
export function pageNode(): HTMLElement {
  const node = document.querySelector('[data-testid="assistant-page"]');
  if (!node) throw new Error("assistant page not rendered");
  return node as HTMLElement;
}

export function panelNode(): HTMLElement {
  const node = document.querySelector('[data-testid="citation-panel"]');
  if (!node) throw new Error("citation panel not rendered");
  return node as HTMLElement;
}

/** TDesign renders the confirm control as a div (not a button) while it is disabled. */
export function confirmButton(): HTMLElement {
  const node = document.querySelector(".t-dialog__confirm");
  if (!node) throw new Error("confirm control not rendered");
  return node as HTMLElement;
}

export function confirmDisabled(): boolean {
  return confirmButton().className.includes("t-is-disabled");
}

export function stubFetch(handler: (url: string, init: RequestInit) => Promise<Response>) {
  const calls: { url: string; body: unknown }[] = [];
  const stub = async (url: string, init: RequestInit) => {
    calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
    return handler(url, init);
  };
  globalThis.fetch = stub as unknown as typeof fetch;
  return calls;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
