import { useEffect, useState, type ReactNode } from "react";
import { t } from "../lib/i18n";
import { haptic } from "../lib/haptics";
import { contactsDenied, multiContactPicker, openAppSettings } from "../lib/contacts";
import type { Customer } from "../data/mock";

function Svg({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const CONTACTS_ICON = "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 8v6M14 11h6";
const PEN_ICON = "M4 20h4L19 9l-4-4L4 16zM13 7l4 4";

function Sheet({ label, onClose, children }: { label: string; onClose?: () => void; children: ReactNode }) {
  return (
    <div className="action-backdrop add-party-backdrop" onClick={onClose}>
      <div className="action-sheet add-party" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="action-handle" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

/**
 * room: sekmede kalan kayıt hakkı (Premium'da sonsuz); baştan söylenir ki kişi fazlasını seçmesin.
 * Rehber izni reddedildiyse seçim Apple'ın aramasız listesiyle yine çalışır; altında izni açma bağlantısı çıkar.
 */
function ContactsButton({ busy, room, onClick }: { busy: boolean; room: number; onClick: () => void }) {
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    let alive = true;
    void contactsDenied().then((d) => {
      if (alive) setDenied(d);
    });
    return () => {
      alive = false;
    };
    // İzin penceresi seçim başlarken açılır; seçim bitince durum yeniden okunur
  }, [busy]);
  return (
    <>
      <button
        type="button"
        className="add-party-option is-primary"
        data-track="rehberden-ekle"
        disabled={busy}
        onClick={() => {
          haptic("light");
          onClick();
        }}
      >
        <Svg d={CONTACTS_ICON} />
        <span>
          <strong>{t("Rehberden ekle")}</strong>
          {multiContactPicker() && (
            <small>
              {Number.isFinite(room) ? t("En fazla {n} kişi seçebilirsiniz.", { n: room }) : t("Birden fazla kişi seçebilirsiniz.")}
            </small>
          )}
        </span>
      </button>
      {denied && (
        <button type="button" className="add-party-link" data-track="rehber-izin-ac" onClick={openAppSettings}>
          {t("Rehberde arama yapmak için Kişiler iznini açın")}
        </button>
      )}
    </>
  );
}

/** Cari hesapta + düğmesi: rehberden toplu ekleme ya da elle ekleme */
export function AddPartyChoice({
  title,
  busy,
  room,
  onContacts,
  onManual,
  onClose,
}: {
  title: string;
  busy: boolean;
  room: number;
  onContacts: () => void;
  onManual: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet label={title} onClose={onClose}>
      <h2 className="sheet-title">{title}</h2>
      <ContactsButton busy={busy} room={room} onClick={onContacts} />
      <button
        type="button"
        className="add-party-option"
        data-track="elle-ekle"
        onClick={() => {
          haptic("light");
          onManual();
        }}
      >
        <Svg d={PEN_ICON} />
        <span>
          <strong>{t("Elle ekle")}</strong>
          <small>{t("Adını kendiniz yazın.")}</small>
        </span>
      </button>
      <button type="button" className="add-party-later" onClick={onClose}>
        {t("Vazgeç")}
      </button>
    </Sheet>
  );
}

/** İlk müşteri rehberinin son ekranı: diğer müşteriler rehberden seçilir. Boşluğa dokunmak kapatmaz. */
export function GuideContacts({
  busy,
  room,
  onContacts,
  onLater,
}: {
  busy: boolean;
  room: number;
  onContacts: () => void;
  onLater: () => void;
}) {
  return (
    <Sheet label={t("Tebrikler, ilk müşteriniz hazır!")}>
      <div className="add-party-mark" aria-hidden="true">
        <Svg d="M5 12.5l4.5 4.5L19 7.5" />
      </div>
      <h2 className="sheet-title">{t("Tebrikler, ilk müşteriniz hazır!")}</h2>
      <p className="sheet-note">{t("Diğer müşterilerinizi tek tek yazmayın, rehberinizden seçin.")}</p>
      <ContactsButton busy={busy} room={room} onClick={onContacts} />
      <button type="button" className="add-party-later" data-track="rehberden-sonra" onClick={onLater}>
        {t("Sonra")}
      </button>
    </Sheet>
  );
}

/**
 * Kalan haktan fazla kişi seçildiyse: hangilerinin ekleneceğine kullanıcı karar verir. Hak dolunca yeni kişi
 * işaretlenemez (Apple'ın seçicisi seçim sayısını sınırlamaya izin vermiyor, bu yüzden burada sorulur).
 */
export function ContactsTrim({
  people,
  room,
  onAdd,
  onPlans,
  onClose,
}: {
  people: Customer[];
  room: number;
  onAdd: (chosen: Customer[]) => void;
  /** Hepsini eklemek için Premium; verilmezse (hesap henüz açılmadıysa) gösterilmez */
  onPlans?: (chosen: Customer[]) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState(() => new Set(people.slice(0, room).map((p) => p.id)));
  const [nudge, setNudge] = useState(false);
  const full = picked.size >= room;
  const chosen = () => people.filter((p) => picked.has(p.id));
  const title = t("En fazla {n} kişi ekleyebilirsiniz", { n: room });

  function toggle(id: string) {
    if (!picked.has(id) && full) {
      haptic("warning");
      setNudge(true);
      return;
    }
    haptic("light");
    setNudge(false);
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <Sheet label={title}>
      <h2 className="sheet-title">{title}</h2>
      <p className="sheet-note">{t("{n} kişi seçtiniz. Eklemek istediklerinizi işaretli bırakın.", { n: people.length })}</p>
      <ul className="add-party-list">
        {people.map((p) => {
          const on = picked.has(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                className={`add-party-row ${on ? "is-on" : full ? "is-locked" : ""}`}
                data-track="rehberden-isaret"
                onClick={() => toggle(p.id)}
              >
                <i aria-hidden="true">{on && <Svg d="M5 12.5l4.5 4.5L19 7.5" />}</i>
                <span>{p.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className={`add-party-count ${nudge ? "is-nudge" : ""}`} aria-live="polite">
        {nudge ? t("Başka birini seçmek için önce bir işareti kaldırın.") : t("{a} / {b} seçili", { a: picked.size, b: room })}
      </p>
      <button
        type="button"
        className="add-party-main"
        data-track="rehberden-secilenleri-ekle"
        disabled={picked.size === 0}
        onClick={() => onAdd(chosen())}
      >
        {t("Seçilenleri ekle")}
      </button>
      {onPlans && (
        <button type="button" className="add-party-link" data-track="rehberden-premium" onClick={() => onPlans(chosen())}>
          {t("Hepsini eklemek için Premium'a geçin")}
        </button>
      )}
      <button type="button" className="add-party-later" onClick={onClose}>
        {t("Vazgeç")}
      </button>
    </Sheet>
  );
}

export interface ContactsOutcome {
  /** Eklenen kayıt sayısı */
  added: number;
  /** Zaten listede olduğu için atlanan */
  duplicates: number;
}

/** Rehberden eklemenin sonucu (rehberin sonunda ve zaten kayıtlı kişi seçildiğinde gösterilir) */
export function ContactsResult({ outcome, onClose }: { outcome: ContactsOutcome; onClose: () => void }) {
  const { added, duplicates } = outcome;
  const title = added > 0 ? t("{n} kişi eklendi", { n: added }) : t("Yeni kişi eklenmedi");
  return (
    <Sheet label={title} onClose={onClose}>
      <h2 className="sheet-title">{title}</h2>
      {duplicates > 0 && <p className="sheet-note">{t("Zaten listenizde olan {n} kişi yeniden eklenmedi.", { n: duplicates })}</p>}
      <button type="button" className="add-party-main" data-track="rehberden-devam" onClick={onClose}>
        {t("Devam et")}
      </button>
    </Sheet>
  );
}
