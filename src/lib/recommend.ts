import { Share } from "@capacitor/share";
import { getLanguage, t } from "./i18n";
import { onAndroid } from "./platform";

/**
 * Öneri mesajındaki bağlantı. Türkçede kendi indirme sayfamız: telefona göre nereye gideceği uygulama
 * güncellenmeden sunucudan değiştirilebilir. Bu sayfa Türkçe olduğu için diğer dillerde App Store açılır.
 */
function recommendUrl(): string {
  if (getLanguage() === "tr") return "https://hesabimmuhasebe.com/indir";
  return onAndroid() ? "https://hesabimmuhasebe.com" : "https://apps.apple.com/app/id6826814944";
}

export const recommendText = (): string =>
  t(
    "Müşterilerimin hesabını telefonda Hesabım Muhasebe ile tutuyorum. Kimin ne kadar borcu olduğunu hemen görüyorum, ekstreyi WhatsApp'tan gönderiyorum. Ücretsiz başlayabilirsin: {url}",
    { url: recommendUrl() },
  );

/**
 * Paylaşım penceresini açar; mesajı kime göndereceğini kullanıcı seçer. Pencere bu cihazda açılamıyorsa
 * mesaj panoya kopyalanır ("copied"). Kullanıcı vazgeçerse bir şey yapılmaz.
 */
export async function recommendApp(): Promise<"done" | "copied" | "failed"> {
  const text = recommendText();
  try {
    await Share.share({ text, dialogTitle: t("Esnaf arkadaşına öner") });
    return "done";
  } catch (error) {
    const reason = `${(error as Error)?.name ?? ""} ${(error as Error)?.message ?? ""}`;
    if (/cancel|abort/i.test(reason)) return "done";
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
