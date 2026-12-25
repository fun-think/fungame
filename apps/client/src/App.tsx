import { useEffect } from "react";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { HashRouter, Route, Routes } from "react-router-dom";
import { AdModal } from "./components/AdModal";
import { AppLayout } from "./components/AppLayout";
import { ShareModal } from "./components/ShareModal";
import { setCurrentLocale, translate } from "./i18n/core";
import { GameDetailPage } from "./pages/GameDetailPage";
import { GamesPage } from "./pages/GamesPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlayPage } from "./pages/PlayPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RankingsPage } from "./pages/RankingsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { useAppStore } from "./store/appStore";
import { theme } from "./theme";

export default function App() {
  const boot = useAppStore((s) => s.boot);
  const locale = useAppStore((s) => s.settings.locale);

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    setCurrentLocale(locale);
    document.title = translate(locale, "app.title");
  }, [locale]);

  return (
    <MantineProvider theme={theme} forceColorScheme="dark">
      <Notifications position="top-right" limit={4} />
      <HashRouter>
        <Routes>
          <Route path="/play/:id" element={<PlayPage />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/games" element={<GamesPage />} />
            <Route path="/games/:id" element={<GameDetailPage />} />
            <Route path="/rankings" element={<RankingsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </HashRouter>
      <AdModal />
      <ShareModal />
    </MantineProvider>
  );
}