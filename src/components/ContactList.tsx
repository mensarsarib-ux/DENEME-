import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../lib/i18n";
import { haptic } from "../lib/haptics";
import { ltrText } from "../lib/cloud";
import { findMatch, fold } from "../lib/search";
import { useKeyboardLift } from "../lib/useKeyboardLift";
import { openAppSettings, type ContactBook, type PickedContact } from "../lib/contacts";
import { Svg } from "./Icon";

/** Binlerce kişilik rehber akıcı kalsın diye satırlar parça parça eklenir */
const PAGE = 60;

const CHECK = "M5 12.5l4.5 4.5L19 7.5";

/** Yazılan numara: baştaki 0, 90, +90 ve 0090 atılır ki farklı yazılışlar da bulunsun */
const numberQuery = (q: string) => (/^[\d\s()+\-.]+$/.test(q) ? q.replace(/\D/g, "").replace(/^(00)?(90)?0?/, "") : "");

function Highlight({ text, query }: { text: string; query: string }) {
  const hit = findMatch(text, query);
  if (!hit) return <>{text}</>;
  return (
    <>
      {text.slice(0, hit[0])}
      <mark>{text.slice(hit[0], hit[1])}</mark>
      {text.slice(hit[1])}
    </>
  );
}

/**
 * iPhone rehberi: arama ve toplu seçim. Rehber telefondan çıkmaz, yalnızca işaretlenen kişiler eklenir.
 * Ücretsiz pakette kalan haktan fazlası işaretlenemez; fazlasına dokununca nedeni ve Premium yazar.
 */
export default function ContactList({
  title,
  book,
  room,
  listed,
  busy,
  limitText,
  onAdd,
  onLimit,
  onPlans,
  onSystemPicker,
  onClose,
}: {
  title: string;
  book: ContactBook;
  /** Sekmede kalan kayıt hakkı (Premium'da sonsuz) */
  room: number;
  /** Kişi bu sekmede zaten kayıtlı mı */
  listed: (c: PickedContact) => boolean;
  busy: boolean;
  /** Hak dolunca gösterilen neden, ör. "10 müşteri hakkınızı doldurdunuz. Sınırsız müşteri için Premium'a geçin." */
  limitText: string;
  onAdd: (chosen: PickedContact[]) => void;
  /** Hak dolduğu için bir kişi işaretlenemedi (ölçüm; liste açıkken bir kez) */
  onLimit: () => void;
  /** Premium sayfası; işaretlenemeyen kişi de verilir ki satın alınca eklensin. Verilmezse bağlantı çıkmaz */
  onPlans?: (chosen: PickedContact[], blocked: PickedContact) => void;
  /** Apple'ın izin istemeyen seçicisi: yalnızca bazı kişiler paylaşıldıysa diğerlerine ulaşmak için */
  onSystemPicker: () => void;
  onClose: () => void;
}) {
  const { people, access } = book;
  const [query, setQuery] = useState("");
  const [blocked, setBlocked] = useState<number | null>(null);
  const [shown, setShown] = useState(PAGE);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const limitSent = useRef(false);
  useKeyboardLift(panelRef);

  const rows = useMemo(
    () =>
      people.map((p) => ({
        ...p,
        text: fold(`${p.name} ${p.person ?? ""}`),
        digits: p.phone.replace(/\D/g, ""),
        known: listed(p),
      })),
    // Liste açıkken kayıtlar değişmez; "listed" her çizimde yeniden oluşan bir fonksiyondur
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people],
  );
  const [picked, setPicked] = useState<Set<number>>(
    () => new Set(book.justShared ? rows.flatMap((r, i) => (r.known ? [] : [i])).slice(0, room) : []),
  );

  const q = query.trim();
  const found = useMemo(() => {
    const all = rows.map((_, i) => i);
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (words.length === 0) return all;
    const number = numberQuery(q);
    return all.filter((i) => words.every((w) => rows[i].text.includes(w)) || (number.length >= 2 && rows[i].digits.includes(number)));
  }, [rows, q]);

  // Yeni aramada liste başa döner
  useEffect(() => {
    setShown(PAGE);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [q]);

  const full = picked.size >= room;
  const chosen = () => [...picked].map((i) => people[i]);

  function toggle(i: number) {
    if (!picked.has(i) && full) {
      haptic("warning");
      setBlocked(i);
      if (!limitSent.current) {
        limitSent.current = true;
        onLimit();
      }
      return;
    }
    haptic("light");
    setBlocked(null);
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  }

  // Yalnızca bazı kişiler paylaşıldıysa: listenin başında ve aranan kişi bulunamadığında nedeni ve çözümü yazar
  const limitedNote = access === "limited" && (
    <li className="contact-note">
      <p>{t("Yalnızca izin verdiğiniz kişiler görünüyor.")}</p>
      <div>
        <button type="button" data-track="rehber-izin" onClick={openAppSettings}>
          {t("Tüm kişilere izin ver")}
        </button>
        <button type="button" data-track="rehber-diger" disabled={busy} onClick={onSystemPicker}>
          {t("Diğer kişilerden seç")}
        </button>
      </div>
    </li>
  );

  return (
    <div className="action-backdrop contact-backdrop">
      <div ref={panelRef} className="action-sheet contact-book" role="dialog" aria-modal="true" aria-label={title}>
        <header className="contact-head">
          <button type="button" className="contact-cancel" data-track="rehber-vazgec" onClick={onClose}>
            {t("Vazgeç")}
          </button>
          <h2>{title}</h2>
        </header>

        <div className="search-field contact-search" role="search">
          <Svg d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.3-4.3" />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            data-track="rehber-ara"
            placeholder={t("Ad ya da numara ara")}
            aria-label={t("Ad ya da numara ara")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") inputRef.current?.blur();
            }}
          />
          {query && (
            <button
              className="search-clear"
              type="button"
              data-track="rehber-ara-temizle"
              aria-label={t("Aramayı temizle")}
              // Klavye açık kalsın: hemen yeni ad yazılabilsin
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}
        </div>

        <ul
          ref={listRef}
          className="contact-list"
          // Liste kaydırılınca klavye kapanır (iPhone'daki alışılmış davranış)
          onTouchMove={() => {
            if (document.activeElement === inputRef.current) inputRef.current?.blur();
          }}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (shown < found.length && el.scrollHeight - el.scrollTop - el.clientHeight < 800) setShown((n) => n + PAGE);
          }}
        >
          {!q && limitedNote}
          {!q && <li className="contact-hint">{t("Rehberiniz telefonunuzda kalır, yalnızca seçtikleriniz eklenir.")}</li>}
          {found.slice(0, shown).map((i) => {
            const p = rows[i];
            const on = picked.has(i);
            return (
              <li key={i}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on || p.known}
                  className={`contact-row ${on ? "is-on" : p.known ? "is-known" : full ? "is-locked" : ""}`}
                  data-track="rehber-kisi"
                  disabled={p.known}
                  onClick={() => toggle(i)}
                >
                  <i aria-hidden="true">{(on || p.known) && <Svg d={CHECK} />}</i>
                  <span className="contact-who">
                    <b>{p.name ? <Highlight text={p.name} query={q} /> : ltrText(p.phone)}</b>
                    {(p.person || (p.name && p.phone)) && (
                      <small>
                        {p.person && <Highlight text={p.person} query={q} />}
                        {p.person && p.phone && " · "}
                        {p.name && p.phone && ltrText(p.phone)}
                      </small>
                    )}
                  </span>
                  {p.known && <em>{t("Ekli")}</em>}
                </button>
              </li>
            );
          })}
          {found.length === 0 && <li className="contact-none">{t("“{query}” ile eşleşen kişi yok.", { query: q })}</li>}
          {found.length === 0 && limitedNote}
        </ul>

        <footer className="contact-foot">
          {blocked !== null && (
            <div className="contact-limit" role="status">
              <p>{limitText}</p>
              {onPlans && (
                <button type="button" data-track="rehber-premium" onClick={() => onPlans(chosen(), people[blocked])}>
                  {t("Premium'u incele")}
                </button>
              )}
            </div>
          )}
          <div className="contact-foot-row">
            <span aria-live="polite">
              {Number.isFinite(room) ? t("{a} / {b} seçili", { a: picked.size, b: room }) : t("{n} kişi seçildi", { n: picked.size })}
            </span>
            <button
              type="button"
              className="add-party-main"
              data-track="rehber-ekle"
              disabled={picked.size === 0 || busy}
              onClick={() => onAdd(chosen())}
            >
              {t("Seçilenleri ekle")}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
