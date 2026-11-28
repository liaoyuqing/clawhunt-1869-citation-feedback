export type FeedbackRating = "up" | "down";

export type FeedbackReason =
  | "答非所问"
  | "引用错误"
  | "内容过时"
  | "越权内容"
  | "其他";

export const FEEDBACK_REASONS: FeedbackReason[] = [
  "答非所问",
  "引用错误",
  "内容过时",
  "越权内容",
  "其他",
];

export const NOTE_MAX_CHARS = 200;

export interface CitationSource {
  refNo: number;
  articleId: string;
  title: string;
  category: string;
  version: number;
  updatedAt: string;
  hasNewer: boolean;
  newVersion: number | null;
  canView: boolean;
  snippet: string | null;
}

export interface CitationList {
  messageId: string;
  total: number;
  readable: number;
  masked: number;
  citations: CitationSource[];
}

export interface FeedbackSubmission {
  messageId: string;
  userId: string;
  rating: FeedbackRating;
  reason: FeedbackReason | null;
  note: string | null;
}

export interface FeedbackState {
  messageId: string;
  rating: FeedbackRating | null;
  reason: FeedbackReason | null;
}
