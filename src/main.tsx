import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/vazirmatn";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-arabic";
import "@fontsource-variable/noto-naskh-arabic";
import "./styles.css";
import { init } from "./storage";
import ProfileGate from "./ProfileGate";

async function bootstrap() {
  try {
    await init();
  } catch {
    // the app still opens; directory/version are decorative
  }
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <ProfileGate />
    </StrictMode>,
  );
}

void bootstrap();
