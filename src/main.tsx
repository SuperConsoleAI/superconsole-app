import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { initBrowserBridge } from "./lib/browser-bridge";
import { api } from "./lib/api";
import { router } from "./router";
import "./index.css";

initBrowserBridge();

// Item 3: Push triggers on 10s focus loss: fire only in the Tauri desktop window, never in the phone web remote
const isTauriDesktop =
  typeof window !== "undefined" &&
  Boolean((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__);

if (isTauriDesktop) {
  let focusLossTimer: ReturnType<typeof setTimeout> | null = null;
  window.addEventListener("blur", () => {
    if (focusLossTimer) clearTimeout(focusLossTimer);
    focusLossTimer = setTimeout(() => {
      api.triggerDeviceSync().catch(() => {});
    }, 10_000);
  });
  window.addEventListener("focus", () => {
    if (focusLossTimer) {
      clearTimeout(focusLossTimer);
      focusLossTimer = null;
    }
  });
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <RouterProvider router={router} />,
);

