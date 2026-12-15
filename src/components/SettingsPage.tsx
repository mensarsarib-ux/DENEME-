import { useEffect, useRef, useState, type ReactNode } from "react";
import AccountDeleteDialog from "./AccountDeleteDialog";
import AccountCards from "./AccountCards";
import { getThemeChoice, setThemeChoice, type ThemeChoice } from "../lib/theme";
import { isLockEnabled, lockAvailable, setLockEnabled, verifyOwner } from "../lib/appLock";
import { currentDeviceId, isPhoneAccountEmail, listDevices, removeDevice, type DeviceInfo, type Session } from "../lib/cloud";
import type { Settings } from "../data/mock";
import { LANGUAGES, currencyName, locale, t, type Language } from "../lib/i18n";
import { onIOS } from "../lib/platform";
import { CURRENCIES, currencyOf, regionCurrency, symbolFor } from "../lib/currencies";
import { deviceRegion } from "../lib/region";
import { fold } from "../lib/search";
import { haptic } from "../lib/haptics";
import { saveTextFile } from "../lib/saveBackup";
import { MENU_ITEMS } from "../lib/menu";
import type { SyncStatus } from "../lib/useCloudSync";
import PageHeader from "./PageHeader";
import { Svg } from "./Icon";
import { appVersion } from "../lib/version";

const ICON = MENU_ITEMS.find((m) => m.page === "settings")!.icon;

/** Ayar satırlarının simgeleri (renkli kare içinde, iOS Ayarlar gibi) */
const ICONS = {
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
  coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6.5v11",
  brush: "M12 3a9 9 0 0 0 0 18c1 0 1.5-.7 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 2-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01",
  vibrate: "M8 4h8v16H8zM4 8v8M20 8v8M11 17h2",
  lock: "M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  download: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14",
  upload: "M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14",
  erase: "M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5M12 17h.01",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  doc: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6",
};

/**
 * Ayar satırı: solda renkli simge, başlık (ve altında kısa açıklama), sağda değer ve ok ya da anahtar.
 * onClick verilirse satır düğmedir; children verilirse (ör. anahtar) sağda gösterilir.
 */
function Row({
  icon,
  tone,
  title,
  sub,
  value,
  danger = false,
  onClick,
  children,
}: {
  icon: string;
  tone: "blue" | "green" | "orange" | "purple" | "indigo" | "teal" | "gray" | "red";
  title: string;
  sub?: string;
  value?: string;
  danger?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const body = (
    <>
      <span className={`set-icon is-${tone}`} aria-hidden="true">
        <Svg d={icon} />
      </span>
      <span className="set-text">
        <strong className={danger ? "is-danger" : ""}>{title}</strong>
        {sub && <small>{sub}</small>}
      </span>
      {value && <span className="set-value">{value}</span>}
      {children}
      {onClick && !children && <span className="set-chevron" aria-hidden="true">›</span>}
    </>
  );
  return onClick ? (
    <button type="button" className="set-row" onClick={onClick}>
      {body}
    </button>
  ) : (
    <label className="set-row">{body}</label>
  );
}

/** Ayarlar ana listesindeki gruplar */
type SettingsGroup = "hesap" | "dil" | "gorunum" | "para" | "veriler" | "destek";

const GROUP_TITLES: Record<SettingsGroup, string> = {
  hesap: "Hesabım",
  dil: "Dil",
  gorunum: "Görünüm",
  para: "Para birimi",
  veriler: "Veriler",
  destek: "Destek ve yasal",
};

/**
 * Grup başlığı. Dil satırı ayrıca İngilizce "Language" ile yazılır ki yanlışlıkla bilmediği bir dili
 * seçen kişi de geri dönebileceği yeri bulabilsin.
 */
function groupTitle(group: SettingsGroup): string {
  if (group !== "dil") return t(GROUP_TITLES[group]);
  const local = t("Dil");
  return local === "Language" ? local : `${local} · Language`;
}

/** Ayarlar: titreşim, destek e-postası, yedekleme ve sıfırlama */
const SIZES = ["small", "medium", "large"] as const;

/** Yazı boyutu: üç seçenek yan yana; sağa kaydırınca büyür, sola kaydırınca küçülür */
function TextSizePicker({
  value,
  onChange,
}: {
  value: Settings["textSize"];
  onChange: (size: Settings["textSize"]) => void;
}) {
  const start = useRef<number | null>(null);
  const idx = SIZES.indexOf(value);
  const labels = { small: t("Küçük"), medium: t("Orta"), large: t("Büyük") };

  const go = (next: number) => {
    const clamped = Math.min(SIZES.length - 1, Math.max(0, next));
    if (clamped === idx) return;
    haptic("light");
    onChange(SIZES[clamped]);
  };

  return (
    <div
      className="size-picker"
      role="radiogroup"
      aria-label={t("Yazı boyutu")}
      onPointerDown={(e) => {
        start.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (start.current === null) return;
        const dx = e.clientX - start.current;
        start.current = null;
        if (Math.abs(dx) > 36) go(idx + (dx > 0 ? 1 : -1));
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
    >
      <span className="size-thumb" style={{ transform: `translateX(${idx * 100}%)` }} aria-hidden="true" />
      {SIZES.map((s, i) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={i === idx}
          className={`size-option ${i === idx ? "is-active" : ""}`}
          style={{ fontSize: s === "small" ? "0.85rem" : s === "large" ? "1.15rem" : "1rem" }}
          onClick={() => go(i)}
        >
          {labels[s]}
        </button>
      ))}
    </div>
  );
}

/** Bağlı cihazlar şimdilik Ayarlar'da gizli; kodu duruyor */
const SHOW_DEVICES = false;

export default function SettingsPage({
  settings,
  language,
  onLanguage,
  backupText,
  onChange,
  account,
  onRestore,
  onReset,
  onRestoreFromAccount,
  onBack,
  onOpenPrivacy,
  onOpenTerms,
  onOpenSupport,
  onOpenPlans,
  onSessionExpired,
  onRemoteStatus,
}: {
  settings: Settings;
  /** Uygulama dili (bu telefona özel) */
  language: Language;
  onLanguage: (code: Language) => void;
  /** Tüm verilerin JSON yedeği */
  backupText: string;
  onChange: (settings: Settings) => void;
  /** Giriş yapılmışsa hesap bilgisi ve eşitleme durumu; yerel kullanımda yok */
  account?: {
    email: string;
    session: Session;
    status: SyncStatus;
    lastSync: Date | null;
    onSync: () => void;
    /** "Tüm verileri sıfırla" sonrası eşitleme durdu mu (hesaptan çekilene kadar) */
    paused: boolean;
    onSignOut: () => void;
    /** Hesabı ve tüm verileri kalıcı olarak siler */
    onDeleteAccount: () => void;
  };
  /** Hata varsa mesajını, başarılıysa null döndürür */
  onRestore: (text: string) => string | null;
  onReset: () => void;
  /** Hesaptaki veriyi çekip cihaza geri yükler; hata metni ya da null döner */
  onRestoreFromAccount?: () => Promise<string | null>;
  onBack: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onOpenSupport: () => void;
  onOpenPlans: () => void;
  onSessionExpired: () => void;
  /** Sunucudaki kaydın durumu (tanılama satırı için) */
  onRemoteStatus: () => Promise<string>;
}) {
  /** Açık olan ayar grubu; null ise ana liste görünür */
  const [group, setGroup] = useState<SettingsGroup | null>(null);
  // Tema bu telefona özel; seçim hemen uygulanır
  const [theme, setTheme] = useState<ThemeChoice>(getThemeChoice);
  // Uygulama kilidi: yalnızca Face ID / Touch ID ya da cihaz şifresi olan telefonda gösterilir
  const [lockOn, setLockOn] = useState(isLockEnabled);
  const [lockInfo, setLockInfo] = useState<{ available: boolean; faceId: boolean } | null>(null);
  useEffect(() => {
    void lockAvailable().then(setLockInfo);
  }, []);
  async function toggleLock(on: boolean) {
    // Açarken bir kez doğrulanır ki kullanıcı kilidi açabildiğinden emin olsun
    if (on && !(await verifyOwner())) return;
    setLockEnabled(on);
    setLockOn(on);
  }
  const [remoteText, setRemoteText] = useState<string | null>(null);
  useEffect(() => {
    if (group !== "hesap" || !account) return;
    setRemoteText(null);
    void onRemoteStatus().then(setRemoteText).catch(() => setRemoteText(t("Durum alınamadı")));
    // Hesabım sayfası açılınca yenilenir
  }, [group]);
  const [backupDone, setBackupDone] = useState(false);
  const [restoreSheet, setRestoreSheet] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [devices, setDevices] = useState<DeviceInfo[] | null>(null);
  const [devicesFailed, setDevicesFailed] = useState(false);
  const session = account?.session;

  // Bağlı cihazlar: açıkken yarım dakikada bir yenilenir
  useEffect(() => {
    if (!session || !SHOW_DEVICES) return;
    let alive = true;
    const load = () =>
      listDevices(session)
        .then((list) => {
          if (!alive || list === "expired") return;
          setDevices(list);
          setDevicesFailed(false);
        })
        .catch(() => alive && setDevicesFailed(true));
    void load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [session]);

  const thisDevice = currentDeviceId();
  const nowMs = Date.now();
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const [currencyQuery, setCurrencyQuery] = useState("");
  const current = currencyOf(settings.currency);
  const region = deviceRegion();
  // Sıra: seçili olan, telefonun ülkesinin parası, en yaygın üçü; kalanlar dilin alfabesine göre
  const currencyRows = (() => {
    const named = CURRENCIES.map((c) => ({ c, name: currencyName(c.code, c.name) }));
    const first = [settings.currency, regionCurrency(region), "USD", "EUR", "GBP", "XAU"];
    const rank = (code: string) => {
      const i = first.indexOf(code);
      return i < 0 ? first.length : i;
    };
    named.sort((a, b) => rank(a.c.code) - rank(b.c.code) || a.name.localeCompare(b.name, locale()));
    const q = fold(currencyQuery.trim());
    return q ? named.filter(({ c, name }) => fold(name).includes(q) || c.code.toLowerCase().includes(q)) : named;
  })();
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange({ ...settings, [key]: value });

  /** Yedeği JSON dosyası olarak kaydettirir (iPhone'da paylaşım penceresiyle) */
  async function downloadBackup() {
    try {
      await saveTextFile(`hesabim-yedek-${new Date().toISOString().slice(0, 10)}.json`, backupText);
      haptic("success");
      setBackupDone(true);
    } catch {
      haptic("warning");
      setRestoreMsg({ ok: false, text: t("Yedek kaydedilemedi; tekrar deneyin.") });
    }
  }

  /** Seçilen yedek dosyasını okur ve doğrudan geri yükler */
  async function loadFile(file: File) {
    let text: string;
    try {
      text = await file.text();
    } catch {
      haptic("warning");
      setRestoreMsg({ ok: false, text: t("Metin geçerli bir yedek değil.") });
      return;
    }
    // Yükleme bu telefondaki kayıtların yerini alır (eşitlemeyle hesaba da yansır): önce sayılarıyla onay istenir
    try {
      const parsed = JSON.parse(text) as { parties?: unknown[]; transactions?: unknown[] };
      if (Array.isArray(parsed.parties) && Array.isArray(parsed.transactions)) {
        const ok = window.confirm(
          t("{n} kişi ve {m} işlem yedekten yüklenecek; bu telefondaki mevcut kayıtların yerini alacak. Devam edilsin mi?", {
            n: parsed.parties.length,
            m: parsed.transactions.length,
          }),
        );
        if (!ok) return;
      }
    } catch {
      /* geçersiz metin: hatası aşağıda gösterilir */
    }
    const error = onRestore(text);
    if (error) {
      haptic("warning");
      setRestoreMsg({ ok: false, text: t(error) });
      return;
    }
    haptic("success");
    setRestoreMsg({ ok: true, text: t("Yedek dosyası yüklendi, veriler geri döndü.") });
    setRestoreSheet(false);
  }

  /** Hesaptaki veriyi çekip geri yükler */
  async function pullFromAccount() {
    if (!onRestoreFromAccount) return;
    haptic("light");
    const error = await onRestoreFromAccount();
    if (error) {
      haptic("warning");
      setRestoreMsg({ ok: false, text: error });
      return;
    }
    haptic("success");
    setRestoreMsg({ ok: true, text: t("Hesaptaki veriler geri çekildi.") });
    setRestoreSheet(false);
  }

  const themeName = { dark: t("Koyu"), light: t("Açık"), system: t("Telefona göre") }[theme];
  const identity = account ? (isPhoneAccountEmail(account.email) ? "" : account.email) : "";

  return (
    <div className="cust-page">
      <PageHeader
        title={group ? groupTitle(group) : t("Ayarlar")}
        icon={ICON}
        onBack={group ? () => setGroup(null) : onBack}
        innerBack={group !== null}
      />
      <div className="stack settings-page">
        {group === null && (
          <>
            {account && (
              <div className="set-group">
                <Row
                  icon={ICONS.person}
                  tone="blue"
                  title={t("Hesabım")}
                  sub={identity || t("Profil, abonelik ve eşitleme")}
                  onClick={() => setGroup("hesap")}
                />
              </div>
            )}

            <h3 className="set-label">{t("Tercihler")}</h3>
            <div className="set-group">
              <Row icon={ICONS.globe} tone="purple" title={groupTitle("dil")} value={LANGUAGES.find((l) => l.code === language)?.native ?? ""} onClick={() => setGroup("dil")} />
              <Row
                icon={ICONS.coin}
                tone="green"
                title={t("Para birimi")}
                value={current.code === "XAU" ? `${t("gr")} · ${currencyName(current.code, current.name)}` : `${symbolFor(current, region)} ${current.code}`}
                onClick={() => {
                  setCurrencyQuery("");
                  setPickingCurrency(true);
                }}
              />
              <Row icon={ICONS.brush} tone="indigo" title={t("Görünüm")} value={themeName} onClick={() => setGroup("gorunum")} />
              <Row icon={ICONS.vibrate} tone="orange" title={t("Titreşim")}>
                <input
                  className="switch"
                  type="checkbox"
                  role="switch"
                  aria-label={t("Titreşim")}
                  checked={settings.haptics}
                  onChange={(e) => {
                    haptic("light");
                    set("haptics", e.target.checked);
                  }}
                />
              </Row>
              {lockInfo?.available && (
                <Row icon={ICONS.lock} tone="gray" title={lockInfo.faceId ? t("Face ID ile kilitle") : t("Touch ID / şifre ile kilitle")}>
                  <input
                    className="switch"
                    type="checkbox"
                    role="switch"
                    aria-label={t("Uygulama kilidi")}
                    checked={lockOn}
                    onChange={(e) => {
                      haptic("light");
                      void toggleLock(e.target.checked);
                    }}
                  />
                </Row>
              )}
            </div>

            <h3 className="set-label">{t("Veriler")}</h3>
            <div className="set-group">
              <Row icon={ICONS.download} tone="blue" title={t("Yedekleme al")} onClick={() => { haptic("light"); void downloadBackup(); }} />
              <Row icon={ICONS.upload} tone="teal" title={t("Geri yükle")} onClick={() => { haptic("light"); setRestoreMsg(null); setRestoreSheet(true); }} />
              <Row icon={ICONS.erase} tone="red" title={t("Tüm verileri sıfırla")} danger onClick={() => { haptic("warning"); setConfirmReset(true); }} />
            </div>
            <p className="set-foot">
              {account
                ? t("Verileriniz hesabınızda saklanır ve aynı hesapla girdiğiniz telefonlar arasında eşitlenir. İsterseniz ayrıca yedek dosyası alabilirsiniz.")
                : t("Veriler yalnızca bu tarayıcıda saklanır. Yedek alıp başka cihaza taşıyabilirsiniz.")}
            </p>
            {backupDone && <p className="form-success set-msg">{t("Yedek dosyası hazırlandı. Telefonunuza kaydedin.")}</p>}
            {restoreMsg && <p className={`${restoreMsg.ok ? "form-success" : "field-hint"} set-msg`} role="status">{restoreMsg.text}</p>}

            <h3 className="set-label">{t("Destek ve yasal")}</h3>
            <div className="set-group">
              <Row icon={ICONS.help} tone="green" title={t("Destek al")} onClick={onOpenSupport} />
              <Row icon={ICONS.shield} tone="gray" title={t("Gizlilik politikası")} onClick={onOpenPrivacy} />
              <Row icon={ICONS.doc} tone="gray" title={t("Kullanım koşulları")} onClick={onOpenTerms} />
            </div>

            {account && (
              <div className="set-group">
                <button type="button" className="set-plain is-danger" onClick={() => { haptic("warning"); setConfirmSignOut(true); }}>
                  {t("Çıkış yap")}
                </button>
              </div>
            )}
            <p className="set-version">Hesabım Muhasebe · {t("Sürüm {v}", { v: appVersion() })}</p>
          </>
        )}

        {group === "hesap" && (
          <>
        {!account && (
          <section className="card" aria-label={t("Hesap")}>
            <p className="card-empty">{t("Giriş yapılmadı")}</p>
          </section>
        )}
        {account && (
          <AccountCards session={account.session} onOpenPlans={onOpenPlans} onExpired={onSessionExpired} />
        )}
        {account && (
          <section className="card" aria-label={t("Eşitleme")}>
            <h2 className="card-title">{t("Eşitleme")}</h2>
            <p className="card-empty" role="status">
              {account.paused
                ? t("Veriler sıfırlandığı için eşitleme durduruldu. Yeni kayıtlarınız hesaba ve ekibe gitmiyor. Hesaptaki verileri çekince eşitleme yeniden başlar.")
                : account.status === "error"
                ? t("Eşitlenemedi; internet gelince yeniden denenecek.")
                : account.status === "syncing" || account.status === "loading"
                  ? t("Eşitleniyor…")
                  : account.lastSync
                    ? t("Son eşitleme: {time}", { time: account.lastSync.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) })
                    : t("Verileriniz hesabınızla eşitlenir; hesabınıza başka telefondan da giriş yapabilirsiniz.")}
            </p>
            <div className="card-actions">
              {account.paused ? (
                <button type="button" className="action-btn" onClick={() => void pullFromAccount()}>{t("Hesaptan çek")}</button>
              ) : (
                <button type="button" className="action-btn" onClick={account.onSync}>{t("Şimdi eşitle")}</button>
              )}
            </div>
            <p className="field-hint" role="status">{t("Sunucudaki durum")}: {remoteText ?? t("kontrol ediliyor…")}</p>
            {restoreMsg && <p className={restoreMsg.ok ? "form-success" : "field-hint"} role="status">{restoreMsg.text}</p>}
          </section>
        )}

        {SHOW_DEVICES && account && (
          <section className="card" aria-label={t("Bağlı cihazlar")}>
            <h2 className="card-title">{t("Bağlı cihazlar")}</h2>
            {devicesFailed && <p className="field-hint">{t("Cihazlar yüklenemedi.")}</p>}
            {!devices && !devicesFailed && <p className="card-empty">{t("Yükleniyor…")}</p>}
            {devices && (
              <ul className="device-list">
                {devices.map((d) => {
                  const online = nowMs - new Date(d.lastSeen).getTime() < 3 * 60_000;
                  return (
                    <li key={d.deviceId} className="device-row">
                      <span className={`device-dot ${online ? "is-online" : ""}`} aria-hidden="true" />
                      <span className="device-text">
                        <strong>
                          {d.label || t("Bilinmeyen cihaz")}
                          {d.deviceId === thisDevice && <span className="device-tag">{t("Bu cihaz")}</span>}
                        </strong>
                        <small>
                          {online
                            ? t("Şu anda açık")
                            : t("Son görülme: {time}", {
                                time: new Date(d.lastSeen).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
                              })}
                        </small>
                      </span>
                      {d.deviceId !== thisDevice && account?.session && (
                        <button
                          type="button"
                          className="device-remove"
                          onClick={async () => {
                            const r = await removeDevice(account.session!, d.deviceId);
                            if (r === true) setDevices((list) => (list ? list.filter((x) => x.deviceId !== d.deviceId) : list));
                          }}
                        >
                          {t("Kaldır")}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* Hesabı silmek hesap sayfasının en altındadır: kolay bulunur ama yanlışlıkla dokunulmaz */}
        {account && (
          <>
            <div className="set-group">
              <button type="button" className="set-plain is-danger" onClick={() => setConfirmDelete(true)}>
                {t("Hesabımı sil")}
              </button>
            </div>
            <p className="set-foot">{t("Hesabınız ve hesaptaki tüm verileriniz kalıcı olarak silinir. Etkin aboneliğinizi uygulama mağazasından ayrıca iptal etmeniz gerekir.")}</p>
          </>
        )}
          </>
        )}

        {group === "dil" && (
          <>
            <div className="set-group" role="radiogroup" aria-label={t("Dil")}>
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  role="radio"
                  aria-checked={l.code === language}
                  className="set-row"
                  onClick={() => {
                    haptic("success");
                    onLanguage(l.code);
                  }}
                >
                  <span className="set-flag" aria-hidden="true">{l.flag}</span>
                  <span className="set-text"><strong>{l.native}</strong></span>
                  {l.code === language && <span className="set-check" aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
            <p className="set-foot">{t("Uygulamanın dili bu telefonda değişir.")}</p>
          </>
        )}

        {group === "gorunum" && (
          <>
            <h3 className="set-label">{t("Tema")}</h3>
            <div className="set-group set-pad">
              <div className="seg" role="radiogroup" aria-label={t("Tema")}>
                {(
                  [
                    ["dark", t("Koyu")],
                    ["light", t("Açık")],
                    ["system", t("Telefona göre")],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={theme === value}
                    className={`seg-btn ${theme === value ? "is-active" : ""}`}
                    onClick={() => {
                      haptic("light");
                      setTheme(value);
                      setThemeChoice(value);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="set-foot">{onIOS() ? t("Telefona göre seçilirse iPhone'un açık/koyu görünümü izlenir.") : t("Telefona göre seçilirse telefonun açık/koyu görünümü izlenir.")}</p>

            <h3 className="set-label">{t("Yazı boyutu")}</h3>
            <div className="set-group set-pad">
              <TextSizePicker value={settings.textSize} onChange={(v) => set("textSize", v)} />
            </div>

            <h3 className="set-label">{t("Liste sıralaması")}</h3>
            <div className="set-group set-pad">
              <div className="seg" role="radiogroup" aria-label={t("Liste sıralaması")}>
                {(
                  [
                    ["name", t("A → Z")],
                    ["balance-asc", t("Küçükten büyüğe")],
                    ["balance-desc", t("Büyükten küçüğe")],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={settings.listSort === value}
                    className={`seg-btn ${settings.listSort === value ? "is-active" : ""}`}
                    onClick={() => {
                      haptic("light");
                      set("listSort", value);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="set-foot">{t("Müşteri ve tedarikçi listeleri bu sıraya göre dizilir.")}</p>
          </>
        )}
      </div>

      {restoreSheet && (
        <div className="action-backdrop" onClick={() => setRestoreSheet(false)}>
          <div className="action-sheet" role="dialog" aria-label={t("Geri yükle")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{t("Geri yükle")}</h2>
            <label className="action-btn is-center file-btn" onClick={() => haptic("light")}>
              {t("Dosya ekle")}
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  setRestoreSheet(false);
                  if (file) void loadFile(file);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            {account?.session && onRestoreFromAccount && (
              <button
                type="button"
                className="action-btn is-center"
                onClick={() => {
                  haptic("light");
                  setRestoreSheet(false);
                  void pullFromAccount();
                }}
              >
                {t("Hesaptan çek")}
              </button>
            )}
            <button type="button" className="action-btn is-center is-cancel" onClick={() => setRestoreSheet(false)}>
              {t("Vazgeç")}
            </button>
          </div>
        </div>
      )}

      {confirmSignOut && account && (
        <div className="action-backdrop" onClick={() => setConfirmSignOut(false)}>
          <div className="action-sheet is-centered" role="alertdialog" aria-label={t("Çıkış yap")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{t("Çıkış yap")}</h2>
            <p className="sheet-note">{t("Çıkış yapmak istediğinize emin misiniz? Verileriniz hesabınızda saklanır.")}</p>
            <button
              className="danger-btn"
              type="button"
              onClick={() => {
                haptic("warning");
                setConfirmSignOut(false);
                account.onSignOut();
              }}
            >
              {t("Çıkış yap")}
            </button>
            <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setConfirmSignOut(false)}>
              {t("Vazgeç")}
            </button>
          </div>
        </div>
      )}

      {pickingCurrency && (
        <div className="action-backdrop" onClick={() => setPickingCurrency(false)}>
          <div className="action-sheet currency-sheet" role="dialog" aria-label={t("Para birimi seç")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{t("Para birimi seç")}</h2>
            <input
              className="country-search"
              type="search"
              autoComplete="off"
              placeholder={t("Para birimi ara")}
              aria-label={t("Para birimi ara")}
              value={currencyQuery}
              onChange={(e) => setCurrencyQuery(e.target.value)}
            />
            <ul className="currency-list">
              {currencyRows.map(({ c, name }) => (
                <li key={c.code}>
                  <button
                    type="button"
                    className={`currency-option ${c.code === settings.currency ? "is-active" : ""}`}
                    aria-pressed={c.code === settings.currency}
                    onClick={() => {
                      haptic("success");
                      set("currency", c.code);
                      setPickingCurrency(false);
                    }}
                  >
                    <span className="currency-badge" aria-hidden="true">{c.code === "XAU" ? t("gr") : symbolFor(c, region)}</span>
                    <span className="setting-text">
                      <strong>{c.flag} {name}</strong>
                      <small>{c.code}</small>
                    </span>
                    {c.code === settings.currency && <span className="currency-check" aria-hidden="true">✓</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {confirmDelete && account && (
        <AccountDeleteDialog
          email={account.email}
          session={account.session}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            account.onDeleteAccount();
          }}
        />
      )}


      {confirmReset && account && (
        <AccountDeleteDialog
          email={account.email}
          session={account.session}
          title={t("Verileri silmek için şifrenizi girin")}
          phoneTitle={t("Verileri silmek için kodu girin")}
          note={t("Bu cihazdaki tüm kayıtlar, notlar ve ayarlar silinir. Hesabınızdaki veriler silinmez; hesaptan geri çekebilirsiniz.")}
          actionLabel={t("Tüm verileri sil")}
          onClose={() => setConfirmReset(false)}
          onConfirm={() => {
            setConfirmReset(false);
            onReset();
          }}
        />
      )}
      {confirmReset && !account && (
        <div className="action-backdrop" onClick={() => setConfirmReset(false)}>
          <div className="action-sheet is-centered" role="alertdialog" aria-label={t("Sıfırlama onayı")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{t("Tüm verileri sıfırlamak istediğinize emin misiniz?")}</h2>
            <p className="sheet-note">{t("Bu cihazdaki kayıtlar, notlar ve ayarlar silinir. Hesabınız açık kalır ve hesabınızdaki veriler cihaza geri gelir. Hesabınızdaki veriler silinmez. Bu işlem bu cihaz için geri alınamaz.")}</p>
            <button className="danger-btn" type="button" onClick={() => { haptic("warning"); setConfirmReset(false); onReset(); }}>
              {t("EVET, SIFIRLA")}
            </button>
            <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setConfirmReset(false)}>{t("Vazgeç")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
