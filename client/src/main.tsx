import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "./index.css";
import { listenForInstallPrompt } from "./lib/installPrompt";
import { API_BASE_URL } from "./lib/api";
import { watchDataVersion } from "./lib/dataVersion";
import { registerServiceWorker } from "./registerServiceWorker";

// Before rendering: the browser can offer installation before React mounts.
listenForInstallPrompt();
registerServiceWorker();
watchDataVersion(API_BASE_URL);

createRoot(document.getElementById("root")!).render(<App />);
