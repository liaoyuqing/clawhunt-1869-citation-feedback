import type { FeedbackReason, FeedbackRating, FeedbackSubmission } from "../types/citation";

export interface FeedbackResponseBody {
  message_id: string;
  user_id: string;
  rating: FeedbackRating;
  reason: FeedbackReason | null;
  note: string | null;
  created: boolean;
  priority: string;
  escalated: boolean;
  audit_queued: boolean;
  updated_at: string;
}

export interface FeedbackApiOptions {
  baseUrl?: string;
  fetcher?: typeof fetch;
}

export class FeedbackError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "FeedbackError";
    this.status = status;
  }
}

/** Message identifiers are slugs; anything else is refused before it reaches the URL. */
export function pathSegment(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) {
    throw new FeedbackError("消息标识不合法", 400);
  }
  return value;
}

export async function submitFeedback(
  submission: FeedbackSubmission,
  options: FeedbackApiOptions = {},
): Promise<FeedbackResponseBody> {
  const fetcher = options.fetcher ?? fetch;
  const base = options.baseUrl ?? "";
  const url = base + "/api/assistant/messages/" + pathSegment(submission.messageId) + "/feedback";

  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-User-Role": "staff" },
      body: JSON.stringify({
        user_id: submission.userId,
        rating: submission.rating,
        reason: submission.reason,
        note: submission.note,
      }),
    });
  } catch (error) {
    throw new FeedbackError("提交失败，请重试", 0);
  }

  if (!response.ok) {
    let detail = "提交失败，请重试";
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // keep the default message: the body was not JSON
    }
    throw new FeedbackError(detail, response.status);
  }

  return (await response.json()) as FeedbackResponseBody;
}
