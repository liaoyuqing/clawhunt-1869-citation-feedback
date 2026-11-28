import { useParams } from "react-router-dom";

export function KbArticlePage() {
  const params = useParams<{ articleId: string }>();
  return (
    <main className="kb-article-page" data-testid="kb-article-page">
      <h2>知识库条目</h2>
      <p data-testid="kb-article-id">{params.articleId}</p>
      <p className="kb-article-page__note">
        本页是知识库条目详情的外部入口，条目正文由知识库模块提供。
      </p>
    </main>
  );
}
