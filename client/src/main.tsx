import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { installLocalApi, loadData, requestPersistentStorage } from "./lib/localApi";

// All data lives on this device; answer the app's /api requests locally.
installLocalApi();
loadData();
requestPersistentStorage();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((e) => console.warn("Offline support unavailable", e));
  });
}

createRoot(document.getElementById("root")!).render(<App />);
