import { useEffect, useRef, useState } from "react";
import { noteStatementShared } from "../lib/review";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";
import { saveViaViewer } from "../lib/saveFile";
import { shareNativeFile } from "../lib/shareFile";
import WheelDate, { stampText, todayIso } from "./WheelDate";
import { createStatementPdf, type StatementInput, type StatementPdf } from "../lib/statement";

/** Saatlerin yazılıp yazılmayacağı hatırlanır; alt not hatırlanmaz (bir müşteriye yazılan not başkasına gitmesin) */
const TIME_KEY = "hesabim:ekstre-saat";
const NOTE_MAX = 500;

function readShowTime(): boolean {
  try {
    return localStorage.getItem(TIME_KEY) !== "0";
  } catch {
    return true;
  }
}

/**
 * Cari hesap ekstresi PDF'i: oluşturulur, sayfa sayfa önizlenir; paylaşılabilir, açılabilir ya da indirilebilir.
 */
export default function StatementSheet({
  input,
  onClose,
}: {
  input: StatementInput;
  onClose: () => void;
}) {
  const [pdf, setPdf] = useState<StatementPdf | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Dönem seçimi: önce seçilir, sonra PDF üretilir
  const [mode, setMode] = useState<"all" | "from" | "between">("all");
  // Tarih ve saat "YYYY-MM-DDTHH:mm": başlangıç günün başı, bitiş günün sonu
  const [from, setFrom] = useState(() => `${todayIso()}T00:00`);
  const [to, setTo] = useState(() => `${todayIso()}T23:59`);
  // Aralıkta hangi alanın tekerleği açık
  const [editing, setEditing] = useState<"from" | "to">("from");
  const [range, setRange] = useState<{ from?: string; to?: string } | null>(null);

  const [showTime, setShowTime] = useState(readShowTime);
  const [footnote, setFootnote] = useState("");
  // Not yazılırken yalnızca yazı alanı görünür ve pencere yukarı çıkar: telefon klavyesi alanı kapatmaz
  const [writing, setWriting] = useState(false);
  const footnoteRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    if (writing) footnoteRef.current?.focus();
  }, [writing]);

  function changeShowTime(on: boolean) {
    haptic("light");
    setShowTime(on);
    try {
      localStorage.setItem(TIME_KEY, on ? "1" : "0");
    } catch {
      /* yazılamazsa yalnızca bu ekstrede geçerli */
    }
  }

  function doneWriting() {
    haptic("light");
    setFootnote((n) => n.trim());
    setWriting(false);
  }

  const rangeError = mode === "between" && from > to;
  const canBuild = mode === "all" || mode === "from" || (mode === "between" && !rangeError);

  useEffect(() => {
    if (!range) return;
    let revoke: string | null = null;
    let cancelled = false;
    setPdf(null);
    setUrl(null);
    setFailed(false);
    createStatementPdf({ ...input, range, showTime, footnote })
      .then((result) => {
        if (cancelled) return;
        revoke = URL.createObjectURL(result.blob);
        setPdf(result);
        setUrl(revoke);
        haptic("success");
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  function build() {
    haptic("light");
    setNote(null);
    setRange(
      mode === "all"
        ? {}
        : mode === "from"
          ? { from }
          : { from, to },
    );
  }

  const file = pdf ? new File([pdf.blob], pdf.filename, { type: "application/pdf" }) : null;
  const canShareFile = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  /**
   * Paylaş / Kaydet: telefon uygulamasında yerel paylaşım penceresi. Tarayıcıda önce Claude'un dosya kaydetme penceresi,
   * olmazsa tarayıcının paylaşımı, o da olmazsa indirme bağlantısı.
   */
  async function share() {
    if (!file || !pdf || !url) return;
    haptic("light");
    const native = await shareNativeFile(pdf.filename, pdf.blob, input.party.name);
    if (native === "shared") noteStatementShared();
    if (native !== "unavailable") return;
    const viewer = await saveViaViewer(pdf.filename, pdf.blob);
    if (viewer !== "unavailable") return;
    if (canShareFile) {
      try {
        await navigator.share({ files: [file], title: input.party.name });
        noteStatementShared();
        return;
      } catch (error) {
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = pdf.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setNote(t("İndirme başlatıldı. Başlamazsa PDF'i açıp oradan kaydedin."));
  }

  function open() {
    if (!url) return;
    haptic("light");
    const w = window.open(url, "_blank");
    if (!w) setNote(t("PDF bu pencerede açılamadı; Paylaş / Kaydet'i deneyin."));
  }

  return (
    <div className={`action-backdrop ${writing ? "is-high" : ""}`} data-keep-keypad onClick={writing ? doneWriting : onClose}>
      <div
        className={`action-sheet statement-sheet ${writing ? "is-centered" : ""}`}
        role="dialog"
        aria-label={t("Cari hesap ekstresi")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="action-handle" aria-hidden="true" />
        {!writing && (
          <>
            <h2 className="sheet-title">{t("Cari hesap ekstresi")}</h2>
            <p className="sheet-note">{input.party.name}</p>
          </>
        )}

        {writing && (
          <div className="field statement-note">
            <label htmlFor="statement-note">{t("Alt not")}</label>
            <textarea
              id="statement-note"
              ref={footnoteRef}
              rows={3}
              maxLength={NOTE_MAX}
              value={footnote}
              placeholder={t("Örn. Fiyatlarımıza KDV dahildir.")}
              onChange={(e) => setFootnote(e.target.value)}
            />
            <button className="primary-btn" type="button" onClick={doneWriting}>{t("Tamam")}</button>
          </div>
        )}

        {!range && !writing && (
          <>
            <div className="statement-modes" role="radiogroup" aria-label={t("Dönem")}>
              {(
                [
                  ["all", t("Tüm hareketler")],
                  ["from", t("Belirli bir tarihten itibaren")],
                  ["between", t("Tarih aralığı")],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  className={`statement-mode ${mode === value ? "is-active" : ""}`}
                  aria-checked={mode === value}
                  onClick={() => {
                    haptic("light");
                    setMode(value);
                    setEditing("from");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode !== "all" && (
              <div className="stamp-block">
                <div className="stamp-fields">
                  {(mode === "from" ? (["from"] as const) : (["from", "to"] as const)).map((which) => {
                    const active = mode === "from" || editing === which;
                    return (
                      <button
                        key={which}
                        type="button"
                        className={`stamp-field ${active ? "is-active" : ""} ${which === "to" && rangeError ? "is-error" : ""}`}
                        aria-expanded={active}
                        onClick={() => {
                          haptic("light");
                          setEditing(which);
                        }}
                      >
                        <span className="stamp-label">{which === "from" ? t("Başlangıç") : t("Bitiş")}</span>
                        <span className="stamp-value">{stampText(which === "from" ? from : to)}</span>
                      </button>
                    );
                  })}
                </div>
                {mode === "from" || editing === "from" ? (
                  <WheelDate key="from" value={from} onChange={setFrom} />
                ) : (
                  <WheelDate key="to" value={to} onChange={setTo} />
                )}
                {rangeError && (
                  <p className="form-error" role="alert">{t("Bitiş tarihi başlangıçtan önce olamaz.")}</p>
                )}
              </div>
            )}
            <div className="statement-options">
              <label className="recur-toggle">
                <span>
                  <strong>{t("Ekstrede saat görünsün")}</strong>
                </span>
                <input
                  className="switch"
                  type="checkbox"
                  role="switch"
                  data-track="ekstre-saat"
                  checked={showTime}
                  onChange={(e) => changeShowTime(e.target.checked)}
                />
              </label>
              <button
                type="button"
                className="statement-note-btn"
                data-track="ekstre-not"
                onClick={() => {
                  haptic("light");
                  setWriting(true);
                }}
              >
                <strong>{footnote ? t("Alt not") : t("Alt not ekle")}</strong>
                <small className={footnote ? "is-note" : ""}>{footnote || t("PDF'in en altında yazar")}</small>
              </button>
            </div>
            <button className="primary-btn" type="button" disabled={!canBuild} onClick={build}>
              {t("PDF'i oluştur")}
            </button>
          </>
        )}

        {range && !pdf && !failed && <p className="sheet-note">{t("PDF hazırlanıyor…")}</p>}
        {failed && <p className="form-error" role="alert">{t("PDF oluşturulamadı.")}</p>}

        {pdf && (
          <>
            <div className="statement-preview">
              {pdf.previews.map((src, i) => (
                <img key={i} src={src} alt={t("Sayfa {n} / {total}", { n: i + 1, total: pdf.previews.length })} />
              ))}
            </div>
            <button className="primary-btn" type="button" onClick={share}>
              {t("Paylaş / Kaydet")}
            </button>
            <button className="action-btn" type="button" onClick={open}>{t("PDF'i aç")}</button>
            <button className="action-btn" type="button" onClick={() => { setRange(null); setPdf(null); setUrl(null); }}>
              {t("Dönemi değiştir")}
            </button>
            {note && <p className="field-hint" role="status">{note}</p>}
          </>
        )}
        {!writing && (
          <button className="action-btn is-cancel" type="button" onClick={onClose}>
            {t("Kapat")}
          </button>
        )}
      </div>
    </div>
  );
}
