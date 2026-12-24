import { useEffect } from "react";
import { funnelStep } from "../lib/funnel";
import { getLanguage, t } from "../lib/i18n";

/**
 * İlk açılış: uygulamanın kendi ana ekranı arkada (boş işletmeyle, canlı) açıktır; üstünde hafif bir perde ve
 * altta üç seçenekli panel durur. Üye ol'a basınca panel kalkar ve aynı ekranda ilk müşteri rehberi başlar.
 */
export default function WelcomeSheet({
  onSignup,
  onSignin,
  onJoin,
}: {
  onSignup: () => void;
  onSignin: () => void;
  onJoin: () => void;
}) {
  // Ölçüm: açılış ekranı görüldü (kurulum başına bir kez; kişisel veri gönderilmez)
  useEffect(() => {
    funnelStep("karsilama");
  }, []);
  return (
    <div className="ws" role="dialog" aria-modal="true" aria-label={t("Müşterilerinizi tek yerden takip edin")}>
      <div className="ws-panel">
        <img className="ws-brand" src="/app-icon-192.png" alt="" />
        <h1 className="ws-title">{t("Müşterilerinizi tek yerden takip edin")}</h1>
        <p className="ws-lead">{t("Müşteri ve tedarikçilerinizin alacak ve borç bakiyelerini anında görün.")}</p>
        <button
          type="button"
          className="primary-btn ws-signup"
          data-track="karsilama-uye"
          onClick={() => {
            funnelStep("karsilama:uye", false);
            onSignup();
          }}
        >
          {t("Üye ol").toLocaleUpperCase(getLanguage())}
        </button>
        <button
          type="button"
          className="ob-second-btn ws-signin"
          data-track="karsilama-giris"
          onClick={() => {
            funnelStep("karsilama:giris", false);
            onSignin();
          }}
        >
          {t("GİRİŞ YAP")}
        </button>
        <button
          type="button"
          className="help-link ws-join"
          data-track="karsilama-ekip"
          onClick={() => {
            funnelStep("karsilama:ekip", false);
            onJoin();
          }}
        >
          {t("Ekibe katıl")}
        </button>
      </div>
    </div>
  );
}
