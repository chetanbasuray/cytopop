import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-500.css";
import "@fontsource/roboto-mono/latin-400.css";
import { CssBaseline } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadSkin, saveSkin, SkinContext, SKINS, type Skin } from "./theme";

function Root() {
  const [skin, setSkin] = useState<Skin>(loadSkin);
  const theme = (SKINS.find((s) => s.id === skin) ?? SKINS[0]!).theme;
  const choose = (s: Skin) => {
    saveSkin(s);
    setSkin(s);
  };
  return (
    <SkinContext.Provider value={{ skin, setSkin: choose }}>
      <ThemeProvider theme={theme} defaultMode="system" noSsr>
        <CssBaseline enableColorScheme />
        <App />
      </ThemeProvider>
    </SkinContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
