import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AssistantChatPage } from "./pages/workbench/assistant/chat/AssistantChatPage";
import { KbArticlePage } from "./pages/workbench/kb/article/KbArticlePage";

export const CHAT_ROUTE = "/workbench/assistant/chat";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={CHAT_ROUTE} element={<AssistantChatPage />} />
        <Route path="/workbench/kb/article/:articleId" element={<KbArticlePage />} />
        <Route path="*" element={<Navigate to={CHAT_ROUTE} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
