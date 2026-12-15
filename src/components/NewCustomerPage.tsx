import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Account, AccountId, Customer, PartyKind } from "../data/mock";
import { RECUR_PERIODS, nextDate, parseYmd, rebaseLast, skipUntilToday, ymd, type RecurPeriod, type Recurring } from "../data/recurring";
import { parseAmount } from "../lib/amount";
import { money } from "../lib/format";
import { locale, t } from "../lib/i18n";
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
  accounts = [],
  autoPick = false,
  onSave,
  onBack,
}: {
  kind: PartyKind;
  /** Sayfa açılır açılmaz rehber seçicisi açılır (ana sayfadaki "Rehberden seç" kartından gelindiyse) */
  autoPick?: boolean;
  /** Sabit giderin ödendi olarak yazılacağı hesaplar (yalnızca gider kaleminde) */
  accounts?: Account[];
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
  // Sabit gider (yalnızca gider kalemi)
  const rec0 = initial?.recurring;
  const [recOn, setRecOn] = useState(!!rec0 && !rec0.off);
  const [recAmount, setRecAmount] = useState(rec0 ? String(rec0.amount).replace(".", ",") : "");
  const [recPeriod, setRecPeriod] = useState<RecurPeriod>(rec0?.period ?? "month");
  const [recStart, setRecStart] = useState(rec0?.start ?? ymd(new Date()));
  const [recPay, setRecPay] = useState<AccountId | "">(rec0?.pay ?? "");
  // "1.250,50" ve "1.250" gibi binlik ayraçlı yazımlar da kabul edilir
  const recRaw = recAmount.trim().replace(/\s/g, "");
  const recAmountV = parseAmount(
    recRaw.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(recRaw) ? recRaw.replace(/\./g, "") : recRaw,
  );
  const recValid = !recOn || (recAmountV !== null && recAmountV > 0 && parseYmd(recStart) !== null);
  /**
   * Kaydedilecek sabit gider ayarı. `last` (son yazılan tarih) korunur; takvim değişince yeni takvime göre,
   * kapalıyken yeniden açılınca bugüne göre ileri alınır. Böylece aynı dönemin gideri ikinci kez ya da
   * kapalı kalınan dönemin giderleri birden yazılmaz. Kapatınca ayar silinmez, "kapalı" işaretlenir.
   */
  const recurring: Recurring | undefined = (() => {
    if (!expense) return undefined;
    if (!recOn) return rec0 ? { ...rec0, off: true } : undefined;
    if (!recValid || !recAmountV) return rec0;
    const sched = { start: recStart, period: recPeriod };
    let last = rec0?.last;
    if (rec0?.off) last = skipUntilToday(sched, last, new Date());
    else if (last && rec0 && (rec0.start !== recStart || rec0.period !== recPeriod)) last = rebaseLast(sched, last);
    return { amount: recAmountV, period: recPeriod, start: recStart, ...(recPay ? { pay: recPay } : {}), ...(last ? { last } : {}) };
  })();
  const recChanged = JSON.stringify(recurring ?? null) !== JSON.stringify(rec0 ?? null);

  const trimmed = name.trim();
  const lower = trimmed.toLocaleLowerCase(locale());
  const duplicate =
    trimmed !== "" &&
    existingNames.some((n) => n.toLocaleLowerCase(locale()) === lower);
  // Firma adı yazılmadan ve aynı isim varken ekleme yapılamaz
  const changed =
    !initial ||
    trimmed !== initial.name ||
    phone.trim() !== (initial.phone ?? "") ||
    address.trim() !== (initial.address ?? "") ||
    email.trim() !== (initial.email ?? "") ||
    note.trim() !== (initial.note ?? "") ||
    recChanged;
  const canSave = trimmed !== "" && !duplicate && changed && recValid;
  // Hazır gider kalemleri kullanıcının dilinde; bu sekmede zaten olanlar önerilmez
  const suggestions = EXPENSE_SUGGESTIONS.map((s) => t(s)).filter(
    (s) => !existingNames.some((n) => n.toLocaleLowerCase(locale()) === s.toLocaleLowerCase(locale())),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    onSave({
      id: initial?.id ?? `${text.idPrefix}${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
      kind,
      name: trimmed,
      phone: phone.trim() || undefined,
      address: address.trim() || undefined,
      email: email.trim() || undefined,
      note: note.trim() || undefined,
      // Düzenlemede kapatılan sabit gider alanı silinir (undefined, kaydı birleştirirken eskisini ezer)
      ...(expense ? { recurring } : {}),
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

  // Ana sayfadaki karttan gelindiyse rehber bir kez kendiliğinden açılır (yalnızca yerel uygulamada)
  const autoPicked = useRef(false);
  useEffect(() => {
    if (!autoPick || autoPicked.current || expense || initial || !contactPickerAvailable()) return;
    autoPicked.current = true;
    void fromContacts();
    // Yalnızca sayfa açılışında çalışır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
            <div className="unit-grid expense-suggest" role="group" aria-label={t("Hazır kalemler")}>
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

        {expense && (
          <div className="recur-box">
            <label className="recur-toggle">
              <span>
                <strong>{t("Sabit gider")}</strong>
                <small>{t("Seçtiğiniz aralıkla zamanı gelince kendiliğinden yazılır.")}</small>
              </span>
              <input
                className="switch"
                type="checkbox"
                role="switch"
                checked={recOn}
                onChange={(e) => {
                  haptic("light");
                  setRecOn(e.target.checked);
                }}
              />
            </label>
            {recOn && (
              <>
                <div className="field">
                  <span className="field-label">{t("Tekrar")}</span>
                  <div className="unit-grid" role="radiogroup" aria-label={t("Tekrar")}>
                    {RECUR_PERIODS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={recPeriod === p.id}
                        className={recPeriod === p.id ? "is-active" : ""}
                        onClick={() => setRecPeriod(p.id)}
                      >
                        {t(p.label)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="recur-amount">{t("Tutar *")}</label>
                    <input
                      id="recur-amount"
                      inputMode="decimal"
                      autoComplete="off"
                      value={recAmount}
                      onChange={(e) => setRecAmount(e.target.value)}
                      aria-invalid={recAmount.trim() !== "" && !(recAmountV && recAmountV > 0) ? true : undefined}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="recur-start">{recPeriod === "day" ? t("Başlangıç tarihi") : t("İlk gider tarihi")}</label>
                    <input id="recur-start" type="date" value={recStart} onChange={(e) => setRecStart(e.target.value)} />
                  </div>
                </div>
                <div className="field">
                  <span className="field-label">{t("Nasıl yazılsın?")}</span>
                  <div className="unit-grid" role="radiogroup" aria-label={t("Nasıl yazılsın?")}>
                    <button type="button" role="radio" aria-checked={recPay === ""} className={recPay === "" ? "is-active" : ""} onClick={() => setRecPay("")}>
                      {t("Ödenecek")}
                    </button>
                    {accounts.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        role="radio"
                        aria-checked={recPay === a.id}
                        className={recPay === a.id ? "is-active" : ""}
                        onClick={() => setRecPay(a.id)}
                      >
                        {t("{account} ile ödendi", { account: t(a.name) })}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="field-hint recur-summary">
                  {recurring && !recurring.off && recValid
                    ? t("{when} {amount} gider yazılır. Sonraki: {date}", {
                        when: recurText(recurring),
                        amount: money.format(recurring.amount),
                        date: formatYmd(nextDate(recurring, new Date()) ?? recurring.start),
                      })
                    : t("Tutarı yazın.")}
                </p>
                {!recurring?.last && parseYmd(recStart) && recStart < ymd(new Date()) && (
                  <p className="field-hint">{t("Başlangıç geçmişte: o tarihten bugüne kadarki giderler de yazılır.")}</p>
                )}
              </>
            )}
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

/** "Her ay 5'inde" gibi kısa açıklama */
export function recurText(r: Recurring): string {
  const d = parseYmd(r.start);
  if (!d) return "";
  if (r.period === "day") return t("Her gün");
  if (r.period === "week") return t("Her hafta {day}", { day: d.toLocaleDateString(locale(), { weekday: "long" }) });
  if (r.period === "month") return t("Her ay {day}. gün", { day: String(d.getDate()) });
  return t("Her yıl {date}", { date: d.toLocaleDateString(locale(), { day: "numeric", month: "long" }) });
}

export function formatYmd(key: string): string {
  const d = parseYmd(key);
  return d ? d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }) : key;
}
