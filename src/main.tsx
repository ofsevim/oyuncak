import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import "./index.css";
import "./styles/game-garden.css";
import { initErrorTracking, logger } from "./lib/logger";
import { removeNativeWebCache, SERVICE_WORKER_UPDATE_EVENT, watchForServiceWorkerUpdate } from "./utils/serviceWorkerUpdate";

declare global {
  interface Window {
    __appLoadTimer?: number;
  }
}

/**
 * Env doğrulaması başarısız olursa (firebase.ts veya env.ts içinde fırlatılır),
 * kullanıcıya sessiz bir boş ekran göstermek yerine net bir hata göster.
 */
function showFatalError(message: string) {
  const loader = document.getElementById("app-loader");
  const container = document.createElement("div");
  container.style.cssText = "padding:2rem;text-align:center;max-width:480px;margin:0 auto;color:#ff6b6b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";

  const icon = document.createElement("div");
  icon.style.cssText = "font-size:3rem;margin-bottom:1rem";
  icon.textContent = "⚠️";
  const title = document.createElement("h1");
  title.style.cssText = "font-size:1.25rem;color:#fff;margin-bottom:0.75rem";
  title.textContent = "Yapılandırma Hatası";
  const detail = document.createElement("p");
  detail.style.cssText = "font-size:0.9rem;color:#cbd5e1;line-height:1.6";
  detail.textContent = message;
  const retry = document.createElement('button');
  retry.textContent = 'Yeniden dene';
  retry.style.cssText = 'margin-top:1rem;padding:0.75rem 1.25rem;border-radius:12px;cursor:pointer';
  retry.onclick = () => window.location.reload();
  container.append(icon, title, detail, retry);

  (loader ?? document.body).replaceChildren(container);
}

async function bootstrap() {
  try {
    initErrorTracking();
    // Module evaluation errors must be caught before mounting React.
    await import("./lib/env");
    const { default: App } = await import("./App");

    if (window.__appLoadTimer) {
      clearTimeout(window.__appLoadTimer);
    }

    const loader = document.getElementById("app-loader");
    if (loader) loader.remove();

    createRoot(document.getElementById("root")!).render(<App />);
    warmFirebaseInBackground();

    if (Capacitor.isNativePlatform()) {
      void removeNativeWebCache(import.meta.env.BASE_URL)
        .catch((err) => logger.warn("Native service worker cleanup failed", { err: String(err) }));
    } else if (import.meta.env.PROD && "serviceWorker" in navigator) {
      const registerServiceWorker = () => {
        navigator.serviceWorker
          .register(`${import.meta.env.BASE_URL}sw.js`, {
            // SW dosyasını her zaman ağdan çek, HTTP cache'i bypass et
            updateViaCache: "none",
          })
          .then((registration) => {
            watchForServiceWorkerUpdate(
              registration,
              () => Boolean(navigator.serviceWorker.controller),
              () => window.dispatchEvent(new Event(SERVICE_WORKER_UPDATE_EVENT)),
            );
            // Her 30 dakikada bir güncelleme kontrolü yap
            setInterval(() => void registration.update().catch(() => {}), 30 * 60 * 1000);
          })
          .catch((err) => logger.warn("Service worker register failed", { err: String(err) }));

        // Kullanıcı güncellemeyi onaylayınca yeni worker kontrolü alır.
        let reloading = false;
        let hadController = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (!hadController) {
            hadController = true;
            return;
          }
          if (reloading) return;
          reloading = true;
          window.location.reload();
        });
      };
      if (document.readyState === "complete") registerServiceWorker();
      else window.addEventListener("load", registerServiceWorker, { once: true });
    }
  } catch (err) {
    if (window.__appLoadTimer) clearTimeout(window.__appLoadTimer);
    const msg = err instanceof Error ? err.message : "Bilinmeyen başlatma hatası";
    showFatalError(msg);
    logger.error("Bootstrap failed", err);
  }
}

function warmFirebaseInBackground() {
  const syncScores = async () => {
    try {
      // highScores Firebase'i yalnızca gerçekten gönderilecek bir skor varsa yükler.
      const { syncExistingScores } = await import("@/utils/highScores");
      await syncExistingScores();
    } catch (err) {
      logger.warn("Firebase warm-up failed", { err: String(err) });
    }
  };

  // İlk oyun etkileşimiyle ağ/JS ayrıştırma işinin çakışmasını önle.
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => void syncScores(), { timeout: 10_000 });
  } else {
    window.setTimeout(() => void syncScores(), 5_000);
  }
}

bootstrap();
