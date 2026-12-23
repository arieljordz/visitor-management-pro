import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);
