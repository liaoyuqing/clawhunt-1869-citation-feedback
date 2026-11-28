import { buildSpans, pickTerms, splitSnippet } from "../utils/highlight";
import type { CitationSource } from "../types/citation";

export interface CitationItemProps {
  citation: CitationSource;
  question: string;
  active: boolean;
  onOpenArticle: (articleId: string) => void;
}

export function CitationItem(props: CitationItemProps) {
  const { citation, question, active } = props;
  const spans = citation.canView && citation.snippet
    ? buildSpans(citation.snippet, pickTerms(question, citation.snippet))
    : [];
  const pieces = citation.snippet ? splitSnippet(citation.snippet, spans) : [];

  return (
    <article
      className={"citation-card" + (active ? " citation-card--active" : "")}
      data-testid={"source-" + citation.refNo}
      data-active={active ? "true" : "false"}
      data-ref-no={citation.refNo}
      data-visible={citation.canView ? "true" : "false"}
    >
      <header className="citation-card__head">
        <span className="citation-card__no" data-testid={"source-no-" + citation.refNo}>
          [{citation.refNo}]
        </span>
        <h4 className="citation-card__title">{citation.title}</h4>
      </header>

      <dl className="citation-card__meta">
        <div>
          <dt>所属分类</dt>
          <dd data-testid={"source-category-" + citation.refNo}>{citation.category}</dd>
        </div>
        <div>
          <dt>版本号</dt>
          <dd data-testid={"source-version-" + citation.refNo}>v{citation.version}</dd>
        </div>
        <div>
          <dt>更新时间</dt>
          <dd data-testid={"source-updated-" + citation.refNo}>{citation.updatedAt}</dd>
        </div>
      </dl>

      {citation.canView ? (
        <p className="citation-card__snippet" data-testid={"snippet-" + citation.refNo}>
          {pieces.map((piece, index) =>
            piece.highlighted ? (
              <mark key={index} data-testid={"snippet-mark-" + citation.refNo}>
                {piece.text}
              </mark>
            ) : (
              <span key={index}>{piece.text}</span>
            ),
          )}
        </p>
      ) : (
        <p className="citation-card__denied" data-testid={"denied-" + citation.refNo}>
          该内容已无权查看
        </p>
      )}

      {citation.hasNewer && citation.newVersion !== null ? (
        <p className="citation-card__newer" data-testid={"newer-" + citation.refNo}>
          <span>该条目已有新版本（v{citation.version} → v{citation.newVersion}）</span>
          <button
            type="button"
            className="link-button"
            data-testid={"newer-link-" + citation.refNo}
            onClick={() => props.onOpenArticle(citation.articleId)}
          >
            查看新版本 v{citation.newVersion}
          </button>
        </p>
      ) : null}

      {citation.canView ? (
        <button
          type="button"
          className="link-button citation-card__open"
          data-testid={"open-article-" + citation.refNo}
          onClick={() => props.onOpenArticle(citation.articleId)}
        >
          在知识库中打开
        </button>
      ) : null}
    </article>
  );
}
