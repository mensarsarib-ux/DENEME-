/**
 * Giriş noktası. index.html hem tanıtım sitesini hem uygulamayı taşır; hangisinin açılacağına index.html'in
 * başındaki küçük betik karar verir (window.__HESABIM_APP__):
 * - Telefon uygulaması (iOS/Android), /app adresi, şifre sıfırlama dönüşü ve daha önce uygulamayı açmış ziyaretçi: uygulama.
 * - Diğer herkes: tanıtım sitesi. Uygulamanın kodu ve stilleri hiç yüklenmez (site hızlı açılır).
 */
declare global {
  interface Window {
    __HESABIM_APP__?: boolean;
  }
}

if (window.__HESABIM_APP__ !== false) {
  void import("./boot");
}

export {};
