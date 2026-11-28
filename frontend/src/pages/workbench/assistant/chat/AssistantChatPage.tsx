import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnswerBlock } from "../../../../components/AnswerBlock";
import { CitationPanel } from "../../../../components/CitationPanel";
import { FeedbackBar } from "../../../../components/FeedbackBar";
import { HIGHLIGHT_MS, focusCitation } from "../../../../utils/citation-scroll";
import type { ScrollStep } from "../../../../utils/citation-scroll";
import { submitFeedback } from "../../../../services/feedback";
import type { FeedbackReason, FeedbackState } from "../../../../types/citation";
import mockThread from "../../../../services/mock/citations.json";

export const KB_ARTICLE_PREFIX = "/workbench/kb/article/";

type Counter = { open: number; frame: number; scroll: number; highlight: number };

export function AssistantChatPage() {
  const navigate = useNavigate();
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeRefNo, setActiveRefNo] = useState<number | null>(null);
  const [missingRefNo, setMissingRefNo] = useState<number | null>(null);
  const [steps, setSteps] = useState<ScrollStep[]>([]);
  const [feedback, setFeedback] = useState<FeedbackState>({
    messageId: mockThread.messageId,
    rating: null,
    reason: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const cards = useRef(new Map<number, HTMLElement>());
  const highlightTimer = useRef<number | null>(null);

  const citations = useMemo(() => mockThread.citations, []);

  const registerCard = useCallback((refNo: number, node: HTMLElement | null) => {
    if (node === null) {
      if (refNo >= 0) cards.current.delete(refNo);
      return;
    }
    cards.current.set(refNo, node);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    };
  }, []);

  const record = useCallback((step: ScrollStep) => {
    setSteps((previous) => [...previous, step]);
  }, []);

  /**
   * The panel must be in the DOM before the frame is awaited, otherwise the frame
   * arrives while the list still has no layout and the query finds nothing. Rendering
   * synchronously here is what makes "open, then wait, then scroll" true rather than
   * merely hopeful.
   */
  const openPanelNow = useCallback(() => {
    flushSync(() => setPanelOpen(true));
  }, []);

  const pickRef = useCallback(
    (refNo: number) => {
      setSteps([]);
      focusCitation(refNo, {
        open: openPanelNow,
        nextFrame: (callback) => {
          if (typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(() => callback());
          } else {
            window.setTimeout(callback, 0);
          }
        },
        findCard: (value) => cards.current.get(value) ?? null,
        scroll: (node) => node.scrollIntoView({ block: "nearest" }),
        highlight: (value) => {
          setActiveRefNo(value);
          setMissingRefNo(null);
          if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
          highlightTimer.current = window.setTimeout(() => setActiveRefNo(null), HIGHLIGHT_MS);
        },
        onMissing: (value) => {
          setActiveRefNo(null);
          setMissingRefNo(value);
        },
        record,
      });
    },
    [openPanelNow, record],
  );

  const showAll = useCallback(() => {
    setSteps([]);
    setActiveRefNo(null);
    setMissingRefNo(null);
    setPanelOpen(true);
  }, []);

  const openArticle = useCallback(
    (articleId: string) => {
      navigate(KB_ARTICLE_PREFIX + articleId);
    },
    [navigate],
  );

  const counters: Counter = useMemo(() => {
    const result: Counter = { open: 0, frame: 0, scroll: 0, highlight: 0 };
    for (const step of steps) result[step] += 1;
    return result;
  }, [steps]);

  const onUp = useCallback(async () => {
    setSubmitting(true);
    setErrorText(null);
    try {
      const body = await submitFeedback({
        messageId: mockThread.messageId,
        userId: "user-1001",
        rating: "up",
        reason: null,
        note: null,
      });
      setFeedback({ messageId: mockThread.messageId, rating: body.rating, reason: body.reason });
    } catch (error) {
      setErrorText("提交失败，请重试");
      setFeedback({ messageId: mockThread.messageId, rating: null, reason: null });
    } finally {
      setSubmitting(false);
    }
  }, []);

  const onDown = useCallback(async (reason: FeedbackReason, note: string | null) => {
    setSubmitting(true);
    setErrorText(null);
    try {
      const body = await submitFeedback({
        messageId: mockThread.messageId,
        userId: "user-1001",
        rating: "down",
        reason,
        note,
      });
      setFeedback({ messageId: mockThread.messageId, rating: body.rating, reason: body.reason });
    } catch (error) {
      setErrorText("提交失败，请重试");
      setFeedback({ messageId: mockThread.messageId, rating: null, reason: null });
    } finally {
      setSubmitting(false);
    }
  }, []);

  return (
    <main
      className="assistant-page"
      data-testid="assistant-page"
      data-panel-open={panelOpen ? "true" : "false"}
      data-steps={steps.join(",")}
      data-scroll-calls={counters.scroll}
      data-active={activeRefNo === null ? "" : String(activeRefNo)}
      data-missing={missingRefNo === null ? "" : String(missingRefNo)}
    >
      <header className="assistant-page__head">
        <h2>员工 AI 助手</h2>
        <p className="assistant-page__hint">回答中的数字上标可查看引用来源</p>
      </header>

      <section className="assistant-page__thread">
        <div className="question-bubble" data-testid="question-bubble">
          {mockThread.question}
        </div>

        <AnswerBlock
          text={mockThread.answer}
          citationCount={citations.length}
          onPickRef={pickRef}
          onShowAll={showAll}
        >
          <FeedbackBar
            messageId={mockThread.messageId}
            rating={feedback.rating}
            reason={feedback.reason}
            submitting={submitting}
            errorText={errorText}
            onSubmitUp={onUp}
            onSubmitDown={onDown}
          />
        </AnswerBlock>

        {missingRefNo !== null ? (
          <p className="missing-hint" data-testid="missing-hint">
            该引用已失效
          </p>
        ) : null}
      </section>

      <CitationPanel
        open={panelOpen}
        messageId={mockThread.messageId}
        question={mockThread.question}
        citations={citations}
        activeRefNo={activeRefNo}
        onClose={() => setPanelOpen(false)}
        onOpenArticle={openArticle}
        registerCard={registerCard}
      />
    </main>
  );
}
