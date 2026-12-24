import { useEffect, type ReactNode } from "react";
import { haptic } from "../lib/haptics";

/**
 * Tek amaçlı küçük bilgi penceresi: simge, başlık, açıklama, bir ana düğme ve isteğe bağlı ikinci düğme.
 * Bildirim izni sorusu ve uygulama içi duyuru bu pencereyle gösterilir.
 */
export default function NoticeSheet({
  icon,
  title,
  body,
  primary,
  secondary,
  onPrimary,
  onSecondary,
  track,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  primary: string;
  secondary?: string;
  onPrimary: () => void;
  /** Boş alana dokunma ve Esc de bunu çağırır; verilmezse ana düğme çağrılır */
  onSecondary?: () => void;
  /** Dokunma ölçümünde düğme adlarının öneki */
  track: string;
}) {
  const dismiss = onSecondary ?? onPrimary;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dismiss]);

  return (
    <div className="action-backdrop notice-backdrop" onClick={dismiss}>
      <div
        className="action-sheet notice-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notice-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="notice-icon" aria-hidden="true">
          {icon}
        </div>
        <h2 id="notice-title" className="sheet-title notice-title">
          {title}
        </h2>
        <p className="sheet-note notice-body">{body}</p>
        <button
          type="button"
          className="primary-btn notice-primary"
          data-track={`${track}-evet`}
          onClick={() => {
            haptic("light");
            onPrimary();
          }}
        >
          {primary}
        </button>
        {secondary && onSecondary && (
          <button type="button" className="notice-secondary" data-track={`${track}-sonra`} onClick={onSecondary}>
            {secondary}
          </button>
        )}
      </div>
    </div>
  );
}

export const BellIcon = (
  <svg viewBox="0 0 24 24">
    <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9zM10 19.5a2.2 2.2 0 0 0 4 0" />
  </svg>
);
export const SparkIcon = (
  <svg viewBox="0 0 24 24">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
  </svg>
);
