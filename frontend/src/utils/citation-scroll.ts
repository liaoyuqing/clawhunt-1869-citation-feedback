/**
 * Locate a citation card after the panel opens.
 *
 * The panel is often mounted by the very click that asks for the scroll, so the list
 * has no layout yet, and a drawer that animates in mounts its content a few frames
 * after `visible` becomes true. Calling scrollIntoView in the same tick scrolls to the
 * top; calling it exactly one frame later can still be too early. The order is fixed
 * (open, wait, query, scroll, highlight) and the wait is bounded: keep asking for the
 * next frame until the card exists, then scroll once. A card that never appears is
 * reported as a missing citation instead of silently leaving the panel scrolled to the
 * top.
 */
export type ScrollStep = "open" | "frame" | "scroll" | "highlight";

export const MAX_FRAMES = 40;
export const HIGHLIGHT_MS = 2000;

export interface ScrollDeps {
  open: () => void;
  nextFrame: (callback: () => void) => void;
  findCard: (refNo: number) => HTMLElement | null;
  scroll: (node: HTMLElement) => void;
  highlight: (refNo: number) => void;
  onMissing: (refNo: number) => void;
  record: (step: ScrollStep, detail?: number) => void;
}

export function focusCitation(refNo: number, deps: ScrollDeps): void {
  deps.open();
  deps.record("open", refNo);

  let attempt = 0;
  const waitForCard = () => {
    deps.nextFrame(() => {
      attempt += 1;
      if (attempt === 1) deps.record("frame", refNo);
      const card = deps.findCard(refNo);
      if (!card) {
        if (attempt >= MAX_FRAMES) {
          deps.onMissing(refNo);
          return;
        }
        waitForCard();
        return;
      }
      deps.scroll(card);
      deps.record("scroll", refNo);
      deps.highlight(refNo);
      deps.record("highlight", refNo);
    });
  };
  waitForCard();
}
