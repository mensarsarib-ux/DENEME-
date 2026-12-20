import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../lib/i18n";
import { haptic } from "../lib/haptics";

/**
 * "Neden vazgeçtiniz?" penceresi: Apple / Google ödeme penceresinde vazgeçen kişiye bir kez sorulur.
 * Hazır "sonra" seçeneği bilerek yoktur: kolay bahane olup sonucu yanıltır. "Fiyat yüksek geldi" seçeneği
 * vardır: olmadığında fiyatı pahalı bulan kişi "Önce denemek istiyorum"u seçiyor, bu da yanlışlıkla deneme
 * talebi gibi okunuyordu. Soru zorunlu değildir (✕ ile kapanır). Hazır seçeneklerin sırası her açılışta
 * karışır, "Diğer" hep en alttadır.
 */
export type WhyReason = "denemek" | "odeme_yontemi" | "yanlislikla" | "fiyat" | "diger";

const OPTIONS: { id: Exclude<WhyReason, "diger">; label: string }[] = [
  { id: "denemek", label: "Önce denemek istiyorum" },
  { id: "odeme_yontemi", label: "Ödeme yöntemim yok (kart vb.)" },
  { id: "fiyat", label: "Fiyat yüksek geldi" },
  { id: "yanlislikla", label: "Yanlışlıkla bastım" },
];

export default function WhySheet({
  onAnswer,
  onClose,
}: {
  onAnswer: (reason: WhyReason, note?: string) => void;
  onClose: () => void;
}) {
  // Sıra pencere açıkken sabit kalır; her yeni açılışta yeniden karışır
  const order = useMemo(() => {
    const list = [...OPTIONS];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }, []);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState("");
  const noteRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (writing) noteRef.current?.focus();
  }, [writing]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = () => {
    const text = note.trim().slice(0, 500);
    if (!text) return;
    haptic("light");
    onAnswer("diger", text);
  };

  return (
    // "Diğer"e yazarken pencere ekranın üst kısmına çıkar: telefon klavyesi yazı alanını kapatmaz
    <div className={`action-backdrop why-backdrop ${writing ? "is-high" : ""}`} onClick={onClose}>
      <div
        className={`action-sheet why-sheet ${writing ? "is-centered" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="why-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="why-head">
          <h2 id="why-title" className="sheet-title">
            {t("Neden vazgeçtiniz?")}
          </h2>
          <button type="button" className="why-close" aria-label={t("Kapat")} onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <p className="sheet-note">{t("Cevabınız uygulamayı geliştirmemize yardım eder.")}</p>
        {!writing ? (
          <>
            {order.map((o) => (
              <button
                key={o.id}
                type="button"
                className="action-btn why-option"
                data-track={`neden-${o.id}`}
                onClick={() => {
                  haptic("light");
                  onAnswer(o.id);
                }}
              >
                {t(o.label)}
              </button>
            ))}
            <button type="button" className="action-btn why-option" data-track="neden-diger" onClick={() => setWriting(true)}>
              {t("Diğer")}
            </button>
          </>
        ) : (
          <div className="field why-note">
            <textarea
              ref={noteRef}
              rows={3}
              maxLength={500}
              value={note}
              placeholder={t("Kısaca yazın…")}
              onChange={(e) => setNote(e.target.value)}
            />
            <button type="button" className="why-send" disabled={!note.trim()} onClick={send}>
              {t("Gönder")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
