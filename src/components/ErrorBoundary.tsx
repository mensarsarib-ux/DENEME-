import { Component, type ReactNode } from "react";
import { t } from "../lib/i18n";
import { saveTextFile } from "../lib/saveBackup";

/**
 * Beklenmedik bir hata uygulamayı çökertirse beyaz ekran yerine kurtarma ekranı gösterilir.
 * Kayıtlar telefonda durur; kullanıcı verilerini dosya olarak indirebilir ya da uygulamayı yeniden yükleyebilir.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("uygulama hatası", error);
  }

  /** Telefondaki bütün Hesabım verisini tek dosya olarak kaydeder (destek ve kurtarma için) */
  private async download() {
    const data: Record<string, unknown> = {};
    try {
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith("hesabim:v1:")) continue;
        const raw = localStorage.getItem(k);
        try {
          data[k] = raw ? JSON.parse(raw) : null;
        } catch {
          data[k] = raw;
        }
      }
    } catch {
      /* depolama okunamıyorsa boş dosya */
    }
    try {
      await saveTextFile(
        `hesabim-kurtarma-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify({ kurtarma: 1, savedAt: new Date().toISOString(), data }, null, 2),
      );
    } catch {
      /* kaydedilemezse kullanıcı tekrar deneyebilir */
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="error-screen" role="alert">
        <h1>{t("Bir sorun oluştu")}</h1>
        <p>{t("Uygulama beklenmedik bir hatayla karşılaştı. Kayıtlarınız bu telefonda duruyor.")}</p>
        <button type="button" className="primary-btn" onClick={() => window.location.reload()}>
          {t("Yeniden dene")}
        </button>
        <button type="button" className="action-btn" onClick={() => void this.download()}>
          {t("Verilerimi indir")}
        </button>
      </div>
    );
  }
}
