import React from "react";
import { APropos } from "./pages/APropos";
import { AtelierSlideForge } from "./atelier/AtelierSlideForge";
import { DICT, LangContext, lireLangueInitiale, sauvegarderLangue, useLang, type Lang } from "./i18n";
import { PAGES, pageDepuisAdresse } from "./outils";
import { PageHistorique } from "./pages/Historique";
import {
  type Page,
  type Sante,
  type EtatIA,
  type ChoixModeleIA,
  type HistoryEntry,
  type DemandeOuvertureHistorique,
} from "./types";

export const App: React.FC = () => {
  const [page, setPage] = React.useState<Page>(pageDepuisAdresse);
  const [sante, setSante] = React.useState<Sante | null>(null);
  const [ia, setIa] = React.useState<EtatIA | null>(null);
  const [lang, setLangState] = React.useState<Lang>(lireLangueInitiale);
  const [historiqueRev, setHistoriqueRev] = React.useState(0);
  const [historiqueActifId, setHistoriqueActifId] = React.useState<string | null>(null);
  const [demandeOuverture, setDemandeOuverture] = React.useState<DemandeOuvertureHistorique | null>(null);

  const setLang = React.useCallback((next: Lang) => {
    setLangState(next);
    sauvegarderLangue(next);
    document.documentElement.lang = next;
  }, []);

  React.useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  React.useEffect(() => {
    const suivre = () => setPage(pageDepuisAdresse());
    window.addEventListener("hashchange", suivre);
    fetch("/health").then((r) => r.json()).then(setSante).catch(() => undefined);
    fetch("/api/ia").then((r) => r.json()).then(setIa).catch(() => setIa({ configure: false }));
    return () => window.removeEventListener("hashchange", suivre);
  }, []);

  const choisirModele = React.useCallback(async (choix: ChoixModeleIA) => {
    const reponse = await fetch("/api/ia/modele", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(choix ?? { connexion: null, modele: null }),
    });
    const donnees = await reponse.json();
    if (!reponse.ok) {
      throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Could not change the AI model.");
    }
    setIa(donnees);
  }, []);

  const nom = sante?.name ?? "SlideForge";
  React.useEffect(() => {
    document.title = nom;
  }, [nom]);

  const ouvrirDepuisHistorique = React.useCallback((entry: HistoryEntry, mode: "atelier" | "presenter") => {
    setHistoriqueActifId(entry.id);
    setDemandeOuverture((prev) => ({ entry, mode, seq: (prev?.seq ?? 0) + 1 }));
    window.location.hash = "#/";
    setPage("atelier");
  }, []);

  const t = DICT[lang];
  const ctxValue = React.useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return (
    <LangContext.Provider value={ctxValue}>
      <div className="min-h-screen bg-bg text-ink-body">
        <header className="nn-appbar sticky top-0 z-10">
          <a className="nn-appbar-brand" href="#/">
            <img className="nn-appbar-icon" src="/icone.svg" alt="" />
            {nom}
          </a>
          <nav className="nn-appbar-nav" aria-label={t.nav.mainAria}>
            {PAGES.map((p) => (
              <a
                key={p.id}
                className="nn-appbar-tab"
                href={p.href}
                aria-current={page === p.id ? "page" : undefined}
              >
                {p.id === "atelier" ? t.nav.atelier : t.nav.historique}
              </a>
            ))}
          </nav>
          <div className="nn-appbar-tools">
            <div className="nn-segmented" role="group" aria-label={t.nav.langAria}>
              <button type="button" aria-pressed={lang === "fr"} onClick={() => setLang("fr")}>
                FR
              </button>
              <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
                EN
              </button>
            </div>
            <BoutonTheme />
            <a
              href={page === "a-propos" ? "#/" : "#/a-propos"}
              className={`nn-icon-btn ${page === "a-propos" ? "bg-accent-soft text-accent" : ""}`}
              aria-label={t.nav.aPropos}
              title={t.nav.aPropos}
              aria-current={page === "a-propos" ? "page" : undefined}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
            </a>
          </div>
        </header>

        <main className="mx-auto flex max-w-[1280px] flex-col gap-6 px-6 py-8">
          <div className={page === "atelier" ? "flex flex-col gap-6" : "hidden"}>
            <AtelierSlideForge
              ia={ia}
              onChoisirModele={choisirModele}
              historiqueActifId={historiqueActifId}
              onHistoriqueActifChange={setHistoriqueActifId}
              onHistoriqueModifie={() => setHistoriqueRev((r) => r + 1)}
              demandeOuverture={demandeOuverture}
            />
          </div>
          {page === "historique" && (
            <PageHistorique
              revision={historiqueRev}
              actifId={historiqueActifId}
              onOuvrir={ouvrirDepuisHistorique}
              onSupprime={(id) => {
                if (historiqueActifId === id) setHistoriqueActifId(null);
              }}
            />
          )}
          {page === "a-propos" && <APropos sante={sante} ia={ia} />}
        </main>
      </div>
    </LangContext.Provider>
  );
};

const BoutonTheme: React.FC = () => {
  const { t } = useLang();
  const [sombre, setSombre] = React.useState(() => window.NightNavy?.current() === "dark");
  React.useEffect(() => {
    const suivre = () => setSombre(window.NightNavy.current() === "dark");
    document.documentElement.addEventListener("nn-themechange", suivre);
    return () => document.documentElement.removeEventListener("nn-themechange", suivre);
  }, []);
  return (
    <button
      type="button"
      className="nn-icon-btn"
      onClick={() => window.NightNavy.toggle()}
      aria-label={sombre ? t.nav.toLight : t.nav.toDark}
      title={t.nav.toggleTheme}
    >
      {sombre ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
};
