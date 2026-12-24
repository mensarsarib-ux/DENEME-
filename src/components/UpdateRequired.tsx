import { t } from "../lib/i18n";
import { storeUrl } from "../lib/appConfig";

/**
 * Zorunlu güncelleme ekranı: sunucudaki en düşük derleme numarasından eski telefon uygulamasında açılır.
 * Kayıtlara dokunulmaz; kişi güncelleyince kaldığı yerden devam eder.
 */
export default function UpdateRequired() {
  return (
    <div className="update-required" role="alertdialog" aria-modal="true" aria-labelledby="update-title">
      <img className="update-logo" src="/logo.svg" alt="" />
      <h1 id="update-title">{t("Güncelleme gerekli")}</h1>
      <p>{t("Uygulamayı kullanmaya devam etmek için son sürüme güncelleyin. Kayıtlarınız korunur.")}</p>
      <a className="primary-btn update-btn" href={storeUrl()} target="_blank" rel="noopener noreferrer" data-track="zorunlu-guncelle">
        {t("Güncelle")}
      </a>
    </div>
  );
}
