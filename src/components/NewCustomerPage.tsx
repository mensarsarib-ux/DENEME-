import { useState, type FormEvent } from "react";
import type { Customer, PartyKind } from "../data/mock";
import { t } from "../lib/i18n";
import { Svg } from "./Icon";
import PhoneField from "./PhoneField";
import { haptic } from "../lib/haptics";
import { normalizePhone } from "../lib/cloud";
import { contactPickerAvailable, pickContact } from "../lib/contacts";
import { EXPENSE_SUGGESTIONS } from "../data/expense";

interface FormText {
  title: string;
  subtitle: string;
  duplicate: string;
  hint: string;
  submit: string;
  idPrefix: string;
}

/** Müşteri, tedarikçi ve kullanıcının açtığı sekmelerde değişen metinler */
function textFor(kind: PartyKind, groupName: string, expense: boolean): FormText {
  if (expense) {
    return {
      title: t("Yeni gider kalemi"),
      subtitle: t(groupName),
      duplicate: t("Bu isimde bir gider kalemi zaten var."),
      hint: t("Gider kalemini eklemek için adını yazın ya da aşağıdan seçin."),
      submit: t("KALEM EKLE"),
      idPrefix: "x",
    };
  }
  if (kind === "customer") {
    return {
      title: t("Yeni müşteri"),
      subtitle: t("Cari hesap oluştur"),
      duplicate: t("Bu isimde bir müşteri zaten var."),
      hint: t("Müşteriyi eklemek için firma adını yazın."),
      submit: t("MÜŞTERİ EKLE"),
      idPrefix: "c",
    };
  }
  if (kind === "supplier") {
    return {
      title: t("Yeni tedarikçi"),
      subtitle: t("Tedarikçi hesabı oluştur"),
      duplicate: t("Bu isimde bir tedarikçi zaten var."),
      hint: t("Tedarikçiyi eklemek için firma adını yazın."),
      submit: t("TEDARİKÇİ EKLE"),
      idPrefix: "s",
    };
  }
  return {
    title: t("Yeni kayıt"),
    subtitle: t(groupName),
    duplicate: t("Bu isimde bir kayıt zaten var."),
    hint: t("Kaydı eklemek için firma adını yazın."),
    submit: t("KAYIT EKLE"),
    idPrefix: "p",
  };
}

export default function NewCustomerPage({
  kind,
  expense = false,
  groupName,
  existingNames,
  initial,
  onSave,
  onBack,
}: {
  kind: PartyKind;
  /** Gider sekmesine kalem ekleniyor: yalnızca ad (ve not) sorulur, hazır kalemler önerilir */
  expense?: boolean;
  /** Verilirse sayfa düzenleme modunda açılır: alanlar bu kaydın bilgileriyle dolar */
  initial?: Customer;
  /** Kayıt eklenen sekmenin adı */
  groupName: string;
  /** Aynı türdeki mevcut kayıtların isimleri (tekrar kontrolü için) */
  existingNames: string[];
  onSave: (customer: Customer) => void;
  onBack: () => void;
}) {
  const base = textFor(kind, groupName, expense);
  const text: FormText = initial
    ? {
        ...base,
        title: t("Bilgileri düzenle"),
        subtitle: initial.name,
        hint: t("Firma adı boş bırakılamaz."),
        submit: t("KAYDET"),
      }
    : base;
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [note, setNote] = useState(initial?.note ?? "");

  const trimmed = name.trim();
  const lower = trimmed.toLocaleLowerCase("tr-TR");
  const duplicate =
    trimmed !== "" &&
    existingNames.some((n) => n.toLocaleLowerCase("tr-TR") === lower);
  // Firma adı yazılmadan ve aynı isim varken ekleme yapılamaz
  const changed =
    !initial ||
    trimmed !== initial.name ||
    phone.trim() !== (initial.phone ?? "") ||
    address.trim() !== (initial.address ?? "") ||
    email.trim() !== (initial.email ?? "") ||
    note.trim() !== (initial.note ?? "");
  const canSave = trimmed !== "" && !duplicate && changed;
  // Hazır gider kalemleri kullanıcının dilinde; bu sekmede zaten olanlar önerilmez
  const suggestions = EXPENSE_SUGGESTIONS.map((s) => t(s)).filter(
    (s) => !existingNames.some((n) => n.toLocaleLowerCase("tr-TR") === s.toLocaleLowerCase("tr-TR")),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    onSave({
      id: initial?.id ?? `${text.idPrefix}${Date.now()}`,
      kind,
      name: trimmed,
      phone: phone.trim() || undefined,
      address: address.trim() || undefined,
      email: email.trim() || undefined,
      note: note.trim() || undefined,
    });
  }

  /** Rehberden seçilen kişinin adı, telefonu ve e-postası forma yazılır (boş alanlar değişmez) */
  async function fromContacts() {
    haptic("light");
    const picked = await pickContact();
    if (!picked) return;
    if (picked.name) setName(picked.name);
    if (picked.phone) setPhone(normalizePhone(picked.phone) ?? picked.phone.replace(/[^\d+]/g, ""));
    if (picked.email) setEmail(picked.email);
    haptic("success");
  }

  return (
    <div className="cust-page">
      <header className="cust-header">
        <button className="round-btn" data-back aria-label={t("Geri")} onClick={onBack}>
          <Svg d="M15 5l-7 7 7 7" />
        </button>
        <div className="cust-title">
          <span className={`cust-avatar ${expense ? "expense-avatar" : ""}`} aria-hidden="true">
            <Svg d={expense ? "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3" : "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0M19 8v6M16 11h6"} />
          </span>
          <div className="cust-name">
            <strong>{text.title}</strong>
            <small>{text.subtitle}</small>
          </div>
        </div>
        {/* Sağ üstte: firma adı yazılınca aktifleşir; form dışında olduğu için "form" ile bağlanır */}
        <button
          className="header-add"
          type="submit"
          form="party-form"
          aria-label={text.submit}
          disabled={!canSave}
        >
          {initial ? t("KAYDET") : t("EKLE")}
        </button>
      </header>

      <form id="party-form" className="form" onSubmit={submit} noValidate>
        {!expense && contactPickerAvailable() && (
          <button type="button" className="action-btn is-center contact-pick" onClick={() => void fromContacts()}>
            <Svg d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 8v6M14 11h6" />
            {t("Rehberden seç")}
          </button>
        )}
        <div className="field">
          <label htmlFor="customer-name">{expense ? t("Gider kalemi adı *") : t("Firma adı *")}</label>
          <input
            id="customer-name"
            autoFocus={!initial}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={duplicate ? true : undefined}
            aria-describedby={duplicate ? "customer-error" : undefined}
          />
          {duplicate && (
            <p className="form-error" id="customer-error" role="alert">
              {text.duplicate}
            </p>
          )}
          {!trimmed && <p className="field-hint">{text.hint}</p>}
        </div>

        {/* Gider kalemi: hazır öneriler (zaten eklenmiş olanlar gösterilmez) */}
        {expense && !initial && suggestions.length > 0 && (
          <div className="field">
            <span className="field-label">{t("Hazır kalemler")}</span>
            <div className="expense-suggest" role="group" aria-label={t("Hazır kalemler")}>
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={name === s ? "is-active" : ""}
                  onClick={() => {
                    haptic("light");
                    setName(s);
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <h2 className="form-section-title">{t("EK BİLGİLER (İSTEĞE BAĞLI)")}</h2>

        {!expense && (
          <>
            <div className="field">
              <label htmlFor="customer-phone">{t("Telefon numarası")}</label>
              <PhoneField id="customer-phone" value={phone} onChange={setPhone} autoComplete="off" />
            </div>

            <div className="field">
              <label htmlFor="customer-address">{t("Adres")}</label>
              <textarea
                id="customer-address"
                rows={2}
                autoComplete="off"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="customer-email">{t("E-posta")}</label>
              <input
                id="customer-email"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </>
        )}

        <div className="field">
          <label htmlFor="customer-note">{t("Not")}</label>
          <textarea
            id="customer-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

      </form>
    </div>
  );
}
