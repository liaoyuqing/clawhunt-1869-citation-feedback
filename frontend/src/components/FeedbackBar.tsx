import { useEffect, useState } from "react";
import { Dialog, Textarea } from "tdesign-react";
import { FEEDBACK_REASONS, NOTE_MAX_CHARS } from "../types/citation";
import type { FeedbackRating, FeedbackReason } from "../types/citation";

export interface FeedbackBarProps {
  messageId: string;
  rating: FeedbackRating | null;
  reason: FeedbackReason | null;
  submitting: boolean;
  errorText: string | null;
  onSubmitUp: () => void;
  onSubmitDown: (reason: FeedbackReason, note: string | null) => void;
}

export function FeedbackBar(props: FeedbackBarProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [picked, setPicked] = useState<FeedbackReason | null>(props.reason);
  const [note, setNote] = useState("");

  useEffect(() => {
    setPicked(props.reason);
  }, [props.reason]);

  const noteLength = Array.from(note).length;
  const noteTooLong = noteLength > NOTE_MAX_CHARS;
  const canSubmit = picked !== null && !noteTooLong && !props.submitting;

  useEffect(() => {
    if (!dialogOpen) {
      setNote("");
      setPicked(props.reason);
    }
  }, [dialogOpen, props.reason]);

  return (
    <div className="feedback-bar" data-testid="feedback-bar" data-message-id={props.messageId}>
      <button
        type="button"
        className={"feedback-button" + (props.rating === "up" ? " feedback-button--active" : "")}
        data-testid="feedback-up"
        data-selected={props.rating === "up" ? "true" : "false"}
        aria-pressed={props.rating === "up"}
        onClick={props.onSubmitUp}
      >
        有帮助
      </button>
      <button
        type="button"
        className={"feedback-button" + (props.rating === "down" ? " feedback-button--active" : "")}
        data-testid="feedback-down"
        data-selected={props.rating === "down" ? "true" : "false"}
        aria-pressed={props.rating === "down"}
        onClick={() => setDialogOpen(true)}
      >
        没帮助
      </button>

      {props.rating !== null ? (
        <span className="feedback-bar__state" data-testid="feedback-state">
          已反馈：{props.rating === "up" ? "有帮助" : "没帮助"}
          {props.reason ? " · " + props.reason : ""}
        </span>
      ) : null}

      {props.errorText ? (
        <span className="feedback-bar__error" data-testid="feedback-error" role="alert">
          {props.errorText}
        </span>
      ) : null}

      <Dialog
        visible={dialogOpen}
        header="这条回答哪里不好？"
        confirmBtn={{ content: "提交", disabled: !canSubmit }}
        cancelBtn="取消"
        onConfirm={() => {
          if (!picked) return;
          props.onSubmitDown(picked, note.trim() ? note : null);
          setDialogOpen(false);
        }}
        onClose={() => setDialogOpen(false)}
      >
        <div data-testid="reason-dialog">
          <div className="reason-list" role="radiogroup" aria-label="反馈原因">
            {FEEDBACK_REASONS.map((reason) => (
              <label key={reason} className="reason-option">
                <input
                  type="radio"
                  name="feedback-reason"
                  value={reason}
                  data-testid={"reason-" + reason}
                  checked={picked === reason}
                  onChange={() => setPicked(reason)}
                />
                <span>{reason}</span>
              </label>
            ))}
          </div>

          <label className="note-field">
            <span className="note-field__label">补充说明（可不填，最多 200 字）</span>
            <Textarea
              data-testid="feedback-note"
              value={note}
              maxlength={NOTE_MAX_CHARS + 1}
              onChange={(value) => setNote(String(value))}
            />
          </label>
          <p
            className={"note-counter" + (noteTooLong ? " note-counter--over" : "")}
            data-testid="note-counter"
            data-over-limit={noteTooLong ? "true" : "false"}
          >
            {noteLength} / {NOTE_MAX_CHARS}
          </p>
          {noteTooLong ? (
            <p className="note-warning" data-testid="note-warning">
              补充说明最多 200 字，请删减后再提交。
            </p>
          ) : null}
        </div>
      </Dialog>
    </div>
  );
}
