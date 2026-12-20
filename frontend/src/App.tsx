import React from "react";
import { DICT, LangContext, lireLangueInitiale, sauvegarderLangue, useLang, type Lang } from "./i18n";
import {
  MIME_IMAGE_GALERIE,
  SlideCanvas,
  type BgPattern,
  type CardStyle,
  type ChartDataItem,
  type CustomTheme,
  type DeckStyle,
  type DeckTransition,
  type Slide,
  type SlideLayout,
  type SlideTheme,
} from "./SlideCanvas";

type Page = "atelier" | "historique" | "a-propos";
type Etape = 1 | 2;
type AudiencePreset = "direction" | "equipe" | "client";
type DurationMinutes = 5 | 15 | 30;

interface SlideUI extends Slide {
  _uid: string;
}

interface StoryboardUI {
  title: string;
  subtitle: string;
  slides: SlideUI[];
  // Fil rouge du plan narratif (non enregistré dans l'historique)
  key_message?: string;
  audience_action?: string;
}

type ThemeMode = "auto" | "dark" | "light";
const MODES_THEME: ThemeMode[] = ["auto", "dark", "light"];

interface Sante {
  name: string;
  version: string;
}

interface EtatIA {
  configure: boolean;
  connexion?: string;
  modele?: string;
  local?: boolean;
}

interface ImageExtrait {
  id: string;
  name: string;
  width: number;
  height: number;
  data_url: string;
}

interface ExtractionInfo {
  filename: string;
  words: number;
  characters: number;
  imagesCount: number;
}

interface ProjetSlideForge {
  format: 1;
  app: "slideforge";
  saved_at: string;
  storyboard: { title: string; subtitle: string; slides: Slide[] };
  style: DeckStyle;
  custom_accent?: string;
  custom_theme_id?: string | null;
  custom_theme?: CustomTheme | null;
  transition: DeckTransition;
  progressive_reveal: boolean;
  audience_preset?: AudiencePreset;
  audience_note?: string;
  duration_minutes?: DurationMinutes;
  markdown?: string;
  gallery?: ImageExtrait[];
}

interface HistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  created_at: string;
  updated_at: string;
  slides: Slide[];
  style: DeckStyle;
  custom_accent?: string | null;
  custom_theme_id?: string | null;
  custom_theme?: CustomTheme | null;
  transition: DeckTransition;
  progressive_reveal: boolean;
  audience_preset?: AudiencePreset | null;
  audience_note?: string;
  duration_minutes?: number;
  markdown?: string;
  gallery?: ImageExtrait[];
  language?: Lang;
}

interface HistorySummary {
  id: string;
  title: string;
  subtitle: string;
  created_at: string;
  updated_at: string;
  slide_count: number;
  appendix_count: number;
  style: DeckStyle;
  custom_accent?: string | null;
  custom_theme_name?: string | null;
  custom_theme?: CustomTheme | null;
  duration_minutes: number;
  audience_preset?: AudiencePreset | null;
  language: Lang;
  preview_slide: Slide;
}

interface DemandeOuvertureHistorique {
  entry: HistoryEntry;
  mode: "atelier" | "presenter";
  seq: number;
}

const MIME_SLIDE_DND = "application/x-slideforge-slide";

let _uidSeq = 1;
const genererUid = (): string => `sf-slide-${Date.now().toString(36)}-${_uidSeq++}`;

const attacherUids = (board: { title?: string; subtitle?: string; slides: Slide[] }): StoryboardUI => {
  const brutes = board.slides.map((s) => ({
    ...s,
    _uid: (s as Partial<SlideUI>)._uid || genererUid(),
  }));
  const principales = brutes.filter((s) => !s.is_appendix);
  const annexes = brutes.filter((s) => s.is_appendix);
  const ordonnees = principales.length > 0 ? [...principales, ...annexes] : brutes.map((s) => ({ ...s, is_appendix: false }));
  return {
    title: board.title || "Présentation SlideForge",
    subtitle: board.subtitle || "",
    slides: ordonnees,
  };
};

const nettoyerSlidesPourApi = (slides: SlideUI[]): Slide[] =>
  slides.map((slide) => {
    const { _uid, ...propre } = slide;
    void _uid;
    return propre;
  });

const lireCouleurPrimaireNightNavy = (): string => {
  try {
    const val = getComputedStyle(document.documentElement).getPropertyValue("--nn-primary").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) return val.toUpperCase();
  } catch {
    // environnement sans DOM calculé
  }
  return "#0F1D96";
};

const PAGES: { id: "atelier" | "historique"; href: string }[] = [
  { id: "atelier", href: "#/" },
  { id: "historique", href: "#/historique" },
];

const LAYOUTS: { value: SlideLayout; label: string }[] = [
  { value: "hero_title", label: "Hero · Titre" },
  { value: "big_stat", label: "Big Stat · Chiffre" },
  { value: "scale_bars", label: "Scale Bars · Comparaison barres" },
  { value: "donut_metric", label: "Donut Metric · Jauge %" },
  { value: "sparkline_trend", label: "Sparkline · Courbe tendance" },
  { value: "custom_visual", label: "Custom Visual · Schéma SVG libre" },
  { value: "contrast", label: "Contrast · Avant / Après" },
  { value: "three_pillars", label: "Three Pillars · 3 piliers" },
  { value: "split_visual", label: "Split Visual · Texte + Image" },
  { value: "full_bleed_image", label: "Full Bleed · Plein écran" },
  { value: "timeline", label: "Timeline · Jalons" },
  { value: "quote", label: "Quote · Citation" },
  { value: "takeaway", label: "Takeaway · Conclusion" },
];

const LAYOUTS_CHART: SlideLayout[] = ["scale_bars", "donut_metric", "sparkline_trend"];

const AUDIENCES: { value: AudiencePreset; label: string; detail: string }[] = [
  { value: "direction", label: "Direction", detail: "Très synthétique, ROI & décisions" },
  { value: "equipe", label: "Équipe projet", detail: "Process, jalons & livrables" },
  { value: "client", label: "Client", detail: "Bénéfices, preuves & réassurance" },
];

const DUREES: { value: DurationMinutes; label: string; slidesCible: number; detail: string }[] = [
  { value: 5, label: "5 min", slidesCible: 6, detail: "5–6 slides · rythmé" },
  { value: 15, label: "15 min", slidesCible: 11, detail: "10–12 slides · équilibré" },
  { value: 30, label: "30 min", slidesCible: 18, detail: "16–20 slides · approfondi" },
];

const STYLES_DECK: { value: DeckStyle; label: string; description: string }[] = [
  { value: "midnight", label: "Tech Slate", description: "Bleu nuit profond & accent indigo/cyan" },
  { value: "editorial", label: "Éditorial Crème", description: "Titres serif, papier ivoire & argile" },
  { value: "monochrome", label: "Bold Contrast", description: "Noir/blanc pur & accent rouge vermillon" },
  { value: "emerald", label: "Émeraude Impact", description: "Vert profond, menthe claire & teintes impact" },
  { value: "cyber", label: "Néon Studio", description: "Obsidienne, violet électrique & cyan" },
  { value: "corporate", label: "Sobre", description: "Palette sobre avec couleur de marque personnalisée" },
];

const TRANSITIONS_DECK: { value: DeckTransition; label: string }[] = [
  { value: "morph", label: "Morphing fluide (mots-clés)" },
  { value: "cinematic", label: "Cinématique (profondeur)" },
  { value: "slide", label: "Glissement latéral" },
  { value: "zoom", label: "Zoom dynamique" },
  { value: "fade", label: "Fondu épuré" },
];

const POLICES_SYSTEME: { label: string; value: string }[] = [
  {
    label: "Sans-serif géométrique (Inter / Système)",
    value: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
  },
  {
    label: "Sans-serif humaniste (Avenir / Segoe)",
    value: '"Avenir Next", "Avenir", "Segoe UI", -apple-system, sans-serif',
  },
  {
    label: "Serif éditorial (Georgia / Iowan)",
    value: '"Georgia", "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif',
  },
  {
    label: "Serif classique (Baskerville / Palatino)",
    value: '"Baskerville", "Palatino", "Book Antiqua", Georgia, serif',
  },
  {
    label: "Monospace technique (SF Mono / Consolas)",
    value: '"SFMono-Regular", ui-monospace, "Roboto Mono", Menlo, Consolas, monospace',
  },
];

const CARD_STYLES: { value: CardStyle; label: string }[] = [
  { value: "flat", label: "Flat" },
  { value: "border", label: "Border" },
  { value: "shadow", label: "Shadow" },
  { value: "brutalist", label: "Brutalist" },
];

const BG_PATTERNS: { value: BgPattern; label: string }[] = [
  { value: "none", label: "Uni" },
  { value: "grid", label: "Grille" },
  { value: "dots", label: "Points" },
  { value: "gradient", label: "Dégradé" },
];

const creerThemeParDefaut = (): CustomTheme => ({
  id: "",
  name: "Mon thème personnalisé",
  bg_light: "#F7F8FC",
  bg_dark: "#0B1020",
  text_light: "#11162B",
  text_dark: "#F5F7FF",
  muted: "#64748B",
  accent: "#4B5BEF",
  accent_2: "#38BDF8",
  font_heading: POLICES_SYSTEME[0].value,
  font_body: POLICES_SYSTEME[0].value,
  card_radius: 16,
  card_style: "border",
  bg_pattern: "gradient",
  logo_data_url: null,
});

const MODELES_SVG_CUSTOM: { label: string; svg: string }[] = [
  {
    label: "Matrice 2×2",
    svg: `<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
  <line x1="120" y1="225" x2="720" y2="225" stroke="var(--muted)" stroke-width="2" stroke-dasharray="6 6" opacity="0.6"/>
  <line x1="420" y1="45" x2="420" y2="405" stroke="var(--muted)" stroke-width="2" stroke-dasharray="6 6" opacity="0.6"/>
  <rect x="440" y="55" width="265" height="150" rx="16" fill="var(--accent)" fill-opacity="0.16" stroke="var(--accent)" stroke-width="2.5"/>
  <text x="572" y="122" text-anchor="middle" fill="var(--accent)" font-family="sans-serif" font-size="22" font-weight="800">Priorité 1</text>
  <text x="572" y="152" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="16">Fort impact · Rapide</text>
  <rect x="135" y="55" width="265" height="150" rx="16" fill="currentColor" fill-opacity="0.05" stroke="var(--muted)" stroke-width="1.5"/>
  <text x="267" y="132" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="19" font-weight="700">Paris stratégiques</text>
  <rect x="440" y="245" width="265" height="150" rx="16" fill="currentColor" fill-opacity="0.05" stroke="var(--muted)" stroke-width="1.5"/>
  <text x="572" y="322" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="19" font-weight="700">Gains rapides</text>
  <rect x="135" y="245" width="265" height="150" rx="16" fill="currentColor" fill-opacity="0.03" stroke="var(--muted)" stroke-width="1.2" opacity="0.7"/>
  <text x="267" y="322" text-anchor="middle" fill="var(--muted)" font-family="sans-serif" font-size="18" font-weight="600">À différer</text>
  <text x="420" y="28" text-anchor="middle" fill="var(--muted)" font-family="sans-serif" font-size="14" font-weight="700">IMPACT ÉLEVÉ ↑</text>
  <text x="735" y="230" text-anchor="start" fill="var(--muted)" font-family="sans-serif" font-size="14" font-weight="700">RAPIDE →</text>
</svg>`,
  },
  {
    label: "Entonnoir",
    svg: `<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
  <polygon points="120,55 680,55 610,155 190,155" fill="currentColor" fill-opacity="0.08" stroke="var(--muted)" stroke-width="2"/>
  <text x="400" y="112" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="22" font-weight="700">100 % · Visibilité</text>
  <polygon points="195,170 605,170 535,270 265,270" fill="var(--accent)" fill-opacity="0.16" stroke="var(--accent)" stroke-width="2"/>
  <text x="400" y="228" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="22" font-weight="700">42 % · Qualification</text>
  <polygon points="270,285 530,285 470,385 330,385" fill="var(--accent)" fill-opacity="0.32" stroke="var(--accent)" stroke-width="3"/>
  <text x="400" y="344" text-anchor="middle" fill="var(--accent)" font-family="sans-serif" font-size="24" font-weight="800">18 % · Conversion</text>
</svg>`,
  },
  {
    label: "Cycle",
    svg: `<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
  <circle cx="400" cy="225" r="145" fill="none" stroke="var(--accent)" stroke-width="4" stroke-dasharray="14 10" opacity="0.65"/>
  <rect x="305" y="42" width="190" height="64" rx="32" fill="var(--accent)" fill-opacity="0.2" stroke="var(--accent)" stroke-width="2.5"/>
  <text x="400" y="81" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="20" font-weight="800">1. Mesurer</text>
  <rect x="520" y="193" width="190" height="64" rx="32" fill="currentColor" fill-opacity="0.06" stroke="var(--muted)" stroke-width="2"/>
  <text x="615" y="232" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="20" font-weight="700">2. Décider</text>
  <rect x="305" y="344" width="190" height="64" rx="32" fill="currentColor" fill-opacity="0.06" stroke="var(--muted)" stroke-width="2"/>
  <text x="400" y="383" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="20" font-weight="700">3. Déployer</text>
  <rect x="90" y="193" width="190" height="64" rx="32" fill="currentColor" fill-opacity="0.06" stroke="var(--muted)" stroke-width="2"/>
  <text x="185" y="232" text-anchor="middle" fill="currentColor" font-family="sans-serif" font-size="20" font-weight="700">4. Apprendre</text>
</svg>`,
  },
];

const MODELES_MERMAID: { label: string; code: string }[] = [
  { label: "Flux", code: "flowchart LR\n  A[Collecte] --> B[Analyse IA]\n  B --> C[Décision]" },
  { label: "Séquence", code: "sequenceDiagram\n  Client->>Equipe: Besoin\n  Equipe-->>Client: Prototype 48h" },
  { label: "Répartition", code: 'pie title Impact estimé\n  "Temps gagné" : 62\n  "Temps restant" : 38' },
];

const EXTENSIONS_ACCEPTEES = ".pdf,.docx,.pptx,.xlsx,.md";
const CHIP_BTN_CLASS =
  "nn-chip cursor-pointer border border-line bg-surface hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

const pageDepuisAdresse = (): Page => {
  if (window.location.hash === "#/historique") return "historique";
  if (window.location.hash === "#/a-propos") return "a-propos";
  return "atelier";
};

const estimerSecondesSlide = (slide: Slide): number => {
  const motsNotes = (slide.speaker_notes || "").trim().split(/\s+/).filter(Boolean).length;
  if (motsNotes === 0) {
    const motsTitre = (slide.headline || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(15, Math.min(35, motsTitre * 3));
  }
  return Math.max(15, Math.round((motsNotes / 135) * 60));
};

const formaterDuree = (secondes: number): string => {
  const sTotal = Math.max(0, Math.round(secondes));
  const m = Math.floor(sTotal / 60);
  const s = sTotal % 60;
  if (m === 0) return `${s} s`;
  if (s === 0) return `${m} min`;
  return `${m} min ${String(s).padStart(2, "0")}`;
};

const slugifier = (texte: string): string =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60) || "presentation-slideforge";

const telechargerFichier = (contenu: string, nomFichier: string, mime: string) => {
  const blob = new Blob([contenu], { type: mime });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const imprimerHtmlEnPdf = (html: string) => {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "1280px";
  iframe.style.height = "720px";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const nettoyer = () => {
    setTimeout(() => iframe.remove(), 1500);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      nettoyer();
      return;
    }
    win.addEventListener("afterprint", nettoyer, { once: true });
    setTimeout(() => {
      win.focus();
      win.print();
    }, 150);
  };
  iframe.srcdoc = html;
};

const extraireStatAutomatique = (slide: Slide): string => {
  const source = [slide.headline, ...slide.body_items].join(" ");
  const match = source.match(/[-+]?\d+(?:[.,]\d+)?\s?(?:%|×|x|€|k€|M€|min|h|j)?/i);
  return match ? match[0].trim() : "100 %";
};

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

/* ==================== Atelier 3 étapes ==================== */

const AtelierSlideForge: React.FC<{
  ia: EtatIA | null;
  historiqueActifId: string | null;
  onHistoriqueActifChange: (id: string | null) => void;
  onHistoriqueModifie: () => void;
  demandeOuverture: DemandeOuvertureHistorique | null;
}> = ({ ia, historiqueActifId, onHistoriqueActifChange, onHistoriqueModifie, demandeOuverture }) => {
  const { lang, t } = useLang();
  const [etape, setEtape] = React.useState<Etape>(1);

  // Étape 1 : document, ciblage audience & durée
  const [markdown, setMarkdown] = React.useState("");
  const [extractionInfo, setExtractionInfo] = React.useState<ExtractionInfo | null>(null);
  const [galerieImages, setGalerieImages] = React.useState<ImageExtrait[]>([]);
  const [galerieOuverte, setGalerieOuverte] = React.useState(false);
  const [texteSourceVisible, setTexteSourceVisible] = React.useState(false);
  const [optionsOuvertes, setOptionsOuvertes] = React.useState(false);
  const [titreSouhaite, setTitreSouhaite] = React.useState("");
  const [audiencePreset, setAudiencePreset] = React.useState<AudiencePreset>("direction");
  const [publicCible, setPublicCible] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState<DurationMinutes>(15);
  const [includeAppendix, setIncludeAppendix] = React.useState<boolean>(true);
  const [themeMode, setThemeMode] = React.useState<ThemeMode>("auto");
  const [nbSlides, setNbSlides] = React.useState(11);
  const [glisserDocument, setGlisserDocument] = React.useState(false);

  // Étape 2 : Vue d'ensemble HTML, historique Undo/Redo, panneaux indexés par _uid stable
  const [storyboard, setStoryboard] = React.useState<StoryboardUI | null>(null);
  const [pileUndo, setPileUndo] = React.useState<StoryboardUI[]>([]);
  const [pileRedo, setPileRedo] = React.useState<StoryboardUI[]>([]);
  const [modifieNonSauve, setModifieNonSauve] = React.useState(false);
  const [htmlObsolete, setHtmlObsolete] = React.useState(false);

  const [deckStyle, setDeckStyle] = React.useState<DeckStyle>("midnight");
  const [customAccent, setCustomAccent] = React.useState<string>(() => lireCouleurPrimaireNightNavy());
  const [deckTransition, setDeckTransition] = React.useState<DeckTransition>("morph");
  const [progressiveReveal, setProgressiveReveal] = React.useState<boolean>(true);
  const [slideActiveUid, setSlideActiveUid] = React.useState<string | null>(null);

  // Thèmes personnalisés locaux (GET / POST / DELETE /api/themes)
  const [customThemes, setCustomThemes] = React.useState<CustomTheme[]>([]);
  const [selectedCustomThemeId, setSelectedCustomThemeId] = React.useState<string | null>(null);
  const [editeurThemeOuvert, setEditeurThemeOuvert] = React.useState(false);
  const [themeBrouillon, setThemeBrouillon] = React.useState<CustomTheme | null>(null);
  const [sauvegardeThemeEnCours, setSauvegardeThemeEnCours] = React.useState(false);
  const [suppressionThemeId, setSuppressionThemeId] = React.useState<string | null>(null);

  const themePersonnaliseActif = React.useMemo<CustomTheme | null>(() => {
    if (editeurThemeOuvert && themeBrouillon) return themeBrouillon;
    if (!selectedCustomThemeId) return null;
    return customThemes.find((t) => t.id === selectedCustomThemeId) ?? null;
  }, [editeurThemeOuvert, themeBrouillon, selectedCustomThemeId, customThemes]);

  const chargerThemesPersonnalises = React.useCallback(async () => {
    try {
      const rep = await fetch("/api/themes");
      if (!rep.ok) return;
      const liste = await rep.json();
      if (Array.isArray(liste)) setCustomThemes(liste);
    } catch {
      // Silencieux au montage si le serveur redémarre
    }
  }, []);

  React.useEffect(() => {
    void chargerThemesPersonnalises();
  }, [chargerThemesPersonnalises]);

  const ouvrirNouveauTheme = () => {
    setThemeBrouillon({ ...creerThemeParDefaut(), name: t.themes.defaultThemeName });
    setEditeurThemeOuvert(true);
    setHtmlObsolete(true);
  };

  const ouvrirEditionTheme = (theme: CustomTheme) => {
    setSelectedCustomThemeId(theme.id);
    setThemeBrouillon({ ...theme });
    setEditeurThemeOuvert(true);
    setHtmlObsolete(true);
  };

  const selectionnerThemePersonnalise = (theme: CustomTheme) => {
    setSelectedCustomThemeId(theme.id);
    setEditeurThemeOuvert(false);
    setThemeBrouillon(null);
    setHtmlObsolete(true);
  };

  const selectionnerStyleIntegree = (style: DeckStyle) => {
    setDeckStyle(style);
    setSelectedCustomThemeId(null);
    setEditeurThemeOuvert(false);
    setThemeBrouillon(null);
    setHtmlObsolete(true);
  };

  const sauvegarderThemeBrouillon = async () => {
    if (!themeBrouillon) return;
    if (!themeBrouillon.name.trim()) {
      setErreur(t.themes.errNameRequired);
      return;
    }
    setErreur(null);
    setSauvegardeThemeEnCours(true);
    try {
      const rep = await fetch("/api/themes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(themeBrouillon),
      });
      const donnees = await rep.json();
      if (!rep.ok) {
        throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Error saving theme.");
      }
      const enregistre = donnees as CustomTheme;
      setCustomThemes((prev) => {
        const existe = prev.some((item) => item.id === enregistre.id);
        return existe ? prev.map((item) => (item.id === enregistre.id ? enregistre : item)) : [...prev, enregistre];
      });
      setSelectedCustomThemeId(enregistre.id);
      setThemeBrouillon(enregistre);
      setEditeurThemeOuvert(false);
      setHtmlObsolete(true);
      setToastInfo({ message: t.themes.toastSaved(enregistre.name) });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Error saving theme.");
    } finally {
      setSauvegardeThemeEnCours(false);
    }
  };

  const supprimerThemePersonnalise = async (theme: CustomTheme) => {
    if (!window.confirm(t.themes.confirmDelete(theme.name))) return;
    setErreur(null);
    setSuppressionThemeId(theme.id);
    try {
      const rep = await fetch(`/api/themes/${encodeURIComponent(theme.id)}`, { method: "DELETE" });
      if (!rep.ok) {
        const errJson = await rep.json().catch(() => ({}));
        throw new Error(typeof errJson.detail === "string" ? errJson.detail : "Error deleting theme.");
      }
      setCustomThemes((prev) => prev.filter((item) => item.id !== theme.id));
      if (selectedCustomThemeId === theme.id) {
        setSelectedCustomThemeId(null);
        setHtmlObsolete(true);
      }
      if (themeBrouillon?.id === theme.id) {
        setEditeurThemeOuvert(false);
        setThemeBrouillon(null);
        setHtmlObsolete(true);
      }
      setToastInfo({ message: t.themes.toastDeleted(theme.name) });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Error deleting theme.");
    } finally {
      setSuppressionThemeId(null);
    }
  };

  // Tiroirs & menus de l'Étape 2 (pour désencombrer l'interface)
  const [apparenceOuverte, setApparenceOuverte] = React.useState(false);
  const [menuExportOuvert, setMenuExportOuvert] = React.useState(false);
  const [menuCarteOuvertUid, setMenuCarteOuvertUid] = React.useState<string | null>(null);

  // États par slide indexés par _uid (ne se décalent jamais lors d'un réordonnancement)
  const [notesOuvertes, setNotesOuvertes] = React.useState<Record<string, boolean>>({});
  const [diagrammeOuvert, setDiagrammeOuvert] = React.useState<Record<string, boolean>>({});
  const [donneesOuvertes, setDonneesOuvertes] = React.useState<Record<string, boolean>>({});
  const [customSvgOuvert, setCustomSvgOuvert] = React.useState<Record<string, boolean>>({});
  const [debordements, setDebordements] = React.useState<Record<string, boolean>>({});

  // Drag & drop réorganisation de slides
  const [slideGlisseeUid, setSlideGlisseeUid] = React.useState<string | null>(null);
  const [slideCibleDropUid, setSlideCibleDropUid] = React.useState<string | null>(null);

  // Reformulation ciblée d'une seule slide
  const [reformulationOuverteUid, setReformulationOuverteUid] = React.useState<string | null>(null);
  const [consigneReformulation, setConsigneReformulation] = React.useState("");
  const [reformulationEnCoursUid, setReformulationEnCoursUid] = React.useState<string | null>(null);

  // Présentation plein écran (HTML autonome rendu par le serveur)
  const [htmlDeck, setHtmlDeck] = React.useState<string>("");
  const [presentationOuverte, setPresentationOuverte] = React.useState(false);
  const pleinEcranDemandeRef = React.useRef(false);

  // États réseau, annulation (AbortController) & feedback/Undo toast
  const [extractionEnCours, setExtractionEnCours] = React.useState(false);
  const [storyboardEnCours, setStoryboardEnCours] = React.useState(false);
  const [etapeGeneration, setEtapeGeneration] = React.useState<EtapeGeneration | null>(null);
  const [renduEnCours, setRenduEnCours] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [toastInfo, setToastInfo] = React.useState<{ message: string; peutAnnuler?: boolean } | null>(null);

  const inputDocumentRef = React.useRef<HTMLInputElement | null>(null);
  const inputProjetRef = React.useRef<HTMLInputElement | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  // Alerte beforeunload si modifications non sauvegardées
  React.useEffect(() => {
    if (!modifieNonSauve) return;
    const prevenir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [modifieNonSauve]);

  // Ferme les menus déroulants au clic extérieur ou Échap
  React.useEffect(() => {
    if (!menuExportOuvert && !menuCarteOuvertUid) return;
    const fermer = () => {
      setMenuExportOuvert(false);
      setMenuCarteOuvertUid(null);
    };
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermer();
    };
    window.addEventListener("click", fermer);
    window.addEventListener("keydown", surTouche);
    return () => {
      window.removeEventListener("click", fermer);
      window.removeEventListener("keydown", surTouche);
    };
  }, [menuExportOuvert, menuCarteOuvertUid]);

  // Commit d'une mutation storyboard avec historique Undo/Redo (15 niveaux)
  const appliquerMutation = React.useCallback(
    (producteur: (courant: StoryboardUI) => StoryboardUI, avecHistorique = true) => {
      setStoryboard((courant) => {
        if (!courant) return courant;
        const suivant = producteur(courant);
        if (suivant === courant) return courant;
        if (avecHistorique) {
          setPileUndo((pile) => [...pile.slice(-14), courant]);
          setPileRedo([]);
        }
        return suivant;
      });
      setModifieNonSauve(true);
      setHtmlObsolete(true);
    },
    [],
  );

  const annulerAction = React.useCallback(() => {
    setPileUndo((pile) => {
      if (pile.length === 0) return pile;
      const precedent = pile[pile.length - 1];
      setStoryboard((actuel) => {
        if (actuel) setPileRedo((redo) => [...redo.slice(-14), actuel]);
        return precedent;
      });
      setHtmlObsolete(true);
      setToastInfo({ message: t.messages.undone });
      return pile.slice(0, -1);
    });
  }, [t]);

  const retablirAction = React.useCallback(() => {
    setPileRedo((pile) => {
      if (pile.length === 0) return pile;
      const suivant = pile[pile.length - 1];
      setStoryboard((actuel) => {
        if (actuel) setPileUndo((undo) => [...undo.slice(-14), actuel]);
        return suivant;
      });
      setHtmlObsolete(true);
      setToastInfo({ message: t.messages.redone });
      return pile.slice(0, -1);
    });
  }, [t]);

  // Raccourcis clavier Cmd/Ctrl+Z et Cmd/Ctrl+Shift+Z hors champs texte
  React.useEffect(() => {
    if (etape !== 2) return;
    const surClavier = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) retablirAction();
        else annulerAction();
      }
    };
    window.addEventListener("keydown", surClavier);
    return () => window.removeEventListener("keydown", surClavier);
  }, [etape, annulerAction, retablirAction]);

  const annulerRequeteEnCours = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const choisirDuree = (duree: DurationMinutes) => {
    setDurationMinutes(duree);
    const cfg = DUREES.find((d) => d.value === duree);
    if (cfg) setNbSlides(cfg.slidesCible);
  };

  const extraireFichier = async (fichier: File) => {
    setErreur(null);
    setToastInfo(null);
    setExtractionEnCours(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const formData = new FormData();
      formData.append("file", fichier);
      const reponse = await fetch("/api/extract", { method: "POST", body: formData, signal: controller.signal });
      const donnees = await reponse.json();
      if (!reponse.ok) {
        throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Impossible d'extraire ce document.");
      }
      const images: ImageExtrait[] = Array.isArray(donnees.images) ? donnees.images : [];
      setMarkdown(donnees.markdown);
      setGalerieImages(images);
      setGalerieOuverte(false);
      setExtractionInfo({
        filename: donnees.filename,
        words: donnees.words,
        characters: donnees.characters,
        imagesCount: images.length,
      });
      if (!titreSouhaite) {
        const nomSansExt = String(donnees.filename).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
        setTitreSouhaite(nomSansExt);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setToastInfo({ message: t.messages.extractCancelled });
      } else {
        setErreur(err instanceof Error ? err.message : "Document extraction failed.");
      }
    } finally {
      abortRef.current = null;
      setExtractionEnCours(false);
    }
  };

  const genererSlides = async () => {
    if (!markdown.trim()) return;
    if (modifieNonSauve && storyboard && !window.confirm(t.messages.confirmReplaceDeck)) {
      return;
    }
    setErreur(null);
    setToastInfo(null);
    setStoryboardEnCours(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setEtapeGeneration(null);
      const reponse = await fetch("/api/storyboard/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          markdown,
          title: titreSouhaite.trim() || null,
          audience_preset: audiencePreset,
          audience: publicCible.trim() || null,
          duration_minutes: durationMinutes,
          slide_count: nbSlides,
          include_appendix: includeAppendix,
          theme_mode: themeMode,
          language: lang,
        }),
      });
      const donnees = await lireGenerationEnDirect(reponse, setEtapeGeneration);
      const board: StoryboardUI = {
        ...attacherUids(donnees),
        key_message: typeof donnees.key_message === "string" ? donnees.key_message : "",
        audience_action: typeof donnees.audience_action === "string" ? donnees.audience_action : "",
      };
      const corrections = Array.isArray(donnees.review) ? donnees.review.length : 0;
      ignorerAutoSauvegardeRef.current = true;
      setStoryboard(board);
      setPileUndo([]);
      setPileRedo([]);
      setSlideActiveUid(board.slides[0]?._uid ?? null);
      setNotesOuvertes({});
      setDiagrammeOuvert({});
      setDonneesOuvertes({});
      setCustomSvgOuvert({});
      setDebordements({});
      setReformulationOuverteUid(null);
      setHtmlDeck("");
      setHtmlObsolete(true);
      setModifieNonSauve(true);
      setEtape(2);
      if (corrections > 0) setToastInfo({ message: t.messages.reviewDone(corrections) });
      void sauvegarderDansHistorique(board, { forcerNouveau: true });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setToastInfo({ message: t.messages.generateCancelled });
      } else {
        setErreur(err instanceof Error ? err.message : "Could not generate slides.");
      }
    } finally {
      abortRef.current = null;
      setStoryboardEnCours(false);
      setEtapeGeneration(null);
    }
  };

  const reformulerSlide = async (uid: string, instructionLibre?: string) => {
    if (!storyboard) return;
    const index = storyboard.slides.findIndex((s) => s._uid === uid);
    if (index === -1) return;
    const consigne = (instructionLibre ?? consigneReformulation).trim();
    if (!consigne) {
      setErreur(t.messages.rewriteEmpty);
      return;
    }
    setErreur(null);
    setToastInfo(null);
    setReformulationEnCoursUid(uid);
    try {
      const { _uid, ...slidePropre } = storyboard.slides[index];
      void _uid;
      const reponse = await fetch("/api/slide/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slide: slidePropre,
          instruction: consigne,
          deck_title: storyboard.title,
          audience_preset: audiencePreset,
          audience: publicCible.trim() || null,
          duration_minutes: durationMinutes,
          language: lang,
          source_markdown: markdown,
        }),
      });
      const donnees = await reponse.json();
      if (!reponse.ok) {
        throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Could not rewrite slide.");
      }
      modifierSlideParUid(uid, donnees, true);
      setConsigneReformulation("");
      setReformulationOuverteUid(null);
      setToastInfo({ message: t.messages.slideRewritten(index + 1), peutAnnuler: true });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Could not rewrite slide.");
    } finally {
      setReformulationEnCoursUid(null);
    }
  };

  const sauvegarderDansHistorique = React.useCallback(
    async (
      board: StoryboardUI,
      options?: { forcerNouveau?: boolean; afficherToast?: boolean },
    ) => {
      if (!board || board.slides.length === 0) return false;
      try {
        const rep = await fetch("/api/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: options?.forcerNouveau ? "" : (historiqueActifId ?? ""),
            title: board.title || t.messages.defaultPresentationTitle,
            subtitle: board.subtitle || "",
            slides: nettoyerSlidesPourApi(board.slides),
            style: deckStyle,
            custom_accent: !themePersonnaliseActif && deckStyle === "corporate" ? customAccent : null,
            custom_theme_id: selectedCustomThemeId,
            custom_theme: themePersonnaliseActif,
            transition: deckTransition,
            progressive_reveal: progressiveReveal,
            audience_preset: audiencePreset,
            audience_note: publicCible,
            duration_minutes: durationMinutes,
            markdown,
            gallery: galerieImages,
            language: lang,
          }),
        });
        if (!rep.ok) return false;
        const resume = (await rep.json()) as HistorySummary;
        onHistoriqueActifChange(resume.id);
        onHistoriqueModifie();
        if (options?.afficherToast) {
          setToastInfo({ message: t.history.savedToHistoryToast });
        }
        return true;
      } catch {
        // Silencieux en arrière-plan pour ne jamais bloquer l'édition
        return false;
      }
    },
    [
      historiqueActifId,
      deckStyle,
      customAccent,
      selectedCustomThemeId,
      themePersonnaliseActif,
      deckTransition,
      progressiveReveal,
      audiencePreset,
      publicCible,
      durationMinutes,
      markdown,
      galerieImages,
      lang,
      onHistoriqueActifChange,
      onHistoriqueModifie,
      t,
    ],
  );

  const construirePayloadRendu = React.useCallback(
    (board: StoryboardUI, themeForce?: CustomTheme | null) => {
      const slidesApi = nettoyerSlidesPourApi(board.slides);
      const images: Record<string, string> = {};
      slidesApi.forEach((slide, idx) => {
        if (slide.image_data) images[String(idx)] = slide.image_data;
      });
      const themeActif = themeForce !== undefined ? themeForce : themePersonnaliseActif;
      return {
        title: board.title,
        subtitle: board.subtitle,
        slides: slidesApi,
        images,
        style: deckStyle,
        transition: deckTransition,
        progressive_reveal: progressiveReveal,
        custom_accent: !themeActif && deckStyle === "corporate" ? customAccent : null,
        custom_theme: themeActif,
        custom_theme_id: !themeActif && selectedCustomThemeId ? selectedCustomThemeId : null,
        duration_minutes: durationMinutes,
        audience_label: t.messages.audiencePrefix(t.audiences[audiencePreset].label),
        language: lang,
      };
    },
    [
      audiencePreset,
      themePersonnaliseActif,
      deckStyle,
      deckTransition,
      progressiveReveal,
      customAccent,
      selectedCustomThemeId,
      durationMinutes,
      lang,
      t,
    ],
  );

  const rendreHtml = async (
    board: StoryboardUI | null = storyboard,
    options?: { telechargerDirect?: boolean; exporterPdf?: boolean; presenter?: boolean },
  ) => {
    if (!board || board.slides.length === 0) return;
    setErreur(null);
    setToastInfo(null);
    setRenduEnCours(true);
    try {
      const reponse = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(construirePayloadRendu(board)),
      });
      if (!reponse.ok) {
        let message = "Impossible de générer le fichier HTML.";
        try {
          const errJson = await reponse.json();
          if (typeof errJson.detail === "string") message = errJson.detail;
        } catch {
          // réponse non-JSON
        }
        throw new Error(message);
      }
      const html = await reponse.text();
      setHtmlDeck(html);
      setHtmlObsolete(false);
      void sauvegarderDansHistorique(board);
      if (options?.exporterPdf) {
        imprimerHtmlEnPdf(html);
      } else if (options?.telechargerDirect) {
        telechargerFichier(html, `${slugifier(board.title)}.html`, "text/html;charset=utf-8");
        setToastInfo({ message: t.messages.htmlDownloaded });
      }
    } catch (err) {
      if (options?.presenter) fermerPresentation();
      setErreur(err instanceof Error ? err.message : "Erreur lors du rendu HTML.");
    } finally {
      setRenduEnCours(false);
    }
  };

  const exporterMemoOral = async (board: StoryboardUI | null = storyboard) => {
    if (!board || board.slides.length === 0) return;
    setErreur(null);
    setToastInfo(null);
    setRenduEnCours(true);
    try {
      const reponse = await fetch("/api/render/memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(construirePayloadRendu(board)),
      });
      if (!reponse.ok) throw new Error("Impossible de générer la fiche mémo oral.");
      const htmlMemo = await reponse.text();
      void sauvegarderDansHistorique(board);
      const blob = new Blob([htmlMemo], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const onglet = window.open(url, "_blank", "noopener,noreferrer");
      if (!onglet) {
        telechargerFichier(htmlMemo, `${slugifier(board.title)}-memo-oral.html`, "text/html;charset=utf-8");
        setToastInfo({ message: t.messages.memoDownloaded });
      }
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Erreur lors de l'export du mémo oral.");
    } finally {
      setRenduEnCours(false);
    }
  };

  const sauvegarderProjetJson = () => {
    if (!storyboard) return;
    const projet: ProjetSlideForge = {
      format: 1,
      app: "slideforge",
      saved_at: new Date().toISOString(),
      storyboard: {
        title: storyboard.title,
        subtitle: storyboard.subtitle,
        slides: nettoyerSlidesPourApi(storyboard.slides),
      },
      style: deckStyle,
      custom_accent: customAccent,
      custom_theme_id: selectedCustomThemeId,
      custom_theme: themePersonnaliseActif,
      transition: deckTransition,
      progressive_reveal: progressiveReveal,
      audience_preset: audiencePreset,
      audience_note: publicCible,
      duration_minutes: durationMinutes,
      markdown,
      gallery: galerieImages,
    };
    telechargerFichier(
      JSON.stringify(projet, null, 2),
      `${slugifier(storyboard.title)}.slideforge.json`,
      "application/json;charset=utf-8",
    );
    setModifieNonSauve(false);
    setToastInfo({ message: t.messages.projectSaved });
    void sauvegarderDansHistorique(storyboard);
  };

  const ouvrirProjetJson = async (fichier: File) => {
    if (modifieNonSauve && storyboard && !window.confirm(t.messages.confirmOpenOther)) {
      return;
    }
    setErreur(null);
    setToastInfo(null);
    try {
      const texte = await fichier.text();
      const donnees = JSON.parse(texte) as Partial<ProjetSlideForge> & { title?: string; subtitle?: string; slides?: Slide[] };
      const brutBoard =
        donnees.storyboard && Array.isArray(donnees.storyboard.slides)
          ? donnees.storyboard
          : Array.isArray(donnees.slides)
            ? { title: donnees.title || t.messages.defaultPresentationTitle, subtitle: donnees.subtitle || "", slides: donnees.slides }
            : null;

      if (!brutBoard || brutBoard.slides.length === 0) {
        throw new Error(t.messages.invalidProject);
      }

      const board = attacherUids(brutBoard);
      ignorerAutoSauvegardeRef.current = true;
      setStoryboard(board);
      setPileUndo([]);
      setPileRedo([]);
      if (donnees.style && STYLES_DECK.some((s) => s.value === donnees.style)) setDeckStyle(donnees.style);
      if (typeof donnees.custom_accent === "string" && /^#[0-9a-fA-F]{6}$/.test(donnees.custom_accent)) {
        setCustomAccent(donnees.custom_accent);
      }
      if (donnees.custom_theme && typeof donnees.custom_theme === "object" && typeof donnees.custom_theme.name === "string") {
        const ct = donnees.custom_theme;
        setCustomThemes((prev) => (prev.some((t) => t.id === ct.id) ? prev : ct.id ? [...prev, ct] : prev));
        setSelectedCustomThemeId(ct.id || null);
      } else if (typeof donnees.custom_theme_id === "string") {
        setSelectedCustomThemeId(donnees.custom_theme_id);
      } else {
        setSelectedCustomThemeId(null);
      }
      if (donnees.transition && TRANSITIONS_DECK.some((t) => t.value === donnees.transition)) {
        setDeckTransition(donnees.transition);
      }
      if (typeof donnees.progressive_reveal === "boolean") setProgressiveReveal(donnees.progressive_reveal);
      if (donnees.audience_preset && AUDIENCES.some((a) => a.value === donnees.audience_preset)) {
        setAudiencePreset(donnees.audience_preset);
      }
      if (typeof donnees.audience_note === "string") setPublicCible(donnees.audience_note);
      if (donnees.duration_minutes && DUREES.some((d) => d.value === donnees.duration_minutes)) {
        setDurationMinutes(donnees.duration_minutes);
      }
      if (typeof donnees.markdown === "string") setMarkdown(donnees.markdown);
      if (Array.isArray(donnees.gallery)) setGalerieImages(donnees.gallery);

      setSlideActiveUid(board.slides[0]?._uid ?? null);
      setHtmlDeck("");
      setHtmlObsolete(true);
      setModifieNonSauve(false);
      setEtape(2);
      setToastInfo({ message: t.messages.projectOpened(board.title, board.slides.length) });
      void sauvegarderDansHistorique(board, { forcerNouveau: true });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.messages.invalidProject);
    }
  };

  const modifierSlideParUid = (uid: string, patch: Partial<Slide>, avecHistorique = false) => {
    appliquerMutation((courant) => {
      const misesAJour = courant.slides.map((s) => (s._uid === uid ? { ...s, ...patch } : s));
      if (patch.is_appendix !== undefined) {
        const principales = misesAJour.filter((s) => !s.is_appendix);
        const annexes = misesAJour.filter((s) => s.is_appendix);
        if (principales.length === 0) {
          setErreur(t.messages.keepOneMain);
          return courant;
        }
        return { ...courant, slides: [...principales, ...annexes] };
      }
      return { ...courant, slides: misesAJour };
    }, avecHistorique);
  };

  const changerLayoutSlide = (uid: string, nouveauLayout: SlideLayout) => {
    if (!storyboard) return;
    const courante = storyboard.slides.find((s) => s._uid === uid);
    if (!courante) return;
    const patch: Partial<Slide> = { layout: nouveauLayout };
    if (nouveauLayout === "big_stat" && !courante.stat) {
      patch.stat = extraireStatAutomatique(courante);
    }
    if ((nouveauLayout === "split_visual" || nouveauLayout === "full_bleed_image") && !courante.image_query) {
      patch.image_query = `Visuel illustrant : ${courante.headline}`;
    }
    if (nouveauLayout === "donut_metric") {
      if (courante.target_percent == null) {
        const brut = extraireStatAutomatique(courante);
        const num = parseFloat(brut.replace(",", ".").replace(/[^0-9.-]/g, ""));
        const pct = Number.isFinite(num) ? Math.max(0, Math.min(100, Math.abs(num))) : 75;
        patch.target_percent = pct;
        if (!courante.stat) patch.stat = `${Math.round(pct)} %`;
      }
      setDonneesOuvertes((prev) => ({ ...prev, [uid]: true }));
    }
    if (nouveauLayout === "scale_bars" || nouveauLayout === "sparkline_trend") {
      if (!courante.chart_data || courante.chart_data.length === 0) {
        patch.chart_data =
          nouveauLayout === "scale_bars"
            ? [
                { label: "Option A", value: 42, display_value: "42", highlight: false },
                { label: "Option B", value: 68, display_value: "68", highlight: false },
                { label: "Cible", value: 95, display_value: "95", highlight: true },
              ]
            : [
                { label: "T1", value: 24, display_value: "24", highlight: false },
                { label: "T2", value: 38, display_value: "38", highlight: false },
                { label: "T3", value: 56, display_value: "56", highlight: false },
                { label: "T4", value: 86, display_value: "86", highlight: true },
              ];
      }
      setDonneesOuvertes((prev) => ({ ...prev, [uid]: true }));
    }
    if (nouveauLayout === "custom_visual") {
      if (!courante.custom_svg) patch.custom_svg = MODELES_SVG_CUSTOM[0].svg;
      setCustomSvgOuvert((prev) => ({ ...prev, [uid]: true }));
    }
    modifierSlideParUid(uid, patch, true);
  };

  const reordonnerParUid = (sourceUid: string, cibleUid: string) => {
    if (sourceUid === cibleUid) return;
    appliquerMutation((courant) => {
      const srcIdx = courant.slides.findIndex((s) => s._uid === sourceUid);
      const dstIdx = courant.slides.findIndex((s) => s._uid === cibleUid);
      if (srcIdx === -1 || dstIdx === -1) return courant;
      // Ne réordonne qu'au sein du même groupe (principales ou annexes) pour garder la cohérence Q&A
      if (Boolean(courant.slides[srcIdx].is_appendix) !== Boolean(courant.slides[dstIdx].is_appendix)) {
        return courant;
      }
      const slides = [...courant.slides];
      const [deplacee] = slides.splice(srcIdx, 1);
      slides.splice(dstIdx, 0, deplacee);
      return { ...courant, slides };
    }, true);
    setSlideActiveUid(sourceUid);
  };

  const deplacerParDelta = (uid: string, delta: -1 | 1) => {
    if (!storyboard) return;
    const idx = storyboard.slides.findIndex((s) => s._uid === uid);
    const cibleIdx = idx + delta;
    if (idx === -1 || cibleIdx < 0 || cibleIdx >= storyboard.slides.length) return;
    if (Boolean(storyboard.slides[idx].is_appendix) !== Boolean(storyboard.slides[cibleIdx].is_appendix)) return;
    reordonnerParUid(uid, storyboard.slides[cibleIdx]._uid);
  };

  const dupliquerSlide = (uid: string) => {
    const nouveauUid = genererUid();
    appliquerMutation((courant) => {
      const idx = courant.slides.findIndex((s) => s._uid === uid);
      if (idx === -1) return courant;
      const copie: SlideUI = {
        ...courant.slides[idx],
        _uid: nouveauUid,
        body_items: [...courant.slides[idx].body_items],
        chart_data: courant.slides[idx].chart_data ? courant.slides[idx].chart_data.map((c) => ({ ...c })) : undefined,
      };
      const slides = [...courant.slides];
      slides.splice(idx + 1, 0, copie);
      return { ...courant, slides };
    }, true);
    setSlideActiveUid(nouveauUid);
  };

  const supprimerSlide = (uid: string) => {
    if (!storyboard || storyboard.slides.length <= 1) return;
    const cible = storyboard.slides.find((s) => s._uid === uid);
    if (!cible) return;
    const principalesRestantes = storyboard.slides.filter((s) => !s.is_appendix && s._uid !== uid);
    if (principalesRestantes.length === 0) {
      setErreur(t.messages.cantDeleteLastMain);
      return;
    }
    const idx = storyboard.slides.findIndex((s) => s._uid === uid);
    const prochaine = storyboard.slides[idx + 1] ?? storyboard.slides[idx - 1];
    appliquerMutation(
      (courant) => ({ ...courant, slides: courant.slides.filter((s) => s._uid !== uid) }),
      true,
    );
    if (slideActiveUid === uid && prochaine) setSlideActiveUid(prochaine._uid);
    setToastInfo({
      message: t.messages.slideDeleted(cible.headline || cible.layout),
      peutAnnuler: true,
    });
  };

  const ajouterSlide = (annexe = false) => {
    const nouveauUid = genererUid();
    appliquerMutation((courant) => {
      const groupe = courant.slides.filter((s) => Boolean(s.is_appendix) === annexe);
      const derniere = groupe[groupe.length - 1] ?? courant.slides[courant.slides.length - 1];
      const themeSuivant: SlideTheme = derniere?.theme === "dark" ? "light" : "dark";
      const layoutSuivant: SlideLayout = annexe
        ? "split_visual"
        : derniere?.layout === "split_visual"
          ? "three_pillars"
          : "split_visual";
      const nouvelle: SlideUI = {
        _uid: nouveauUid,
        layout: layoutSuivant,
        theme: themeSuivant,
        kicker: annexe ? t.messages.newAppendixKicker : t.messages.newSlideKicker,
        headline: annexe ? t.messages.newAppendixHeadline : t.messages.newSlideHeadline,
        body_items: layoutSuivant === "three_pillars" ? [...t.messages.newPillarItems] : [...t.messages.newBulletItems],
        stat: null,
        image_query: layoutSuivant === "split_visual" ? t.messages.newImageQuery : null,
        image_data: null,
        diagram_code: null,
        is_appendix: annexe,
        speaker_notes: "",
      };
      const principales = courant.slides.filter((s) => !s.is_appendix);
      const annexes = courant.slides.filter((s) => s.is_appendix);
      return {
        ...courant,
        slides: annexe ? [...principales, ...annexes, nouvelle] : [...principales, nouvelle, ...annexes],
      };
    }, true);
    setSlideActiveUid(nouveauUid);
  };

  const appliquerImageGalerie = (img: ImageExtrait) => {
    if (!storyboard || storyboard.slides.length === 0) return;
    const cible = storyboard.slides.find((s) => s._uid === slideActiveUid) ?? storyboard.slides[0];
    const gardeLayout = cible.layout === "split_visual" || cible.layout === "full_bleed_image";
    modifierSlideParUid(
      cible._uid,
      {
        layout: gardeLayout ? cible.layout : "split_visual",
        image_data: img.data_url,
        image_query: cible.image_query || img.name,
      },
      true,
    );
    const num = storyboard.slides.findIndex((s) => s._uid === cible._uid) + 1;
    setToastInfo({ message: t.messages.imageApplied(img.name, num), peutAnnuler: true });
  };

  const derniereSeqOuvertureRef = React.useRef<number>(0);
  React.useEffect(() => {
    if (!demandeOuverture || demandeOuverture.seq === derniereSeqOuvertureRef.current) return;
    derniereSeqOuvertureRef.current = demandeOuverture.seq;
    const { entry, mode } = demandeOuverture;
    const board = attacherUids({ title: entry.title, subtitle: entry.subtitle, slides: entry.slides });

    ignorerAutoSauvegardeRef.current = true;
    setStoryboard(board);
    setPileUndo([]);
    setPileRedo([]);
    if (STYLES_DECK.some((s) => s.value === entry.style)) setDeckStyle(entry.style);
    if (entry.custom_accent && /^#[0-9a-fA-F]{6}$/.test(entry.custom_accent)) {
      setCustomAccent(entry.custom_accent);
    }
    if (entry.custom_theme) {
      const ct = entry.custom_theme;
      setCustomThemes((prev) => (prev.some((item) => item.id === ct.id) ? prev : ct.id ? [...prev, ct] : prev));
      setSelectedCustomThemeId(ct.id || null);
      setThemeBrouillon(ct.id ? null : ct);
      setEditeurThemeOuvert(false);
    } else if (entry.custom_theme_id) {
      setSelectedCustomThemeId(entry.custom_theme_id);
      setThemeBrouillon(null);
      setEditeurThemeOuvert(false);
    } else {
      setSelectedCustomThemeId(null);
      setThemeBrouillon(null);
      setEditeurThemeOuvert(false);
    }
    if (TRANSITIONS_DECK.some((tr) => tr.value === entry.transition)) setDeckTransition(entry.transition);
    setProgressiveReveal(entry.progressive_reveal);
    if (entry.audience_preset && AUDIENCES.some((a) => a.value === entry.audience_preset)) {
      setAudiencePreset(entry.audience_preset);
    }
    setPublicCible(entry.audience_note || "");
    if (entry.duration_minutes && DUREES.some((d) => d.value === entry.duration_minutes)) {
      setDurationMinutes(entry.duration_minutes as DurationMinutes);
    }
    setMarkdown(entry.markdown || "");
    setGalerieImages(Array.isArray(entry.gallery) ? entry.gallery : []);
    setSlideActiveUid(board.slides[0]?._uid ?? null);
    setNotesOuvertes({});
    setDiagrammeOuvert({});
    setDonneesOuvertes({});
    setCustomSvgOuvert({});
    setDebordements({});
    setReformulationOuverteUid(null);
    setHtmlDeck("");
    setHtmlObsolete(true);
    setModifieNonSauve(false);
    setErreur(null);
    setToastInfo({ message: t.history.reopenedToast(board.title) });

    setEtape(2);
    if (mode === "presenter") {
      // Rend directement avec les paramètres de l'entrée chargée
      setPresentationOuverte(true);
      void (async () => {
        setRenduEnCours(true);
        try {
          const slidesApi = nettoyerSlidesPourApi(board.slides);
          const images: Record<string, string> = {};
          slidesApi.forEach((sl, idx) => {
            if (sl.image_data) images[String(idx)] = sl.image_data;
          });
          const rep = await fetch("/api/render", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: board.title,
              subtitle: board.subtitle,
              slides: slidesApi,
              images,
              style: entry.style,
              transition: entry.transition,
              progressive_reveal: entry.progressive_reveal,
              custom_accent: !entry.custom_theme && entry.style === "corporate" ? (entry.custom_accent ?? null) : null,
              custom_theme: entry.custom_theme ?? null,
              custom_theme_id: !entry.custom_theme && entry.custom_theme_id ? entry.custom_theme_id : null,
              duration_minutes: entry.duration_minutes ?? 15,
              audience_label: entry.audience_preset
                ? t.messages.audiencePrefix(t.audiences[entry.audience_preset].label)
                : "",
              language: lang,
            }),
          });
          if (rep.ok) {
            const html = await rep.text();
            setHtmlDeck(html);
            setHtmlObsolete(false);
          } else {
            setPresentationOuverte(false);
          }
        } catch {
          setPresentationOuverte(false);
        } finally {
          setRenduEnCours(false);
        }
      })();
    }
  }, [demandeOuverture, lang, t]);

  function fermerPresentation() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    pleinEcranDemandeRef.current = false;
    setPresentationOuverte(false);
  }

  // Chaque écran s'ouvre en haut de page
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [etape]);

  const presenter = () => {
    if (!storyboard) return;
    // Le plein écran doit être demandé pendant le clic, avant le rendu
    const racine = document.documentElement;
    if (racine.requestFullscreen && !document.fullscreenElement) {
      pleinEcranDemandeRef.current = true;
      racine.requestFullscreen().catch(() => {
        pleinEcranDemandeRef.current = false;
      });
    }
    setPresentationOuverte(true);
    if (!htmlDeck || htmlObsolete) void rendreHtml(storyboard, { presenter: true });
  };

  // Échap (sortie du plein écran) referme la présentation
  React.useEffect(() => {
    const suivre = () => {
      if (!document.fullscreenElement && pleinEcranDemandeRef.current) {
        pleinEcranDemandeRef.current = false;
        setPresentationOuverte(false);
      }
    };
    document.addEventListener("fullscreenchange", suivre);
    return () => document.removeEventListener("fullscreenchange", suivre);
  }, []);

  // Enregistrement automatique dans l'historique, quelques secondes après la dernière modification
  const sauvegarderDansHistoriqueRef = React.useRef(sauvegarderDansHistorique);
  sauvegarderDansHistoriqueRef.current = sauvegarderDansHistorique;
  const ignorerAutoSauvegardeRef = React.useRef(true);
  React.useEffect(() => {
    if (!storyboard) return;
    if (ignorerAutoSauvegardeRef.current) {
      ignorerAutoSauvegardeRef.current = false;
      return;
    }
    const minuteur = window.setTimeout(async () => {
      if (await sauvegarderDansHistoriqueRef.current(storyboard)) setModifieNonSauve(false);
    }, 2500);
    return () => window.clearTimeout(minuteur);
  }, [storyboard, deckStyle, customAccent, selectedCustomThemeId, deckTransition, progressiveReveal]);

  const slideActiveIdx = React.useMemo(() => {
    if (!storyboard || storyboard.slides.length === 0) return 0;
    const found = storyboard.slides.findIndex((s) => s._uid === slideActiveUid);
    return found === -1 ? 0 : found;
  }, [storyboard, slideActiveUid]);

  const slideActive = storyboard?.slides[slideActiveIdx] ?? null;

  // Aperçu animé (panneau Apparence) : la slide précédente puis la slide active, rendues comme le vrai deck, pour
  // voir la transition et l'apparition des points à chaque changement de réglage.
  const [apercuHtml, setApercuHtml] = React.useState("");
  const apercuFrameRef = React.useRef<HTMLIFrameElement | null>(null);
  const rejouerApercu = React.useCallback(() => {
    apercuFrameRef.current?.contentWindow?.postMessage({ type: "slideforge-apercu" }, "*");
  }, []);
  React.useEffect(() => {
    if (!apparenceOuverte || !storyboard || storyboard.slides.length === 0) return;
    const idx = slideActiveIdx;
    const paire =
      idx > 0
        ? storyboard.slides.slice(idx - 1, idx + 1)
        : storyboard.slides.slice(0, Math.min(2, storyboard.slides.length));
    const mini: StoryboardUI = { ...storyboard, slides: paire.map((sl) => ({ ...sl, is_appendix: false })) };
    const controleur = new AbortController();
    const minuteur = window.setTimeout(async () => {
      try {
        const rep = await fetch("/api/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(construirePayloadRendu(mini)),
          signal: controleur.signal,
        });
        if (rep.ok) setApercuHtml(await rep.text());
      } catch {
        // Aperçu facultatif : une erreur ne doit jamais gêner l'édition
      }
    }, 400);
    return () => {
      window.clearTimeout(minuteur);
      controleur.abort();
    };
  }, [apparenceOuverte, storyboard, slideActiveIdx, construirePayloadRendu]);

  const slidesPrincipales = React.useMemo(
    () => (storyboard ? storyboard.slides.filter((s) => !s.is_appendix) : []),
    [storyboard],
  );
  const slidesAnnexes = React.useMemo(
    () => (storyboard ? storyboard.slides.filter((s) => s.is_appendix) : []),
    [storyboard],
  );

  const statsRythme = React.useMemo(() => {
    let secondesTotales = 0;
    slidesPrincipales.forEach((s) => {
      secondesTotales += estimerSecondesSlide(s);
    });
    const cible = durationMinutes * 60;
    return {
      principales: slidesPrincipales.length,
      annexes: slidesAnnexes.length,
      secondesTotales,
      ecartSecondes: secondesTotales - cible,
    };
  }, [slidesPrincipales, slidesAnnexes, durationMinutes]);

  const chargementActif: ModeChargement | null = extractionEnCours
    ? "extraction"
    : storyboardEnCours
      ? "storyboard"
      : renduEnCours
        ? "rendu"
        : null;

  const glisserSlideProps = (uid: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(MIME_SLIDE_DND, uid);
      e.dataTransfer.effectAllowed = "move";
      setSlideGlisseeUid(uid);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(MIME_SLIDE_DND)) return;
      e.preventDefault();
      setSlideCibleDropUid(uid);
    },
    onDrop: (e: React.DragEvent) => {
      const srcUid = e.dataTransfer.getData(MIME_SLIDE_DND);
      if (!srcUid) return;
      e.preventDefault();
      setSlideGlisseeUid(null);
      setSlideCibleDropUid(null);
      reordonnerParUid(srcUid, uid);
    },
    onDragEnd: () => {
      setSlideGlisseeUid(null);
      setSlideCibleDropUid(null);
    },
  });

  const renderMiniature = (slide: SlideUI, indexDansGroupe: number) => {
    const uid = slide._uid;
    const active = slideActive?._uid === uid;
    const estCible = slideCibleDropUid === uid && slideGlisseeUid !== null && slideGlisseeUid !== uid;
    const numero = slide.is_appendix ? `Q${indexDansGroupe + 1}` : String(indexDansGroupe + 1);
    return (
      <li key={uid} className="flex w-[148px] flex-none items-start gap-2 lg:w-auto">
        <span
          aria-hidden="true"
          className={`w-6 flex-none pt-1 text-right text-xs font-medium ${active ? "text-accent" : "text-ink-subtle"}`}
        >
          {numero}
        </span>
        <button
          type="button"
          {...glisserSlideProps(uid)}
          onClick={() => setSlideActiveUid(uid)}
          aria-current={active ? "true" : undefined}
          aria-label={t.ui.slideLabel(numero, slide.headline)}
          title={t.ui.dragHint}
          className={`block w-full cursor-pointer overflow-hidden rounded-md border-2 p-0 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
            estCible ? "border-accent bg-accent-soft" : active ? "border-accent" : "border-transparent hover:border-line-strong"
          }`}
        >
          <div className="pointer-events-none">
            <SlideCanvas
              slide={slide}
              deckStyle={deckStyle}
              customAccent={customAccent}
              customTheme={themePersonnaliseActif}
              subtitleFallback={!slide.is_appendix && indexDansGroupe === 0 ? storyboard?.subtitle : ""}
              editable={false}
            />
          </div>
        </button>
      </li>
    );
  };

  return (
    <>
      <input
        ref={inputProjetRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) void ouvrirProjetJson(fichier);
          e.target.value = "";
        }}
      />
      <input
        ref={inputDocumentRef}
        type="file"
        accept={EXTENSIONS_ACCEPTEES}
        className="hidden"
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) void extraireFichier(fichier);
          e.target.value = "";
        }}
      />

      {/* ==================== PRÉPARER : document, audience, durée ==================== */}
      {etape === 1 && (
        <section className="mx-auto flex w-full max-w-[640px] flex-col gap-8">
          <div className="nn-page-head">
            <div>
              <h1 className="nn-page-title">{t.ui.prepTitle}</h1>
              <p className="nn-page-subtitle">{t.ui.prepSubtitle}</p>
            </div>
            {storyboard && (
              <button type="button" className="nn-btn nn-btn-secondary" onClick={() => setEtape(2)}>
                {t.ui.backToStudio}
              </button>
            )}
          </div>

          <MessagesAtelier
            erreur={erreur}
            onFermerErreur={() => setErreur(null)}
            toast={toastInfo}
            peutAnnuler={pileUndo.length > 0}
            onAnnuler={annulerAction}
            onFermerToast={() => setToastInfo(null)}
          />

          {/* Document : zone de dépôt, ou une ligne une fois chargé */}
          {extractionInfo || markdown.trim() || texteSourceVisible ? (
            <div className="flex flex-col gap-3">
              <div className="nn-card flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <Icone nom="fichier" taille={22} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-medium text-ink">
                    {extractionEnCours ? t.ui.extracting : extractionInfo?.filename ?? t.ui.pastedText}
                  </span>
                  <span className="text-[13px] text-ink-subtle">
                    {t.ui.docStats(
                      markdown.trim() ? markdown.trim().split(/\s+/).length : 0,
                      extractionInfo?.imagesCount ?? 0,
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  className="nn-btn nn-btn-secondary"
                  aria-expanded={texteSourceVisible}
                  onClick={() => setTexteSourceVisible((v) => !v)}
                >
                  {texteSourceVisible ? t.ui.hideText : t.ui.showText}
                </button>
                <button
                  type="button"
                  className="nn-btn nn-btn-secondary"
                  disabled={extractionEnCours}
                  onClick={() => inputDocumentRef.current?.click()}
                >
                  {t.ui.changeDoc}
                </button>
              </div>
              {texteSourceVisible && (
                <textarea
                  aria-label={t.ui.sourceTextAria}
                  className="nn-input min-h-[220px] py-2.5 font-mono text-[13px]"
                  placeholder={t.ui.pastePlaceholder}
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                />
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setGlisserDocument(true);
              }}
              onDragLeave={() => setGlisserDocument(false)}
              onDrop={(e) => {
                e.preventDefault();
                setGlisserDocument(false);
                const fichier = e.dataTransfer.files?.[0];
                if (!fichier) return;
                if (fichier.name.toLowerCase().endsWith(".json")) {
                  void ouvrirProjetJson(fichier);
                } else {
                  void extraireFichier(fichier);
                }
              }}
              className={`flex flex-col items-center justify-center gap-3 rounded-[14px] border-2 border-dashed px-6 py-10 text-center transition-colors ${
                glisserDocument ? "border-accent bg-accent-soft" : "border-line-dashed bg-surface"
              }`}
            >
              <p className="m-0 text-base font-medium text-ink">
                {extractionEnCours ? t.ui.extracting : t.ui.dropPrompt}
              </p>
              <p className="m-0 text-[13px] text-ink-subtle">{t.ui.dropFormats}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  className="nn-btn nn-btn-secondary"
                  disabled={extractionEnCours}
                  onClick={() => inputDocumentRef.current?.click()}
                >
                  {t.ui.chooseDoc}
                </button>
                <button type="button" className="nn-btn nn-btn-soft" onClick={() => setTexteSourceVisible(true)}>
                  {t.ui.pasteText}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <span id="choix-audience" className="text-[15px] font-bold text-ink">
              {t.ui.forWhom}
            </span>
            <div
              className="nn-segmented h-11 w-full [&>button]:flex-1 [&>button]:text-[15px]"
              role="group"
              aria-labelledby="choix-audience"
            >
              {AUDIENCES.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  aria-pressed={audiencePreset === a.value}
                  onClick={() => setAudiencePreset(a.value)}
                >
                  {t.ui.audiences[a.value]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <span id="choix-duree" className="text-[15px] font-bold text-ink">
              {t.ui.howLong}
            </span>
            <div
              className="nn-segmented h-11 w-full [&>button]:flex-1 [&>button]:text-[15px]"
              role="group"
              aria-labelledby="choix-duree"
            >
              {DUREES.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={durationMinutes === d.value}
                  onClick={() => choisirDuree(d.value)}
                >
                  {t.durations[d.value].label}
                </button>
              ))}
            </div>
            <span className="text-[13px] text-ink-subtle">{t.ui.aboutSlides(nbSlides)}</span>
          </div>

          <div className="flex flex-col gap-4">
            <button
              type="button"
              aria-expanded={optionsOuvertes}
              aria-controls="options-generation"
              className="flex min-h-[44px] items-center gap-2 self-start border-0 bg-transparent p-0 text-sm font-medium text-accent"
              onClick={() => setOptionsOuvertes((v) => !v)}
            >
              <Icone nom={optionsOuvertes ? "chevronBas" : "chevronDroite"} taille={16} />
              {t.ui.moreOptions}
            </button>
            {optionsOuvertes && (
              <div id="options-generation" className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="titre-souhaite" className="text-sm font-medium text-ink">
                    {t.ui.titleLabel}
                  </label>
                  <input
                    id="titre-souhaite"
                    type="text"
                    className="nn-input"
                    value={titreSouhaite}
                    onChange={(e) => setTitreSouhaite(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="public-cible" className="text-sm font-medium text-ink">
                    {t.ui.audienceNoteLabel}
                  </label>
                  <input
                    id="public-cible"
                    type="text"
                    className="nn-input"
                    aria-describedby="public-cible-aide"
                    value={publicCible}
                    onChange={(e) => setPublicCible(e.target.value)}
                  />
                  <span id="public-cible-aide" className="text-[13px] text-ink-subtle">
                    {t.ui.audienceNoteHelp}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="theme-initial" className="text-sm font-medium text-ink">
                    {t.ui.paletteLabel}
                  </label>
                  <select
                    id="theme-initial"
                    className="nn-input"
                    value={deckStyle}
                    onChange={(e) => {
                      setDeckStyle(e.target.value as DeckStyle);
                      setHtmlObsolete(true);
                    }}
                  >
                    {STYLES_DECK.map((s) => (
                      <option key={s.value} value={s.value}>
                        {t.styles[s.value].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="nb-slides" className="text-sm font-medium text-ink">
                    {t.ui.slideCountLabel(nbSlides)}
                  </label>
                  <input
                    id="nb-slides"
                    type="range"
                    min={4}
                    max={22}
                    value={nbSlides}
                    onChange={(e) => setNbSlides(Number(e.target.value))}
                    className="mt-3 w-full accent-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label htmlFor="rythme-themes" className="text-sm font-medium text-ink">
                    {t.ui.rhythmLabel}
                  </label>
                  <select
                    id="rythme-themes"
                    className="nn-input"
                    aria-describedby="rythme-themes-aide"
                    value={themeMode}
                    onChange={(e) => setThemeMode(e.target.value as ThemeMode)}
                  >
                    {MODES_THEME.map((mode) => (
                      <option key={mode} value={mode}>
                        {t.ui.rhythmOptions[mode]}
                      </option>
                    ))}
                  </select>
                  <span id="rythme-themes-aide" className="text-[13px] text-ink-subtle">
                    {t.ui.rhythmHelp}
                  </span>
                </div>
                <label className="nn-check sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={includeAppendix}
                    onChange={(e) => setIncludeAppendix(e.target.checked)}
                  />
                  <span>{t.ui.appendixOption}</span>
                </label>
              </div>
            )}
          </div>

          {ia && !ia.configure && (
            <p className="m-0 rounded border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning-text">
              {t.step1.aiWarning}
            </p>
          )}

          {(chargementActif === "extraction" || chargementActif === "storyboard") && (
            <BarreChargement
              mode={chargementActif}
              etape={chargementActif === "storyboard" ? etapeGeneration : null}
              modeleIA={ia?.configure ? ia.modele : undefined}
              onCancel={annulerRequeteEnCours}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
            <button
              type="button"
              className="min-h-[44px] border-0 bg-transparent p-0 text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline"
              onClick={() => inputProjetRef.current?.click()}
            >
              {t.ui.openProject}
            </button>
            <button
              type="button"
              className="nn-btn nn-btn-primary min-h-[48px] px-7"
              disabled={storyboardEnCours || extractionEnCours || !markdown.trim()}
              onClick={() => void genererSlides()}
            >
              {storyboardEnCours ? t.ui.creating : t.ui.create}
            </button>
          </div>
        </section>
      )}

      {/* ==================== ATELIER : miniatures, grande slide, réglages ==================== */}
      {etape === 2 && storyboard && (
        <section className="flex flex-col gap-5">
          <div className="nn-page-head">
            <div>
              <input
                aria-label={t.ui.deckTitleAria}
                className="nn-page-title -mx-2 w-full min-w-0 rounded border border-transparent bg-transparent px-2 hover:border-line focus:border-line-strong focus:outline-none"
                value={storyboard.title}
                onChange={(e) => appliquerMutation((c) => ({ ...c, title: e.target.value }), false)}
              />
              <div className="flex flex-wrap items-center gap-x-2 text-[15px] text-ink-muted">
                <input
                  aria-label={t.ui.deckSubtitleAria}
                  placeholder={t.ui.deckSubtitlePh}
                  className="-mx-2 min-w-0 max-w-full rounded border border-transparent bg-transparent px-2 py-0.5 text-ink-muted placeholder:text-ink-subtle hover:border-line focus:border-line-strong focus:outline-none"
                  size={Math.max(14, storyboard.subtitle.length)}
                  value={storyboard.subtitle}
                  onChange={(e) => appliquerMutation((c) => ({ ...c, subtitle: e.target.value }), false)}
                />
                <span
                  className={statsRythme.ecartSecondes > 120 ? "text-warning-text" : ""}
                  title={t.ui.paceTitle}
                >
                  {t.ui.deckMeta(statsRythme.principales, formaterDuree(statsRythme.secondesTotales), durationMinutes)}
                </span>
              </div>
              {(storyboard.key_message || storyboard.audience_action) && (
                <dl className="m-0 mt-2 flex flex-col gap-0.5 text-sm">
                  {storyboard.key_message && (
                    <div className="flex flex-wrap gap-x-1.5">
                      <dt className="font-medium text-ink">{t.ui.keyMessage}</dt>
                      <dd className="m-0 text-ink-muted">{storyboard.key_message}</dd>
                    </div>
                  )}
                  {storyboard.audience_action && (
                    <div className="flex flex-wrap gap-x-1.5">
                      <dt className="font-medium text-ink">{t.ui.audienceAction}</dt>
                      <dd className="m-0 text-ink-muted">{storyboard.audience_action}</dd>
                    </div>
                  )}
                </dl>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="nn-icon-btn"
                disabled={pileUndo.length === 0}
                onClick={annulerAction}
                title={t.step2.undoTitle}
                aria-label={t.step2.undoAria}
              >
                <Icone nom="annuler" />
              </button>
              <button
                type="button"
                className="nn-icon-btn"
                disabled={pileRedo.length === 0}
                onClick={retablirAction}
                title={t.step2.redoTitle}
                aria-label={t.step2.redoAria}
              >
                <Icone nom="retablir" />
              </button>
              <span aria-hidden="true" className="mx-1 h-6 w-px bg-line" />
              <button
                type="button"
                aria-expanded={apparenceOuverte}
                aria-controls="panneau-apparence"
                className={`nn-btn ${apparenceOuverte ? "nn-btn-soft" : "nn-btn-secondary"}`}
                onClick={() => setApparenceOuverte((v) => !v)}
              >
                <Icone nom="palette" taille={16} />
                {t.step2.appearance}
              </button>

              <div className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuExportOuvert}
                  disabled={renduEnCours}
                  className="nn-btn nn-btn-secondary"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuExportOuvert((v) => !v);
                  }}
                >
                  {t.ui.export}
                  <Icone nom="chevronBas" taille={14} />
                </button>
                {menuExportOuvert && (
                  <MenuActions
                    className="right-0 top-12 min-w-[240px]"
                    onFermer={() => setMenuExportOuvert(false)}
                    actions={[
                      { label: t.ui.exportHtml, onClick: () => void rendreHtml(storyboard, { telechargerDirect: true }) },
                      { label: t.ui.exportPdf, onClick: () => void rendreHtml(storyboard, { exporterPdf: true }) },
                      { label: t.ui.exportMemo, onClick: () => void exporterMemoOral(storyboard) },
                      { label: t.ui.exportProject, onClick: sauvegarderProjetJson, separe: true },
                    ]}
                  />
                )}
              </div>

              <button type="button" className="nn-btn nn-btn-primary" disabled={renduEnCours} onClick={presenter}>
                <Icone nom="lecture" taille={14} />
                {t.step2.presentCta}
              </button>
            </div>
          </div>

          <MessagesAtelier
            erreur={erreur}
            onFermerErreur={() => setErreur(null)}
            toast={toastInfo}
            peutAnnuler={pileUndo.length > 0}
            onAnnuler={annulerAction}
            onFermerToast={() => setToastInfo(null)}
          />

          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            {/* Miniatures : slides principales puis annexes */}
            <nav aria-label={t.ui.slidesNavAria} className="flex flex-col gap-3 lg:w-[176px] lg:flex-none">
              <ol className="m-0 flex list-none gap-3 overflow-x-auto p-0 pb-1 lg:flex-col lg:overflow-visible">
                {slidesPrincipales.map((s, idx) => renderMiniature(s, idx))}
              </ol>
              <button
                type="button"
                className="nn-btn nn-btn-secondary self-start border-dashed lg:ml-8 lg:self-stretch"
                onClick={() => ajouterSlide(false)}
              >
                {t.ui.addSlide}
              </button>
              <div className="mt-2 flex flex-col gap-3 border-t border-line pt-3 lg:ml-8">
                <span className="text-[13px] font-medium text-ink-muted" title={t.ui.appendixHelp}>
                  {t.ui.appendixTitle(slidesAnnexes.length)}
                </span>
              </div>
              {slidesAnnexes.length > 0 && (
                <ol className="m-0 flex list-none gap-3 overflow-x-auto p-0 pb-1 lg:flex-col lg:overflow-visible">
                  {slidesAnnexes.map((s, idx) => renderMiniature(s, idx))}
                </ol>
              )}
              <button
                type="button"
                className="nn-btn nn-btn-secondary self-start border-dashed lg:ml-8 lg:self-stretch"
                onClick={() => ajouterSlide(true)}
              >
                {t.ui.addAppendix}
              </button>
            </nav>

            {/* Slide active en grand, réglages de cette slide en dessous */}
            {slideActive && (
              <div className="flex min-w-0 flex-1 flex-col gap-4">
                {reformulationOuverteUid === slideActive._uid && (
                  <PanneauReformulation
                    uid={slideActive._uid}
                    enCours={reformulationEnCoursUid === slideActive._uid}
                    consigne={consigneReformulation}
                    onConsigneChange={setConsigneReformulation}
                    onSubmit={(txt) => void reformulerSlide(slideActive._uid, txt)}
                    onClose={() => setReformulationOuverteUid(null)}
                  />
                )}

                <SlideCanvas
                  key={slideActive._uid}
                  slide={slideActive}
                  deckStyle={deckStyle}
                  customAccent={customAccent}
                  customTheme={themePersonnaliseActif}
                  subtitleFallback={slideActiveIdx === 0 ? storyboard.subtitle : ""}
                  editable
                  onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                  onError={setErreur}
                  onOverflowChange={(ov) =>
                    setDebordements((prev) =>
                      prev[slideActive._uid] === ov ? prev : { ...prev, [slideActive._uid]: ov },
                    )
                  }
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex items-center gap-2 text-[13px] text-ink-muted">
                    {t.ui.layoutLabel}
                    <select
                      className="nn-input w-auto"
                      value={slideActive.layout}
                      onChange={(e) => changerLayoutSlide(slideActive._uid, e.target.value as SlideLayout)}
                    >
                      {LAYOUTS.map((l) => (
                        <option key={l.value} value={l.value}>
                          {t.layouts[l.value]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="nn-segmented h-10" role="group" aria-label={t.step2.focusThemeAria}>
                    <button
                      type="button"
                      aria-pressed={slideActive.theme === "dark"}
                      onClick={() => modifierSlideParUid(slideActive._uid, { theme: "dark" }, true)}
                    >
                      {t.step2.dark}
                    </button>
                    <button
                      type="button"
                      aria-pressed={slideActive.theme === "light"}
                      onClick={() => modifierSlideParUid(slideActive._uid, { theme: "light" }, true)}
                    >
                      {t.step2.light}
                    </button>
                  </div>
                  {debordements[slideActive._uid] && (
                    <span className="nn-chip nn-chip-danger" title={t.step2.overflowTitle}>
                      {t.ui.overflow}
                    </span>
                  )}
                  {(slideActive.alerts?.length ?? 0) > 0 && (
                    <span className="nn-chip nn-chip-warning">{t.ui.checks(slideActive.alerts?.length ?? 0)}</span>
                  )}

                  <span className="flex-1" />

                  {galerieImages.length > 0 && (
                    <button
                      type="button"
                      aria-expanded={galerieOuverte}
                      className={`nn-btn ${galerieOuverte ? "nn-btn-soft" : "nn-btn-secondary"}`}
                      onClick={() => setGalerieOuverte((v) => !v)}
                    >
                      {t.ui.images(galerieImages.length)}
                    </button>
                  )}
                  {slideActive.layout === "custom_visual" && (
                    <button
                      type="button"
                      aria-expanded={Boolean(customSvgOuvert[slideActive._uid])}
                      className={`nn-btn ${customSvgOuvert[slideActive._uid] ? "nn-btn-soft" : "nn-btn-secondary"}`}
                      onClick={() => setCustomSvgOuvert((prev) => ({ ...prev, [slideActive._uid]: !prev[slideActive._uid] }))}
                    >
                      {t.ui.drawing}
                    </button>
                  )}
                  {LAYOUTS_CHART.includes(slideActive.layout) && (
                    <button
                      type="button"
                      aria-expanded={Boolean(donneesOuvertes[slideActive._uid])}
                      className={`nn-btn ${donneesOuvertes[slideActive._uid] ? "nn-btn-soft" : "nn-btn-secondary"}`}
                      onClick={() => setDonneesOuvertes((prev) => ({ ...prev, [slideActive._uid]: !prev[slideActive._uid] }))}
                    >
                      {t.step2.btnData}
                    </button>
                  )}
                  {slideActive.layout === "split_visual" && (
                    <button
                      type="button"
                      aria-expanded={Boolean(diagrammeOuvert[slideActive._uid])}
                      className={`nn-btn ${diagrammeOuvert[slideActive._uid] ? "nn-btn-soft" : "nn-btn-secondary"}`}
                      onClick={() => setDiagrammeOuvert((prev) => ({ ...prev, [slideActive._uid]: !prev[slideActive._uid] }))}
                    >
                      {t.step2.btnDiagram}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-expanded={reformulationOuverteUid === slideActive._uid}
                    className="nn-btn border-0 bg-ia-soft text-ia hover:opacity-90"
                    onClick={() => {
                      setReformulationOuverteUid(reformulationOuverteUid === slideActive._uid ? null : slideActive._uid);
                      setConsigneReformulation("");
                    }}
                  >
                    {reformulationEnCoursUid === slideActive._uid ? t.step2.focusRewriteBusy : t.step2.btnRewrite}
                  </button>
                  <button
                    type="button"
                    aria-expanded={Boolean(notesOuvertes[slideActive._uid])}
                    className={`nn-btn ${notesOuvertes[slideActive._uid] ? "nn-btn-soft" : "nn-btn-secondary"}`}
                    onClick={() => setNotesOuvertes((prev) => ({ ...prev, [slideActive._uid]: !prev[slideActive._uid] }))}
                  >
                    {t.step2.btnNotes}
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      className="nn-icon-btn"
                      aria-haspopup="menu"
                      aria-expanded={menuCarteOuvertUid === slideActive._uid}
                      aria-label={t.step2.moreActionsTitle}
                      title={t.step2.moreActionsTitle}
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuCarteOuvertUid(menuCarteOuvertUid === slideActive._uid ? null : slideActive._uid);
                      }}
                    >
                      <Icone nom="points" />
                    </button>
                    {menuCarteOuvertUid === slideActive._uid && (
                      <MenuActions
                        className="bottom-12 right-0 min-w-[220px]"
                        onFermer={() => setMenuCarteOuvertUid(null)}
                        actions={[
                          {
                            label: t.ui.moveUp,
                            disabled: (slideActive.is_appendix ? slidesAnnexes : slidesPrincipales)[0]?._uid === slideActive._uid,
                            onClick: () => deplacerParDelta(slideActive._uid, -1),
                          },
                          {
                            label: t.ui.moveDown,
                            disabled:
                              (slideActive.is_appendix ? slidesAnnexes : slidesPrincipales).slice(-1)[0]?._uid ===
                              slideActive._uid,
                            onClick: () => deplacerParDelta(slideActive._uid, 1),
                          },
                          { label: t.ui.duplicate, onClick: () => dupliquerSlide(slideActive._uid) },
                          {
                            label: slideActive.is_appendix ? t.ui.toMain : t.ui.toAppendix,
                            onClick: () =>
                              modifierSlideParUid(slideActive._uid, { is_appendix: !slideActive.is_appendix }, true),
                          },
                          {
                            label: t.ui.deleteSlide,
                            danger: true,
                            separe: true,
                            disabled: storyboard.slides.length <= 1,
                            onClick: () => supprimerSlide(slideActive._uid),
                          },
                        ]}
                      />
                    )}
                  </div>
                </div>

                {(slideActive.alerts?.length ?? 0) > 0 && (
                  <div
                    role="status"
                    className="flex flex-col gap-2 rounded border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning-text"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium">{t.ui.checksTitle}</span>
                      <button
                        type="button"
                        className="nn-btn nn-btn-secondary h-8 px-3 text-[13px]"
                        onClick={() => modifierSlideParUid(slideActive._uid, { alerts: [] }, true)}
                      >
                        {t.ui.checksDismiss}
                      </button>
                    </div>
                    <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
                      {slideActive.alerts?.map((alerte, i) => (
                        <li key={i}>{alerte}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {slideActive.source_excerpt && (
                  <figure className="m-0 flex flex-col gap-1 rounded border border-line bg-surface px-4 py-3 text-sm">
                    <figcaption className="text-[13px] text-ink-subtle">{t.ui.sourceExcerpt}</figcaption>
                    <blockquote className="m-0 border-l-2 border-accent pl-3 italic text-ink">{slideActive.source_excerpt}</blockquote>
                  </figure>
                )}

                {galerieOuverte && galerieImages.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-[13px] text-ink-subtle">{t.ui.imagesHelp}</span>
                    <div className="flex gap-3 overflow-x-auto pb-1">
                      {galerieImages.map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(MIME_IMAGE_GALERIE, img.data_url);
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          onClick={() => appliquerImageGalerie(img)}
                          title={img.name}
                          aria-label={t.ui.useImage(img.name)}
                          className="w-[132px] flex-none overflow-hidden rounded-md border border-line bg-surface-2 p-0 transition-colors hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                        >
                          <img src={img.data_url} alt="" className="block aspect-video w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {slideActive.layout === "custom_visual" && customSvgOuvert[slideActive._uid] && (
                  <EditeurCustomVisual
                    uid={slideActive._uid}
                    customSvg={slideActive.custom_svg ?? ""}
                    imagePrompt={slideActive.image_prompt ?? ""}
                    onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                    onClose={() => setCustomSvgOuvert((prev) => ({ ...prev, [slideActive._uid]: false }))}
                  />
                )}

                {LAYOUTS_CHART.includes(slideActive.layout) && donneesOuvertes[slideActive._uid] && (
                  <EditeurChartData
                    uid={slideActive._uid}
                    slide={slideActive}
                    onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                    onClose={() => setDonneesOuvertes((prev) => ({ ...prev, [slideActive._uid]: false }))}
                  />
                )}

                {slideActive.layout === "split_visual" && diagrammeOuvert[slideActive._uid] && (
                  <EditeurDiagramme
                    uid={slideActive._uid}
                    code={slideActive.diagram_code ?? ""}
                    onChange={(code) =>
                      modifierSlideParUid(slideActive._uid, { diagram_code: code || null, image_data: null }, false)
                    }
                    onClose={() => setDiagrammeOuvert((prev) => ({ ...prev, [slideActive._uid]: false }))}
                  />
                )}

                {notesOuvertes[slideActive._uid] && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="notes-slide" className="text-[13px] font-medium text-ink-muted">
                      {t.ui.notesLabel(formaterDuree(estimerSecondesSlide(slideActive)))}
                    </label>
                    <textarea
                      id="notes-slide"
                      className="nn-input min-h-[96px] py-2 text-sm"
                      value={slideActive.speaker_notes}
                      onChange={(e) => modifierSlideParUid(slideActive._uid, { speaker_notes: e.target.value }, false)}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Panneau Apparence : palettes, thèmes, transition */}
            {apparenceOuverte && (
              <aside
                id="panneau-apparence"
                aria-labelledby="titre-apparence"
                className={`nn-card flex flex-col gap-5 p-5 lg:flex-none ${editeurThemeOuvert ? "lg:w-[560px]" : "lg:w-[340px]"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 id="titre-apparence" className="m-0 text-[19px] font-bold text-ink">
                    {t.step2.appearance}
                  </h2>
                  <button
                    type="button"
                    className="nn-icon-btn"
                    aria-label={t.ui.closePanel}
                    onClick={() => setApparenceOuverte(false)}
                  >
                    <Icone nom="fermer" />
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">{t.ui.animPreview}</span>
                    <button
                      type="button"
                      className="nn-btn nn-btn-secondary h-8 px-3 text-[13px]"
                      disabled={!apercuHtml}
                      onClick={rejouerApercu}
                    >
                      {t.ui.animReplay}
                    </button>
                  </div>
                  <div className="aspect-video w-full overflow-hidden rounded-md border border-line bg-surface-2">
                    {apercuHtml && (
                      <iframe
                        ref={apercuFrameRef}
                        title={t.ui.animPreview}
                        srcDoc={apercuHtml}
                        sandbox="allow-scripts"
                        tabIndex={-1}
                        className="pointer-events-none block h-full w-full border-0"
                        onLoad={rejouerApercu}
                      />
                    )}
                  </div>
                  <span className="text-[13px] text-ink-subtle">{t.ui.animPreviewHelp}</span>
                </div>

                <div className="flex flex-col gap-2.5 border-t border-line pt-4">
                  <span className="text-sm font-bold text-ink">{t.ui.palette}</span>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
                    {STYLES_DECK.map((s) => {
                      const actif = !themePersonnaliseActif && deckStyle === s.value;
                      const loc = t.styles[s.value];
                      return (
                        <button
                          key={s.value}
                          type="button"
                          onClick={() => selectionnerStyleIntegree(s.value)}
                          title={loc.description}
                          aria-pressed={actif}
                          className="flex cursor-pointer flex-col gap-1.5 border-0 bg-transparent p-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          <ApercuPalette style={s.value} accent={customAccent} actif={actif} />
                          <span className={`text-[13px] ${actif ? "font-medium text-accent" : "text-ink-muted"}`}>
                            {loc.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {!themePersonnaliseActif && deckStyle === "corporate" && (
                    <label htmlFor="brand-accent-picker" className="flex items-center gap-2 text-sm text-ink">
                      <input
                        id="brand-accent-picker"
                        type="color"
                        value={customAccent}
                        onChange={(e) => {
                          setCustomAccent(e.target.value.toUpperCase());
                          setHtmlObsolete(true);
                        }}
                        className="h-8 w-10 cursor-pointer rounded border border-line-strong bg-transparent p-0.5"
                      />
                      {t.ui.brandColor}
                    </label>
                  )}
                </div>

                <SectionThemesPersonnalises
                  idPrefix="apparence"
                  themes={customThemes}
                  activeThemeId={themePersonnaliseActif?.id ?? null}
                  editeurOuvert={editeurThemeOuvert}
                  brouillon={themeBrouillon}
                  sauvegardeEnCours={sauvegardeThemeEnCours}
                  suppressionThemeId={suppressionThemeId}
                  onSelect={selectionnerThemePersonnalise}
                  onNouveau={ouvrirNouveauTheme}
                  onModifier={ouvrirEditionTheme}
                  onSupprimer={(theme) => void supprimerThemePersonnalise(theme)}
                  onChangeBrouillon={(patch) => {
                    setThemeBrouillon((prev) => (prev ? { ...prev, ...patch } : prev));
                    setHtmlObsolete(true);
                  }}
                  onEnregistrer={() => void sauvegarderThemeBrouillon()}
                  onFermerEditeur={() => {
                    setEditeurThemeOuvert(false);
                    setThemeBrouillon(null);
                    setHtmlObsolete(true);
                  }}
                  onErreur={setErreur}
                />

                <div className="flex flex-col gap-3 border-t border-line pt-4">
                  <label htmlFor="deck-transition" className="flex flex-col gap-1.5 text-sm font-bold text-ink">
                    {t.ui.transition}
                    <select
                      id="deck-transition"
                      className="nn-input font-normal"
                      value={deckTransition}
                      onChange={(e) => {
                        setDeckTransition(e.target.value as DeckTransition);
                        setHtmlObsolete(true);
                      }}
                    >
                      {TRANSITIONS_DECK.map((tr) => (
                        <option key={tr.value} value={tr.value}>
                          {t.transitions[tr.value]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="nn-check">
                    <input
                      type="checkbox"
                      checked={progressiveReveal}
                      onChange={(e) => {
                        setProgressiveReveal(e.target.checked);
                        setHtmlObsolete(true);
                      }}
                    />
                    <span>{t.ui.reveal}</span>
                  </label>
                </div>
              </aside>
            )}
          </div>
        </section>
      )}

      {chargementActif === "rendu" && !presentationOuverte && <BarreChargement mode="rendu" />}

      {/* ==================== PRÉSENTATION PLEIN ÉCRAN ==================== */}
      {presentationOuverte && (
        <div role="dialog" aria-modal="true" aria-label={t.ui.presentationAria} className="fixed inset-0 z-50 bg-black">
          {htmlDeck && !renduEnCours ? (
            <iframe
              title={storyboard?.title ?? t.step3.iframeDefaultTitle}
              srcDoc={htmlDeck}
              className="h-full w-full border-0"
              allowFullScreen
              onLoad={(e) => e.currentTarget.contentWindow?.focus()}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/80">{t.ui.preparing}</div>
          )}
          <button
            type="button"
            onClick={fermerPresentation}
            className="absolute left-4 top-4 min-h-[40px] rounded-lg border border-white/30 bg-black/50 px-3.5 text-sm font-medium text-white opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100"
          >
            {t.ui.exitPresentation}
          </button>
        </div>
      )}
    </>
  );
};

/* ==================== Petits composants de l'atelier ==================== */

// Aperçu d'une palette intégrée : une moitié sombre, une moitié claire, avec les vraies couleurs des slides
const ApercuPalette: React.FC<{ style: DeckStyle; accent: string; actif: boolean }> = ({ style, accent, actif }) => {
  const moitie = (theme: SlideTheme) => (
    <div
      className="sf-slide"
      data-theme={theme}
      style={{ width: "50%", height: "100%", padding: "0 10px", justifyContent: "center", gap: 5 }}
    >
      <span style={{ fontFamily: "var(--sf-font-display)", fontWeight: 700, fontSize: 15, lineHeight: 1, color: "var(--s-ink)" }}>
        Aa
      </span>
      <span style={{ display: "block", width: 22, height: 3, borderRadius: 2, background: "var(--s-accent)" }} />
    </div>
  );
  return (
    <div
      aria-hidden="true"
      className={`sf-canvas-stage flex overflow-hidden rounded-lg ${actif ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "ring-1 ring-line"}`}
      data-deck-style={style}
      style={{
        position: "relative",
        width: "100%",
        height: 52,
        transform: "none",
        ...(style === "corporate" ? ({ "--brand-accent": accent } as React.CSSProperties) : {}),
      }}
    >
      {moitie("dark")}
      {moitie("light")}
    </div>
  );
};

type NomIcone =
  | "annuler"
  | "retablir"
  | "palette"
  | "chevronBas"
  | "chevronDroite"
  | "lecture"
  | "fichier"
  | "points"
  | "fermer";

const Icone: React.FC<{ nom: NomIcone; taille?: number }> = ({ nom, taille = 18 }) => {
  const traits: Record<NomIcone, React.ReactNode> = {
    annuler: (
      <>
        <path d="M9 14L4 9l5-5" />
        <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
      </>
    ),
    retablir: (
      <>
        <path d="M15 14l5-5-5-5" />
        <path d="M20 9H10a6 6 0 0 0 0 12h3" />
      </>
    ),
    palette: (
      <>
        <circle cx="13.5" cy="6.5" r="1.5" />
        <circle cx="17.5" cy="10.5" r="1.5" />
        <circle cx="8.5" cy="7.5" r="1.5" />
        <path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A5.6 5.6 0 0 0 22 9.8C22 5.5 17.5 2 12 2z" />
      </>
    ),
    chevronBas: <path d="M6 9l6 6 6-6" />,
    chevronDroite: <path d="M9 6l6 6-6 6" />,
    lecture: <path d="M7 4l13 8-13 8z" fill="currentColor" />,
    fichier: (
      <>
        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
        <path d="M14 3v6h6" />
      </>
    ),
    points: (
      <>
        <circle cx="5" cy="12" r="1.6" fill="currentColor" />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        <circle cx="19" cy="12" r="1.6" fill="currentColor" />
      </>
    ),
    fermer: <path d="M18 6L6 18M6 6l12 12" />,
  };
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {traits[nom]}
    </svg>
  );
};

const MenuActions: React.FC<{
  className?: string;
  onFermer: () => void;
  actions: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; separe?: boolean }[];
}> = ({ className = "", onFermer, actions }) => (
  <div
    role="menu"
    onClick={(e) => e.stopPropagation()}
    className={`nn-card absolute z-20 flex flex-col p-1.5 shadow-lg ${className}`}
  >
    {actions.map((a) => (
      <React.Fragment key={a.label}>
        {a.separe && <div role="separator" className="mx-2 my-1 h-px bg-line" />}
        <button
          type="button"
          role="menuitem"
          disabled={a.disabled}
          onClick={() => {
            onFermer();
            a.onClick();
          }}
          className={`flex min-h-[40px] items-center rounded-md border-0 bg-transparent px-3 text-left text-sm hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-50 ${
            a.danger ? "text-danger-text" : "text-ink-body"
          }`}
        >
          {a.label}
        </button>
      </React.Fragment>
    ))}
  </div>
);

const MessagesAtelier: React.FC<{
  erreur: string | null;
  onFermerErreur: () => void;
  toast: { message: string; peutAnnuler?: boolean } | null;
  peutAnnuler: boolean;
  onAnnuler: () => void;
  onFermerToast: () => void;
}> = ({ erreur, onFermerErreur, toast, peutAnnuler, onAnnuler, onFermerToast }) => {
  const { t } = useLang();
  return (
    <>
      {erreur && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded border border-danger bg-danger-soft px-4 py-3 text-sm text-danger-text"
        >
          <span>{erreur}</span>
          <button type="button" className="nn-icon-btn" onClick={onFermerErreur} aria-label={t.head.closeError}>
            <Icone nom="fermer" taille={16} />
          </button>
        </div>
      )}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded border border-line bg-success-soft px-4 py-2 text-sm text-success-text"
        >
          <span>{toast.message}</span>
          <div className="flex items-center gap-2">
            {toast.peutAnnuler && peutAnnuler && (
              <button type="button" className="nn-btn nn-btn-secondary min-h-[36px] px-3" onClick={onAnnuler}>
                {t.head.undo}
              </button>
            )}
            <button type="button" className="nn-icon-btn" onClick={onFermerToast} aria-label={t.head.closeToast}>
              <Icone nom="fermer" taille={16} />
            </button>
          </div>
        </div>
      )}
    </>
  );
};

/* ==================== Thèmes personnalisés (Vignettes + Éditeur live) ==================== */

const SectionThemesPersonnalises: React.FC<{
  idPrefix: string;
  themes: CustomTheme[];
  activeThemeId: string | null;
  editeurOuvert: boolean;
  brouillon: CustomTheme | null;
  sauvegardeEnCours: boolean;
  suppressionThemeId: string | null;
  onSelect: (theme: CustomTheme) => void;
  onNouveau: () => void;
  onModifier: (theme: CustomTheme) => void;
  onSupprimer: (theme: CustomTheme) => void;
  onChangeBrouillon: (patch: Partial<CustomTheme>) => void;
  onEnregistrer: () => void;
  onFermerEditeur: () => void;
  onErreur: (msg: string | null) => void;
}> = ({
  idPrefix,
  themes,
  activeThemeId,
  editeurOuvert,
  brouillon,
  sauvegardeEnCours,
  suppressionThemeId,
  onSelect,
  onNouveau,
  onModifier,
  onSupprimer,
  onChangeBrouillon,
  onEnregistrer,
  onFermerEditeur,
  onErreur,
}) => {
  const { t } = useLang();
  return (
  <div className="flex flex-col gap-3 border-t border-line pt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-bold text-ink">{t.themes.sectionTitle}</span>
      <button type="button" className="nn-btn nn-btn-soft min-h-[36px] px-3.5 text-xs" onClick={onNouveau}>
        {t.themes.newThemeBtn}
      </button>
    </div>

    {themes.length > 0 ? (
      <div className="grid grid-cols-2 gap-3">
        {themes.map((theme) => {
          const estActif = activeThemeId === theme.id && !editeurOuvert;
          const enSuppression = suppressionThemeId === theme.id;
          return (
            <div
              key={theme.id}
              className={`nn-card flex flex-col gap-2.5 p-3 transition-colors ${
                estActif ? "border-accent bg-accent-softer" : "bg-surface"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(theme)}
                aria-pressed={estActif}
                className="flex cursor-pointer flex-col gap-2 border-0 bg-transparent p-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {/* Vignette d'aperçu couleurs & style du thème */}
                <div className="grid grid-cols-2 overflow-hidden rounded border border-line">
                  <div
                    className="flex items-center justify-between px-2.5 py-2"
                    style={{ backgroundColor: theme.bg_dark, color: theme.text_dark }}
                  >
                    <span className="text-[11px] font-bold">Aa</span>
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: theme.accent }}
                    />
                  </div>
                  <div
                    className="flex items-center justify-between px-2.5 py-2"
                    style={{ backgroundColor: theme.bg_light, color: theme.text_light }}
                  >
                    <span className="text-[11px] font-bold">Aa</span>
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: theme.accent_2 }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate text-xs font-bold ${estActif ? "text-accent-ink" : "text-ink"}`}>
                    {theme.name}
                  </span>
                  {theme.logo_data_url && (
                    <img
                      src={theme.logo_data_url}
                      alt=""
                      className="h-4 max-w-[48px] object-contain"
                    />
                  )}
                </div>
              </button>

              <div className="flex items-center justify-end gap-1.5 border-t border-line pt-2">
                <button
                  type="button"
                  className="nn-btn nn-btn-secondary min-h-[36px] px-2.5 text-xs"
                  onClick={() => onModifier(theme)}
                >
                  {t.themes.editBtn}
                </button>
                <button
                  type="button"
                  disabled={enSuppression}
                  className="nn-btn nn-btn-secondary min-h-[36px] px-2.5 text-xs text-danger-text"
                  onClick={() => onSupprimer(theme)}
                >
                  {enSuppression ? "…" : t.themes.deleteBtn}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    ) : null}

    {editeurOuvert && brouillon && (
      <EditeurThemePersonnalise
        idPrefix={idPrefix}
        theme={brouillon}
        sauvegardeEnCours={sauvegardeEnCours}
        onChange={onChangeBrouillon}
        onEnregistrer={onEnregistrer}
        onFermer={onFermerEditeur}
        onErreur={onErreur}
      />
    )}
  </div>
  );
};

const CHAMPS_COULEUR_THEME: { key: keyof Pick<CustomTheme, "bg_light" | "text_light" | "bg_dark" | "text_dark" | "muted" | "accent" | "accent_2">; label: string }[] = [
  { key: "bg_light", label: "Fond clair" },
  { key: "text_light", label: "Texte clair" },
  { key: "bg_dark", label: "Fond sombre" },
  { key: "text_dark", label: "Texte sombre" },
  { key: "muted", label: "Texte secondaire" },
  { key: "accent", label: "Accent principal" },
  { key: "accent_2", label: "Accent secondaire" },
];

const EditeurThemePersonnalise: React.FC<{
  idPrefix: string;
  theme: CustomTheme;
  sauvegardeEnCours: boolean;
  onChange: (patch: Partial<CustomTheme>) => void;
  onEnregistrer: () => void;
  onFermer: () => void;
  onErreur: (msg: string | null) => void;
}> = ({ idPrefix, theme, sauvegardeEnCours, onChange, onEnregistrer, onFermer, onErreur }) => {
  const { t } = useLang();
  const inputLogoRef = React.useRef<HTMLInputElement | null>(null);

  const lireLogoBase64 = (fichier: File) => {
    onErreur(null);
    if (!fichier.type.startsWith("image/")) {
      onErreur(t.themes.errImageType);
      return;
    }
    if (fichier.size > 2 * 1024 * 1024) {
      onErreur(t.themes.errImageSize);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result.startsWith("data:image/")) {
        onChange({ logo_data_url: reader.result });
      } else {
        onErreur(t.themes.errImageRead);
      }
    };
    reader.onerror = () => onErreur(t.themes.errImageLoad);
    reader.readAsDataURL(fichier);
  };

  return (
    <div className="nn-card flex flex-col gap-4 border-accent bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-ink">
            {theme.id ? t.themes.editorEditTitle(theme.name) : t.themes.editorNewTitle}
          </span>
          <span className="nn-chip nn-chip-ia">{t.themes.liveBadge}</span>
        </div>
        <button type="button" className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs" onClick={onFermer}>
          {t.themes.closeBtn}
        </button>
      </div>

      {/* Nom + Polices */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-theme-name`} className="text-xs font-medium text-ink-muted">
            {t.themes.nameLabel}
          </label>
          <input
            id={`${idPrefix}-theme-name`}
            type="text"
            className="nn-input text-xs"
            value={theme.name}
            maxLength={80}
            placeholder={t.themes.namePh}
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-font-heading`} className="text-xs font-medium text-ink-muted">
            {t.themes.fontHeadingLabel}
          </label>
          <select
            id={`${idPrefix}-font-heading`}
            className="nn-input text-xs"
            value={
              POLICES_SYSTEME.some((p) => p.value === theme.font_heading)
                ? theme.font_heading
                : POLICES_SYSTEME[0].value
            }
            onChange={(e) => onChange({ font_heading: e.target.value })}
          >
            {t.themes.fonts.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-font-body`} className="text-xs font-medium text-ink-muted">
            {t.themes.fontBodyLabel}
          </label>
          <select
            id={`${idPrefix}-font-body`}
            className="nn-input text-xs"
            value={
              POLICES_SYSTEME.some((p) => p.value === theme.font_body)
                ? theme.font_body
                : POLICES_SYSTEME[0].value
            }
            onChange={(e) => onChange({ font_body: e.target.value })}
          >
            {t.themes.fonts.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 7 Color Pickers */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {CHAMPS_COULEUR_THEME.map((c) => (
          <label
            key={c.key}
            htmlFor={`${idPrefix}-color-${c.key}`}
            className="flex cursor-pointer flex-col gap-1.5 rounded border border-line bg-surface-2 p-2"
          >
            <span className="text-[11px] font-medium text-ink-muted">{t.themes.colors[c.key]}</span>
            <div className="flex items-center gap-2">
              <input
                id={`${idPrefix}-color-${c.key}`}
                type="color"
                value={theme[c.key]}
                onChange={(e) => onChange({ [c.key]: e.target.value.toUpperCase() } as Partial<CustomTheme>)}
                className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="font-mono text-[11px] text-ink">{theme[c.key]}</span>
            </div>
          </label>
        ))}
      </div>

      {/* Arrondi, Style de cartes, Motif de fond */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${idPrefix}-card-radius`} className="text-xs font-medium text-ink-muted">
            {t.themes.cardRadiusLabel} <strong className="font-mono text-accent">{theme.card_radius} px</strong>
          </label>
          <input
            id={`${idPrefix}-card-radius`}
            type="range"
            min={0}
            max={24}
            step={1}
            value={theme.card_radius}
            onChange={(e) => onChange({ card_radius: Number(e.target.value) })}
            className="mt-1.5 w-full accent-primary"
          />
          <div className="flex justify-between font-mono text-[11px] text-ink-muted">
            <span>0 px</span>
            <span>12 px</span>
            <span>24 px</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-ink-muted">{t.themes.cardStyleLabel}</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.themes.cardStyleLabel}>
            {CARD_STYLES.map((st) => {
              const actif = theme.card_style === st.value;
              return (
                <button
                  key={st.value}
                  type="button"
                  aria-pressed={actif}
                  onClick={() => onChange({ card_style: st.value })}
                  className={`nn-btn min-h-[36px] px-3 text-xs ${actif ? "nn-btn-primary" : "nn-btn-secondary"}`}
                >
                  {t.themes.cardStyles[st.value]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-ink-muted">{t.themes.bgPatternLabel}</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.themes.bgPatternLabel}>
            {BG_PATTERNS.map((pt) => {
              const actif = theme.bg_pattern === pt.value;
              return (
                <button
                  key={pt.value}
                  type="button"
                  aria-pressed={actif}
                  onClick={() => onChange({ bg_pattern: pt.value })}
                  className={`nn-btn min-h-[36px] px-3 text-xs ${actif ? "nn-btn-primary" : "nn-btn-secondary"}`}
                >
                  {t.themes.bgPatterns[pt.value]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Upload logo Base64 + Enregistrer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={inputLogoRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) lireLogoBase64(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
            onClick={() => inputLogoRef.current?.click()}
          >
            {theme.logo_data_url ? t.themes.changeLogo : t.themes.uploadLogo}
          </button>
          {theme.logo_data_url ? (
            <div className="flex items-center gap-2 rounded border border-line bg-surface-2 px-2.5 py-1">
              <img src={theme.logo_data_url} alt={t.themes.logoAlt} className="h-6 max-w-[96px] object-contain" />
              <button
                type="button"
                className="nn-icon-btn text-danger-text"
                aria-label={t.themes.removeLogo}
                title={t.themes.removeLogo}
                onClick={() => onChange({ logo_data_url: null })}
              >
                ✕
              </button>
            </div>
          ) : (
            <span className="text-xs text-ink-muted">{t.themes.logoHint}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="nn-btn nn-btn-primary min-h-[38px] px-4 text-xs"
            disabled={sauvegardeEnCours || !theme.name.trim()}
            onClick={onEnregistrer}
          >
            {sauvegardeEnCours ? t.themes.saveBusy : t.themes.saveBtn}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== Éditeur SVG sur mesure & image_prompt (custom_visual) ==================== */

const EditeurCustomVisual: React.FC<{
  uid: string;
  customSvg: string;
  imagePrompt: string;
  onChange: (patch: Partial<Slide>) => void;
  onClose?: () => void;
}> = ({ uid, customSvg, imagePrompt, onChange, onClose }) => {
  const { t } = useLang();
  const [copieOk, setCopieOk] = React.useState(false);

  const copierPrompt = async () => {
    if (!imagePrompt.trim()) return;
    try {
      await navigator.clipboard.writeText(imagePrompt);
      setCopieOk(true);
      setTimeout(() => setCopieOk(false), 1800);
    } catch {
      // Presse-papiers indisponible
    }
  };

  return (
    <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-accent">{t.editors.customSvgTitle}</span>
          {MODELES_SVG_CUSTOM.map((m, i) => (
            <button key={m.label} type="button" onClick={() => onChange({ custom_svg: m.svg })} className={CHIP_BTN_CLASS}>
              + {t.editors.svgPresets[i] ?? m.label}
            </button>
          ))}
          {customSvg && (
            <button type="button" onClick={() => onChange({ custom_svg: null })} className={`${CHIP_BTN_CLASS} text-danger-text`}>
              {t.editors.clearSvg}
            </button>
          )}
        </div>
        {onClose && (
          <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeSvgAria}>
            ✕
          </button>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`svg-code-${uid}`} className="text-xs font-medium text-ink-muted">
          {t.editors.svgCodeLabel}
        </label>
        <textarea
          id={`svg-code-${uid}`}
          className="nn-input min-h-[120px] py-2 font-mono text-xs"
          value={customSvg}
          onChange={(e) => onChange({ custom_svg: e.target.value || null })}
          placeholder='<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">...</svg>'
        />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`img-prompt-${uid}`} className="text-xs font-medium text-ink-muted">
            {t.editors.imagePromptLabel}
          </label>
          <button
            type="button"
            disabled={!imagePrompt.trim()}
            onClick={() => void copierPrompt()}
            className="nn-btn nn-btn-soft min-h-[36px] px-3 text-xs"
          >
            {copieOk ? t.editors.copied : t.editors.copyPrompt}
          </button>
        </div>
        <input
          id={`img-prompt-${uid}`}
          type="text"
          className="nn-input text-xs"
          value={imagePrompt}
          onChange={(e) => onChange({ image_prompt: e.target.value || null })}
          placeholder={t.editors.imagePromptPh}
        />
      </div>
    </div>
  );
};

/* ==================== Éditeur de données chiffrées (scale_bars / donut_metric / sparkline_trend) ==================== */

const EditeurChartData: React.FC<{
  uid: string;
  slide: Slide;
  onChange: (patch: Partial<Slide>) => void;
  onClose?: () => void;
}> = ({ uid, slide, onChange, onClose }) => {
  const { t } = useLang();
  const items: ChartDataItem[] = slide.chart_data ?? [];
  const pct = Math.max(0, Math.min(100, slide.target_percent ?? 75));

  const majItem = (idx: number, patch: Partial<ChartDataItem>) => {
    const suivants = items.map((it, i) => {
      if (i !== idx) return it;
      const merged = { ...it, ...patch };
      if (patch.value !== undefined && (it.display_value === String(it.value) || !it.display_value)) {
        merged.display_value = String(patch.value);
      }
      return merged;
    });
    onChange({ chart_data: suivants });
  };

  const supprimerItem = (idx: number) => {
    onChange({ chart_data: items.filter((_, i) => i !== idx) });
  };

  const ajouterItem = () => {
    const num = items.length + 1;
    onChange({
      chart_data: [
        ...items,
        {
          label: slide.layout === "sparkline_trend" ? `Q${num}` : t.editors.defaultItemLabel(num),
          value: 50,
          display_value: "50",
          highlight: false,
        },
      ],
    });
  };

  return (
    <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-accent">
          {slide.layout === "donut_metric"
            ? t.editors.donutTitle
            : slide.layout === "scale_bars"
              ? t.editors.barsTitle
              : t.editors.sparkTitle}
        </span>
        <div className="flex items-center gap-2">
          {slide.layout !== "donut_metric" && items.length < 8 && (
            <button type="button" className="nn-btn nn-btn-soft min-h-[36px] px-3 text-xs" onClick={ajouterItem}>
              {t.editors.addData}
            </button>
          )}
          {onClose && (
            <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeDataAria}>
              ✕
            </button>
          )}
        </div>
      </div>

      {slide.layout === "donut_metric" ? (
        <div className="grid items-center gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1 sm:col-span-2">
            <label htmlFor={`donut-range-${uid}`} className="text-xs font-medium text-ink-muted">
              {t.editors.targetPctLabel} <strong className="text-accent">{pct} %</strong>
            </label>
            <input
              id={`donut-range-${uid}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChange({ target_percent: v, stat: `${v} %` });
              }}
              className="w-full accent-primary"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`donut-stat-${uid}`} className="text-xs font-medium text-ink-muted">
              {t.editors.centerTextLabel}
            </label>
            <input
              id={`donut-stat-${uid}`}
              type="text"
              className="nn-input py-1.5 font-mono text-xs"
              value={slide.stat ?? `${pct} %`}
              onChange={(e) => onChange({ stat: e.target.value || null })}
              placeholder={t.editors.centerTextPh}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <input
                type="text"
                aria-label={t.editors.labelAria(idx + 1)}
                className="nn-input col-span-5 py-1.5 text-xs"
                value={it.label}
                onChange={(e) => majItem(idx, { label: e.target.value })}
                placeholder={t.editors.labelPh}
              />
              <input
                type="number"
                step="any"
                aria-label={t.editors.valueAria(idx + 1)}
                className="nn-input col-span-3 py-1.5 font-mono text-xs"
                value={it.value}
                onChange={(e) => majItem(idx, { value: Number(e.target.value) || 0 })}
                placeholder={t.editors.valuePh}
              />
              <input
                type="text"
                aria-label={t.editors.displayAria(idx + 1)}
                className="nn-input col-span-2 py-1.5 font-mono text-xs"
                value={it.display_value}
                onChange={(e) => majItem(idx, { display_value: e.target.value })}
                placeholder={t.editors.displayPh}
              />
              <div className="col-span-2 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => majItem(idx, { highlight: !it.highlight })}
                  title={t.editors.highlightTitle}
                  aria-label={t.editors.highlightAria(it.label || String(idx + 1))}
                  className={`nn-btn min-h-[36px] px-2.5 text-xs ${it.highlight ? "nn-btn-primary" : "nn-btn-secondary"}`}
                  aria-pressed={it.highlight}
                >
                  ★
                </button>
                <button
                  type="button"
                  className="nn-icon-btn text-danger-text"
                  disabled={items.length <= 2}
                  onClick={() => supprimerItem(idx)}
                  aria-label={t.editors.deleteDataAria(idx + 1)}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ==================== Éditeur de schéma vivant Mermaid / SVG ==================== */

const EditeurDiagramme: React.FC<{
  uid: string;
  code: string;
  onChange: (val: string) => void;
  onClose?: () => void;
}> = ({ uid, code, onChange, onClose }) => {
  const { t } = useLang();
  return (
  <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-2 rounded-md border border-line bg-surface-2 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`mermaid-${uid}`} className="text-xs font-bold text-accent">
          {t.editors.mermaidTitle}
        </label>
        {MODELES_MERMAID.map((m, i) => (
          <button key={m.label} type="button" onClick={() => onChange(m.code)} className={CHIP_BTN_CLASS}>
            + {t.editors.mermaidPresets[i] ?? m.label}
          </button>
        ))}
        {code && (
          <button type="button" onClick={() => onChange("")} className={`${CHIP_BTN_CLASS} text-danger-text`}>
            {t.editors.clear}
          </button>
        )}
      </div>
      {onClose && (
        <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeMermaidAria}>
          ✕
        </button>
      )}
    </div>
    <textarea
      id={`mermaid-${uid}`}
      className="nn-input min-h-[82px] py-2 font-mono text-xs"
      value={code}
      onChange={(e) => onChange(e.target.value)}
      placeholder={"flowchart LR\n  A[Collecte] --> B[Analyse IA]\n  B --> C[Décision]"}
    />
  </div>
  );
};

/* ==================== Panneau de reformulation ciblée d'une slide ==================== */

const PanneauReformulation: React.FC<{
  uid: string;
  enCours: boolean;
  consigne: string;
  onConsigneChange: (val: string) => void;
  onSubmit: (val?: string) => void;
  onClose: () => void;
}> = ({ uid, enCours, consigne, onConsigneChange, onSubmit, onClose }) => {
  const { t } = useLang();
  return (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      onSubmit();
    }}
    onClick={(e) => e.stopPropagation()}
    className="flex flex-col gap-2.5 rounded-md border border-accent bg-accent-softer p-3"
  >
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={`rewrite-${uid}`} className="text-xs font-bold text-accent">
        {t.editors.rewriteTitle}
      </label>
      <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeRewriteAria}>
        ✕
      </button>
    </div>
    <div className="flex flex-wrap gap-2">
      <input
        id={`rewrite-${uid}`}
        type="text"
        className="nn-input flex-1 text-xs"
        value={consigne}
        onChange={(e) => onConsigneChange(e.target.value)}
        placeholder={t.editors.rewritePh}
        disabled={enCours}
        autoFocus
      />
      <button type="submit" className="nn-btn nn-btn-primary min-h-[38px] px-3.5 text-xs" disabled={enCours || !consigne.trim()}>
        {enCours ? t.editors.rewriteBusy : t.editors.rewriteApply}
      </button>
    </div>
    <div className="flex flex-wrap gap-1.5">
      {t.editors.rewriteSuggestions.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          disabled={enCours}
          onClick={() => {
            onConsigneChange(suggestion);
            onSubmit(suggestion);
          }}
          className={CHIP_BTN_CLASS}
        >
          {suggestion}
        </button>
      ))}
    </div>
  </form>
  );
};

/* ==================== Barre de progression de chargement (avec annulation) ==================== */

type ModeChargement = "extraction" | "storyboard" | "rendu";

// Les trois passes de la génération, annoncées par /api/storyboard/stream.
type EtapeGeneration = "plan" | "slides" | "relecture";
const ETAPES_GENERATION: EtapeGeneration[] = ["plan", "slides", "relecture"];
// Part de la barre occupée par chaque passe (début, fin) et sa durée typique.
const BANDES_ETAPES: Record<EtapeGeneration, { debut: number; fin: number; dureeMs: number }> = {
  plan: { debut: 4, fin: 28, dureeMs: 9000 },
  slides: { debut: 28, fin: 78, dureeMs: 22000 },
  relecture: { debut: 78, fin: 96, dureeMs: 12000 },
};

/** Lit le flux NDJSON de la génération : chaque étape est signalée, puis le storyboard (ou l'erreur) est renvoyé. */
async function lireGenerationEnDirect(
  reponse: Response,
  onEtape: (etape: EtapeGeneration) => void,
): Promise<any> {  // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!reponse.ok || !reponse.body) {
    const donnees = await reponse.json().catch(() => ({}));
    throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Could not generate slides.");
  }
  const lecteur = reponse.body.getReader();
  const decodeur = new TextDecoder();
  let tampon = "";
  for (;;) {
    const { value, done } = await lecteur.read();
    tampon += decodeur.decode(value ?? new Uint8Array(), { stream: !done });
    const lignes = tampon.split("\n");
    tampon = done ? "" : (lignes.pop() ?? "");
    for (const ligne of lignes) {
      if (!ligne.trim()) continue;
      const evenement = JSON.parse(ligne);
      if (ETAPES_GENERATION.includes(evenement.etape)) onEtape(evenement.etape);
      else if (typeof evenement.erreur === "string") throw new Error(evenement.erreur);
      else if (evenement.storyboard) return evenement.storyboard;
    }
    if (done) break;
  }
  throw new Error("Could not generate slides.");
}

const DUREE_CHARGEMENT_MS: Record<ModeChargement, number> = {
  extraction: 4500,
  storyboard: 24000,
  rendu: 2500,
};

const BarreChargement: React.FC<{
  mode: ModeChargement;
  etape?: EtapeGeneration | null;
  modeleIA?: string;
  onCancel?: () => void;
}> = ({ mode, etape, modeleIA, onCancel }) => {
  const { t } = useLang();
  const config = t.loading[mode];
  const dureeEstimeeMs = DUREE_CHARGEMENT_MS[mode];
  const [ecouleMs, setEcouleMs] = React.useState(0);
  // Moment où l'étape en cours a commencé, pour faire avancer la barre dans la part qui lui revient.
  const [debutEtapeMs, setDebutEtapeMs] = React.useState(0);
  const ecouleRef = React.useRef(0);
  ecouleRef.current = ecouleMs;
  React.useEffect(() => {
    setDebutEtapeMs(ecouleRef.current);
  }, [etape]);
  const conteneurRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    conteneurRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const debut = Date.now();
    setEcouleMs(0);
    const id = window.setInterval(() => {
      setEcouleMs(Date.now() - debut);
    }, 150);
    return () => window.clearInterval(id);
  }, [mode]);

  const bande = etape ? BANDES_ETAPES[etape] : null;
  const pourcentage = bande
    ? Math.round(
        bande.debut +
          (bande.fin - bande.debut) * (1 - Math.exp((-2.2 * (ecouleMs - debutEtapeMs)) / bande.dureeMs)),
      )
    : Math.min(94, Math.round(8 + 86 * (1 - Math.exp((-2.2 * ecouleMs) / dureeEstimeeMs))));
  const indexPhase = Math.min(config.phases.length - 1, Math.floor((pourcentage / 95) * config.phases.length));
  const secondes = Math.floor(ecouleMs / 1000);
  const messagePhase = etape
    ? t.loading.steps[etape].detail
    : secondes >= 30 && mode === "storyboard"
      ? t.loading.longAiNote
      : config.phases[indexPhase];
  const indexEtape = etape ? ETAPES_GENERATION.indexOf(etape) : -1;

  return (
    <div ref={conteneurRef} className="nn-card flex flex-col gap-3 border-accent bg-accent-softer p-5" role="status" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-primary" aria-hidden="true" />
          <span className="text-sm font-bold text-ink">{config.titre}</span>
          {mode === "storyboard" && modeleIA && <span className="nn-chip nn-chip-ia">{modeleIA}</span>}
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-ink-muted">{secondes} s</span>
          <span className="font-mono text-xs font-bold text-accent">{pourcentage} %</span>
          {onCancel && (
            <button type="button" className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs" onClick={onCancel}>
              {t.loading.cancel}
            </button>
          )}
        </div>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-surface-3"
        role="progressbar"
        aria-label={config.titre}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pourcentage}
      >
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${pourcentage}%` }} />
      </div>

      {mode === "storyboard" && etape && (
        <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t.loading.stepsLabel}>
          {ETAPES_GENERATION.map((e, i) => {
            const statut = i < indexEtape ? "fait" : i === indexEtape ? "en-cours" : "a-venir";
            return (
              <li
                key={e}
                aria-current={statut === "en-cours" ? "step" : undefined}
                className={`nn-chip ${statut === "en-cours" ? "nn-chip-ia" : ""} ${statut === "a-venir" ? "opacity-60" : ""}`}
              >
                {statut === "fait" ? "✓" : `${i + 1}.`} {t.loading.steps[e].label}
              </li>
            );
          })}
        </ol>
      )}

      <p className="m-0 text-xs text-ink-muted">{messagePhase}</p>
    </div>
  );
};

/* ==================== Historique des présentations ==================== */

const PageHistorique: React.FC<{
  revision: number;
  actifId: string | null;
  onOuvrir: (entry: HistoryEntry, mode: "atelier" | "presenter") => void;
  onSupprime: (id: string) => void;
}> = ({ revision, actifId, onOuvrir, onSupprime }) => {
  const { lang, t } = useLang();
  const [items, setItems] = React.useState<HistorySummary[]>([]);
  const [chargement, setChargement] = React.useState(true);
  const [recherche, setRecherche] = React.useState("");
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [ouvertureId, setOuvertureId] = React.useState<string | null>(null);
  const [suppressionId, setSuppressionId] = React.useState<string | null>(null);

  const charger = React.useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const rep = await fetch("/api/history");
      if (!rep.ok) throw new Error(t.history.errLoad);
      const data = await rep.json();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.history.errLoad);
    } finally {
      setChargement(false);
    }
  }, [t.history.errLoad]);

  React.useEffect(() => {
    void charger();
  }, [charger, revision]);

  const formaterDate = (iso: string) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      return d.toLocaleString(lang === "en" ? "en-US" : "fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const ouvrir = async (item: HistorySummary, mode: "atelier" | "presenter") => {
    setErreur(null);
    setOuvertureId(item.id);
    try {
      const rep = await fetch(`/api/history/${encodeURIComponent(item.id)}`);
      const data = await rep.json();
      if (!rep.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : t.history.errOpen);
      }
      onOuvrir(data as HistoryEntry, mode);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.history.errOpen);
    } finally {
      setOuvertureId(null);
    }
  };

  const supprimer = async (item: HistorySummary) => {
    if (!window.confirm(t.history.confirmDelete(item.title))) return;
    setErreur(null);
    setSuppressionId(item.id);
    try {
      const rep = await fetch(`/api/history/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      if (!rep.ok) {
        const errJson = await rep.json().catch(() => ({}));
        throw new Error(typeof errJson.detail === "string" ? errJson.detail : t.history.errDelete);
      }
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      onSupprime(item.id);
      setToast(t.history.deletedToast(item.title));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.history.errDelete);
    } finally {
      setSuppressionId(null);
    }
  };

  const filtres = React.useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        (it.custom_theme_name || "").toLowerCase().includes(q),
    );
  }, [items, recherche]);

  return (
    <section className="flex flex-col gap-5">
      <div className="nn-page-head">
        <div>
          <h1 className="nn-page-title">{t.history.title}</h1>
          <p className="nn-page-subtitle">{t.history.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="nn-chip">{t.history.count(items.length)}</span>
          <button
            type="button"
            className="nn-btn nn-btn-secondary min-h-[40px] px-3.5 text-xs"
            disabled={chargement}
            onClick={() => void charger()}
          >
            {t.history.refresh}
          </button>
          <a href="#/" className="nn-btn nn-btn-primary min-h-[40px] px-4 text-xs">
            {t.history.emptyCta}
          </a>
        </div>
      </div>

      {erreur && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-danger bg-danger-soft px-4 py-3 text-sm text-danger-text">
          <span>{erreur}</span>
          <button type="button" className="nn-icon-btn" onClick={() => setErreur(null)} aria-label={t.head.closeError}>
            ✕
          </button>
        </div>
      )}

      {toast && (
        <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 rounded border border-line bg-success-soft px-4 py-2.5 text-sm text-success-text">
          <span>{toast}</span>
          <button type="button" className="nn-icon-btn" onClick={() => setToast(null)} aria-label={t.head.closeToast}>
            ✕
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="nn-card flex flex-wrap items-center gap-3 p-4">
          <label htmlFor="history-search" className="sr-only">
            {t.history.searchLabel}
          </label>
          <input
            id="history-search"
            type="search"
            className="nn-input flex-1 text-sm"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder={t.history.searchPlaceholder}
          />
        </div>
      )}

      {chargement ? (
        <div className="nn-card p-8 text-center text-sm text-ink-muted">{t.history.loading}</div>
      ) : items.length === 0 ? (
        <div className="nn-card flex flex-col items-center justify-center gap-3 p-10 text-center">
          <h2 className="m-0 text-base font-bold text-ink">{t.history.emptyTitle}</h2>
          <p className="m-0 max-w-md text-sm text-ink-muted">{t.history.emptyDesc}</p>
          <a href="#/" className="nn-btn nn-btn-primary mt-1">
            {t.history.emptyCta}
          </a>
        </div>
      ) : filtres.length === 0 ? (
        <div className="nn-card p-8 text-center text-sm text-ink-muted">{t.history.noMatch}</div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtres.map((item) => {
            const estOuverte = actifId === item.id;
            const enOuverture = ouvertureId === item.id;
            const enSuppression = suppressionId === item.id;
            const labelPalette = item.custom_theme_name || t.styles[item.style]?.label || item.style;
            return (
              <article
                key={item.id}
                className={`nn-card flex flex-col gap-3 p-4 transition-colors ${
                  estOuverte ? "border-accent bg-accent-softer" : "bg-surface"
                }`}
              >
                <div className="overflow-hidden rounded border border-line">
                  <SlideCanvas
                    slide={item.preview_slide}
                    deckStyle={item.style}
                    customAccent={item.custom_accent ?? undefined}
                    customTheme={item.custom_theme ?? null}
                    subtitleFallback={item.subtitle}
                    editable={false}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="m-0 truncate text-sm font-bold text-ink" title={item.title}>
                      {item.title}
                    </h2>
                    {estOuverte && <span className="nn-chip nn-chip-ia flex-none">{t.history.activeBadge}</span>}
                  </div>
                  {item.subtitle && (
                    <p className="m-0 truncate text-xs text-ink-muted" title={item.subtitle}>
                      {item.subtitle}
                    </p>
                  )}
                  <span className="text-[11px] text-ink-muted">{t.history.updatedAt(formaterDate(item.updated_at))}</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="nn-chip">{t.step2.slidesCount(item.slide_count, item.appendix_count)}</span>
                  <span className="nn-chip">{item.duration_minutes} min</span>
                  <span className="nn-chip">{labelPalette}</span>
                  {item.audience_preset && (
                    <span className="nn-chip">{t.audiences[item.audience_preset].label}</span>
                  )}
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={enOuverture || enSuppression}
                      className="nn-btn nn-btn-primary min-h-[36px] px-3 text-xs"
                      onClick={() => void ouvrir(item, "atelier")}
                    >
                      {enOuverture ? t.history.opening : t.history.openInStudio}
                    </button>
                    <button
                      type="button"
                      disabled={enOuverture || enSuppression}
                      className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                      onClick={() => void ouvrir(item, "presenter")}
                    >
                      {t.history.present}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={enOuverture || enSuppression}
                    className="nn-btn nn-btn-secondary min-h-[36px] px-2.5 text-xs text-danger-text"
                    onClick={() => void supprimer(item)}
                  >
                    {enSuppression ? "…" : t.history.delete}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

/* ==================== À propos ==================== */

const APropos: React.FC<{ sante: Sante | null; ia: EtatIA | null }> = ({ sante, ia }) => {
  const { t } = useLang();
  return (
  <>
    <div className="nn-page-head">
      <div>
        <h1 className="nn-page-title">{t.about.title}</h1>
        <p className="nn-page-subtitle">{t.about.subtitle}</p>
      </div>
    </div>
    <dl className="nn-card m-0 grid gap-x-6 gap-y-3 p-6 text-sm" style={{ gridTemplateColumns: "180px minmax(0, 1fr)" }}>
      <dt className="text-ink-muted">{t.about.version}</dt>
      <dd className="m-0 text-ink">{sante?.version ?? "…"}</dd>
      <dt className="text-ink-muted">{t.about.aiModel}</dt>
      <dd className="m-0">
        {!ia ? (
          "…"
        ) : ia.configure ? (
          <span className="nn-chip nn-chip-ia">
            {ia.modele} · {ia.connexion}
          </span>
        ) : (
          <span className="text-ink-muted">{t.about.aiNone}</span>
        )}
      </dd>
    </dl>
  </>
  );
};
