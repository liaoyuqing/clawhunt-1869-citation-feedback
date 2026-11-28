import { parseCitationMarks } from "../utils/citation";

export interface AnswerBlockProps {
  text: string;
  onPickRef: (refNo: number) => void;
  onShowAll: () => void;
  citationCount: number;
  children?: React.ReactNode;
}

export function AnswerBlock(props: AnswerBlockProps) {
  const segments = parseCitationMarks(props.text);

  return (
    <div className="answer-block" data-testid="answer-block">
      <p className="answer-block__body" data-testid="answer-body">
        {segments.map((segment, index) => {
          if (segment.kind === "text") {
            return <span key={index}>{segment.text}</span>;
          }
          return (
            <span key={index} className="answer-block__marks">
              {segment.refNos.map((refNo, inner) => (
                <button
                  key={inner}
                  type="button"
                  className="citation-mark"
                  data-testid={"citation-mark-" + refNo}
                  data-ref-no={refNo}
                  aria-label={"查看第 " + refNo + " 条引用来源"}
                  onClick={() => props.onPickRef(refNo)}
                >
                  {refNo === segment.refNos[0] ? "[" : ","}
                  {refNo}
                  {inner === segment.refNos.length - 1 ? "]" : ""}
                </button>
              ))}
            </span>
          );
        })}
      </p>

      <div className="answer-block__footer">
        <button
          type="button"
          className="link-button"
          data-testid="show-all-sources"
          onClick={props.onShowAll}
        >
          查看全部来源（{props.citationCount}）
        </button>
        {props.children}
      </div>
    </div>
  );
}
