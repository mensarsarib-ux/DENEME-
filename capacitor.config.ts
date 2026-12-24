import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.mensar.hesabim",
  appName: "Hesabım",
  webDir: "dist",
  ios: {
    // Web katmanı ekranın tamamına (güvenli alanların altına) yayılır; içerik güvenli alan boşlukları CSS ile yönetilir
    contentInset: "never",
  },
  plugins: {
    // Klavye açılınca web görünümü küçülmesin; giriş paneli klavye yüksekliği kadar kendisi yukarı kalkar
    Keyboard: { resize: "none" },
    // Telefon numarasını SMS koduyla doğrulamak için (Firebase); yalnızca telefon sağlayıcısı yüklenir
    FirebaseAuthentication: { skipNativeAuth: false, providers: ["phone"] },
    // Bildirimler: uygulama açıkken gelen bildirim de ekranda gösterilir
    FirebaseMessaging: { presentationOptions: ["badge", "sound", "alert"] },
  },
};

export default config;
