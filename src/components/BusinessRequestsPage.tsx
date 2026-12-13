import { useEffect, useState } from "react";
import {
  decideJoin,
  teamPeople,
  listChangeNotices,
  listPendingRequests,
  loadSession,
  myBusinesses,
  markChangeNoticesRead,
  type ChangeNotice,
  type PendingRequest, displayIdentity } from "../lib/cloud";
import { locale, t } from "../lib/i18n";
import { canAddTeamMember } from "../lib/plan";
import { haptic } from "../lib/haptics";
import { SUPPORT_ICON } from "../lib/menu";
import PageHeader from "./PageHeader";

/** Bildirimler: yetkili olduğu işletmelere gelen katılma isteklerini onaylar ya da reddeder */
export default function BusinessRequestsPage({ onBack }: { onBack: () => void }) {
  const session = loadSession();
  const [items, setItems] = useState<PendingRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [changes, setChanges] = useState<ChangeNotice[]>([]);
  // Onaylanan istek için işletme seçimi: yetkilinin işletmeleri ve üyenin göreceği işaretli olanlar
  const [picking, setPicking] = useState<{ requestId: string; options: { id: string; name: string }[]; chosen: string[] } | null>(null);

  async function refresh() {
    if (!session) {
      setItems([]);
      return;
    }
    try {
      const res = await listPendingRequests(session);
      if (res === "expired") {
        setFailed(true);
        return;
      }
      setItems(res);
      const notices = await listChangeNotices(session);
      if (Array.isArray(notices)) setChanges(notices);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    void refresh();
    // Sayfa açıkken yeni istekler yarım dakikada bir kontrol edilir
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Onayla: ekip sınırı uygunsa yetkilinin işletmeleri listelenir; seçim yapılınca onay gönderilir */
  async function startApprove(item: PendingRequest) {
    if (!session) return;
    setBusyId(item.request_id);
    setNotice(null);
    try {
      const people = await teamPeople(session);
      if (Array.isArray(people) && !canAddTeamMember(people.length)) {
        setNotice(t("Ekip sınırına ulaşıldı. Sınırsız ekip için Premium'a geçin."));
        return;
      }
      const list = await myBusinesses(session);
      if (list === "expired") return setFailed(true);
      const options = list.filter((b) => b.role === "owner").map((b) => ({ id: b.businessId, name: b.name }));
      if (options.length === 0) {
        setNotice(t("Yetkili olduğunuz bir işletme bulunamadı."));
        return;
      }
      // Tek işletme olsa bile onay öncesi kişi ve işletme gösterilir; yanlış onay engellenir
      // Başlangıçta yalnızca katılmak istediği işletme işaretlidir
      setPicking({ requestId: item.request_id, options, chosen: [item.business_id] });
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }

  async function decide(item: PendingRequest, approve: boolean, only?: string[]) {
    if (!session) return;
    setBusyId(item.request_id);
    try {
      const res = await decideJoin(session, item.request_id, approve, only && only.length > 0 ? only : undefined);
      if (res === "limit") {
        setNotice(t("Ekip sınırına ulaşıldı. Sınırsız ekip için Premium'a geçin."));
        return;
      }
      if (res === true) {
        haptic(approve ? "success" : "light");
        setPicking(null);
        setItems((list) => (list ? list.filter((x) => x.request_id !== item.request_id) : list));
      }
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="cust-page">
      <PageHeader title={t("Bildirimler")} subtitle={`${t("Değişiklikler")} · ${t("Katılma istekleri")}`} icon={SUPPORT_ICON} onBack={onBack} />
      <div className="stack">
        <section className="card" aria-label={t("Değişiklik bildirimleri")}>
          <h2 className="card-title">{t("DEĞİŞİKLİKLER")}</h2>
          {changes.length === 0 && <p className="card-empty">{t("Yeni değişiklik yok.")}</p>}
          {changes.map((c) => (
            <div key={c.id} className="request-row">
              <div className="request-text">
                {/* Sunucunun yazdığı sabit Türkçe cümleler burada çevrilir; üyenin kendi dilinde yazdığı ayrıntı olduğu gibi kalır */}
                <small>{t(c.message)}</small>
                <small>{new Date(c.created_at).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
              </div>
            </div>
          ))}
          {changes.length > 0 && (
            <button
              type="button"
              className="help-link"
              onClick={async () => {
                if (!session) return;
                const r = await markChangeNoticesRead(session);
                if (r === true) setChanges([]);
              }}
            >
              {t("Hepsini okundu işaretle")}
            </button>
          )}
        </section>

        <section className="card" aria-label={t("Katılma istekleri")}>
          {failed && <p className="form-error" role="alert">{t("Bildirimler yüklenemedi.")}</p>}
          {notice && <p className="form-error" role="alert">{notice}</p>}
          {!failed && items === null && <p className="card-empty">{t("Yükleniyor…")}</p>}
          {items && items.length === 0 && <p className="card-empty">{t("Bekleyen bildirim yok.")}</p>}
          {items &&
            items.map((item) => (
              <div key={item.request_id} className="request-row">
                <div className="request-text">
                  <strong>{displayIdentity(item.requester_email)}</strong>
                  <small>{t("{name} işletmenize katılmak istiyor", { name: item.business_name })}</small>
                </div>
                {picking?.requestId === item.request_id ? (
                  <div className="request-pick">
                    <p className="request-pick-title">{t("Hangi işletmeleri görsün?")}</p>
                    {picking.options.map((o) => (
                      <label key={o.id} className="setting-row">
                        <span className="setting-text">
                          <strong>{o.name}</strong>
                          <small>{picking.chosen.includes(o.id) ? t("Görebilir") : t("Göremez")}</small>
                        </span>
                        <input
                          type="checkbox"
                          checked={picking.chosen.includes(o.id)}
                          onChange={(e) => {
                            haptic("light");
                            const on = e.target.checked;
                            setPicking((p) =>
                              p && { ...p, chosen: on ? [...p.chosen, o.id] : p.chosen.filter((x) => x !== o.id) },
                            );
                          }}
                        />
                      </label>
                    ))}
                    <div className="request-actions">
                      <button
                        type="button"
                        className="request-approve"
                        disabled={busyId === item.request_id || picking.chosen.length === 0}
                        onClick={() => decide(item, true, picking.chosen)}
                      >
                        {t("Onayla")}
                      </button>
                      <button type="button" className="request-reject" disabled={busyId === item.request_id} onClick={() => setPicking(null)}>
                        {t("Vazgeç")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="request-actions">
                    <button type="button" className="request-approve" disabled={busyId === item.request_id} onClick={() => startApprove(item)}>
                      {t("Onayla")}
                    </button>
                    <button type="button" className="request-reject" disabled={busyId === item.request_id} onClick={() => decide(item, false)}>
                      {t("Reddet")}
                    </button>
                  </div>
                )}
              </div>
            ))}
        </section>
      </div>
    </div>
  );
}
