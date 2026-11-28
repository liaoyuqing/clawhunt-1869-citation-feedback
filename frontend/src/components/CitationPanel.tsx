import { useEffect, useRef } from "react";
import { Drawer } from "tdesign-react";
import { CitationItem } from "./CitationItem";
import type { CitationSource } from "../types/citation";

export interface CitationPanelProps {
  open: boolean;
  messageId: string;
  question: string;
  citations: CitationSource[];
  activeRefNo: number | null;
  onClose: () => void;
  onOpenArticle: (articleId: string) => void;
  registerCard: (refNo: number, node: HTMLElement | null) => void;
}

export function CitationPanel(props: CitationPanelProps) {
  const { open, citations, activeRefNo } = props;
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) props.registerCard(-1, null);
  }, [open, props]);

  if (!open) return null;

  return (
    <Drawer
      visible={open}
      placement="right"
      size="480px"
      header={"引用来源（" + citations.length + "）"}
      footer={null}
      onClose={props.onClose}
    >
      <div
        className="citation-panel"
        data-testid="citation-panel"
        data-message-id={props.messageId}
        data-total={citations.length}
        data-active={activeRefNo === null ? "" : String(activeRefNo)}
        ref={bodyRef}
      >
        {citations.map((citation) => (
          <div
            key={citation.refNo}
            data-card-for={citation.refNo}
            ref={(node) => props.registerCard(citation.refNo, node)}
          >
            <CitationItem
              citation={citation}
              question={props.question}
              active={activeRefNo === citation.refNo}
              onOpenArticle={props.onOpenArticle}
            />
          </div>
        ))}
      </div>
    </Drawer>
  );
}
