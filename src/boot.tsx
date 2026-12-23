import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import AppLock from "./components/AppLock";
import Guide from "./components/Guide";
import ErrorBoundary from "./components/ErrorBoundary";
import "./styles.css";
import { applyTheme } from "./lib/theme";
import { initLanguage } from "./lib/i18n";
import { keepAppFixedWhileKeyboard } from "./lib/keepScroll";
import { initTapTrack } from "./lib/tapTrack";
import { initFunnel } from "./lib/funnel";
import { initInstall } from "./lib/install";

// Tema ilk çizimden önce uygulanır ki ekran bir an yanlış renkte görünmesin
applyTheme();
keepAppFixedWhileKeyboard();
initTapTrack();
// İlk kurulum adımlarının ölçümü (yalnızca yeni kurulumlarda kayıt gönderir)
initFunnel();
// Bilgisayarda "uygulama olarak yükle" (yalnızca web)
initInstall();

// Seçili dilin sözlüğü yüklenince çizilir (Türkçe ve İngilizce beklemeden hazırdır)
void initLanguage().then(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
        <Guide />
        <AppLock />
      </ErrorBoundary>
    </StrictMode>,
  ),
);
