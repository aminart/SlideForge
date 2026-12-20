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
type Etape = 1 | 2 | 3;
type ModeVue = "grille" | "focus";
type AudiencePreset = "direction" | "equipe" | "client";
type DurationMinutes = 5 | 15 | 30;

interface SlideUI extends Slide {
  _uid: string;
}

interface StoryboardUI {
  title: string;
  subtitle: string;
  slides: SlideUI[];
}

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
  { value: "corporate", label: "Couleurs de marque", description: "Palette sobre avec couleur de marque personnalisée" },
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

const compterMotsVisibles = (slide: Slide): number => {
  const morceaux = [slide.kicker, slide.headline, slide.stat ?? "", ...slide.body_items];
  return morceaux
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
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
  const [galerieOuverte, setGalerieOuverte] = React.useState(true);
  const [titreSouhaite, setTitreSouhaite] = React.useState("");
  const [audiencePreset, setAudiencePreset] = React.useState<AudiencePreset>("direction");
  const [publicCible, setPublicCible] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState<DurationMinutes>(15);
  const [includeAppendix, setIncludeAppendix] = React.useState<boolean>(true);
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
  const [modeVue, setModeVue] = React.useState<ModeVue>("grille");
  const [slideActiveUid, setSlideActiveUid] = React.useState<string | null>(null);

  // Thèmes personnalisés locaux (GET / POST / DELETE /api/themes)
  const [customThemes, setCustomThemes] = React.useState<CustomTheme[]>([]);
  const [selectedCustomThemeId, setSelectedCustomThemeId] = React.useState<string | null>(null);
  const [editeurThemeOuvert, setEditeurThemeOuvert] = React.useState(false);
  const [themeBrouillon, setThemeBrouillon] = React.useState<CustomTheme | null>(null);
  const [sauvegardeThemeEnCours, setSauvegardeThemeEnCours] = React.useState(false);
  const [suppressionThemeId, setSuppressionThemeId] = React.useState<string | null>(null);
  const [synchroApercuEnCours, setSynchroApercuEnCours] = React.useState(false);
  const apercuAbortRef = React.useRef<AbortController | null>(null);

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

  // Étape 3 : HTML autonome généré
  const [htmlDeck, setHtmlDeck] = React.useState<string>("");

  // États réseau, annulation (AbortController) & feedback/Undo toast
  const [extractionEnCours, setExtractionEnCours] = React.useState(false);
  const [storyboardEnCours, setStoryboardEnCours] = React.useState(false);
  const [renduEnCours, setRenduEnCours] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [toastInfo, setToastInfo] = React.useState<{ message: string; peutAnnuler?: boolean } | null>(null);

  const inputDocumentRef = React.useRef<HTMLInputElement | null>(null);
  const inputProjetRef = React.useRef<HTMLInputElement | null>(null);
  const iframeApercuRef = React.useRef<HTMLIFrameElement | null>(null);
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
      setGalerieOuverte(images.length > 0);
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
      const reponse = await fetch("/api/storyboard", {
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
          language: lang,
        }),
      });
      const donnees = await reponse.json();
      if (!reponse.ok) {
        throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Could not generate slides.");
      }
      const board = attacherUids(donnees);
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
      setModeVue("grille");
      setHtmlDeck("");
      setHtmlObsolete(true);
      setModifieNonSauve(true);
      setEtape(2);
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
      if (!board || board.slides.length === 0) return;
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
        if (!rep.ok) return;
        const resume = (await rep.json()) as HistorySummary;
        onHistoriqueActifChange(resume.id);
        onHistoriqueModifie();
        if (options?.afficherToast) {
          setToastInfo({ message: t.history.savedToHistoryToast });
        }
      } catch {
        // Silencieux en arrière-plan pour ne jamais bloquer l'édition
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

  // Aperçu live en direct dans l'iframe (Étape 3) à chaque modification de thème, langue ou option
  const cleRenduLive = React.useMemo(
    () =>
      JSON.stringify({
        style: deckStyle,
        customAccent,
        transition: deckTransition,
        progressiveReveal,
        customTheme: themePersonnaliseActif,
        lang,
      }),
    [deckStyle, customAccent, deckTransition, progressiveReveal, themePersonnaliseActif, lang],
  );
  const derniereCleLiveRef = React.useRef<string>("");

  React.useEffect(() => {
    if (etape !== 3 || !storyboard || storyboard.slides.length === 0) return;
    if (!htmlDeck) {
      derniereCleLiveRef.current = cleRenduLive;
      return;
    }
    if (derniereCleLiveRef.current === cleRenduLive) return;

    const timer = window.setTimeout(async () => {
      apercuAbortRef.current?.abort();
      const ctrl = new AbortController();
      apercuAbortRef.current = ctrl;
      setSynchroApercuEnCours(true);
      try {
        const rep = await fetch("/api/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify(construirePayloadRendu(storyboard)),
        });
        if (!rep.ok) return;
        const html = await rep.text();
        derniereCleLiveRef.current = cleRenduLive;
        setHtmlDeck(html);
        setHtmlObsolete(false);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          // Ne perturbe pas la saisie en cours
        }
      } finally {
        if (apercuAbortRef.current === ctrl) {
          apercuAbortRef.current = null;
          setSynchroApercuEnCours(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [etape, storyboard, htmlDeck, cleRenduLive, construirePayloadRendu]);

  const rendreHtml = async (
    board: StoryboardUI | null = storyboard,
    options?: { telechargerDirect?: boolean; exporterPdf?: boolean },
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
      derniereCleLiveRef.current = cleRenduLive;
      setHtmlDeck(html);
      setHtmlObsolete(false);
      void sauvegarderDansHistorique(board);
      if (options?.exporterPdf) {
        imprimerHtmlEnPdf(html);
      } else if (options?.telechargerDirect) {
        telechargerFichier(html, `${slugifier(board.title)}.html`, "text/html;charset=utf-8");
        setToastInfo({ message: t.messages.htmlDownloaded });
      } else {
        setEtape(3);
      }
    } catch (err) {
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
      setModeVue("grille");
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
    setModeVue("grille");
    setErreur(null);
    setToastInfo({ message: t.history.reopenedToast(board.title) });

    if (mode === "presenter") {
      // Rend directement avec les paramètres de l'entrée chargée
      setEtape(3);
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
          }
        } finally {
          setRenduEnCours(false);
        }
      })();
    } else {
      setEtape(2);
    }
  }, [demandeOuverture, lang, t]);

  const naviguerVersEtape = (cible: Etape) => {
    if (cible === 3) {
      if (!storyboard) return;
      if (!htmlDeck || htmlObsolete) {
        void rendreHtml(storyboard);
      } else {
        setEtape(3);
      }
      return;
    }
    if (cible === 2 && !storyboard) return;
    setEtape(cible);
  };

  const ouvrirNouvelOnglet = () => {
    if (!htmlDeck) return;
    const blob = new Blob([htmlDeck], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const slideActiveIdx = React.useMemo(() => {
    if (!storyboard || storyboard.slides.length === 0) return 0;
    const found = storyboard.slides.findIndex((s) => s._uid === slideActiveUid);
    return found === -1 ? 0 : found;
  }, [storyboard, slideActiveUid]);

  const slideActive = storyboard?.slides[slideActiveIdx] ?? null;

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

  const etapes: { num: Etape; titre: string; sousTitre: string; actif: boolean }[] = [
    { num: 1, titre: t.head.step1Title, sousTitre: t.head.step1Sub, actif: true },
    { num: 2, titre: t.head.step2Title, sousTitre: t.head.step2Sub, actif: storyboard !== null },
    {
      num: 3,
      titre: t.head.step3Title,
      sousTitre: htmlObsolete && htmlDeck ? t.head.step3SubSync : t.head.step3SubReady,
      actif: storyboard !== null,
    },
  ];

  const chargementActif: ModeChargement | null = extractionEnCours
    ? "extraction"
    : storyboardEnCours
      ? "storyboard"
      : renduEnCours
        ? "rendu"
        : null;

  const renderCarteGrille = (slide: SlideUI, indexDansGroupe: number, tailleGroupe: number) => {
    const uid = slide._uid;
    const mots = compterMotsVisibles(slide);
    const estSec = estimerSecondesSlide(slide);
    const notesVisibles = Boolean(notesOuvertes[uid]);
    const schemaVisible = Boolean(diagrammeOuvert[uid]);
    const estChart = LAYOUTS_CHART.includes(slide.layout);
    const chartVisible = Boolean(donneesOuvertes[uid]);
    const estCustomVisual = slide.layout === "custom_visual";
    const customVisible = Boolean(customSvgOuvert[uid]);
    const reformuleOuverte = reformulationOuverteUid === uid;
    const enReformulation = reformulationEnCoursUid === uid;
    const menuOuvert = menuCarteOuvertUid === uid;
    const estActive = slideActive?._uid === uid;
    const estCibleDrop = slideCibleDropUid === uid && slideGlisseeUid !== null && slideGlisseeUid !== uid;
    const deborde = Boolean(debordements[uid]);

    return (
      <article
        key={uid}
        onClick={() => setSlideActiveUid(uid)}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(MIME_SLIDE_DND)) return;
          e.preventDefault();
          setSlideCibleDropUid(uid);
        }}
        onDragLeave={() => {
          if (slideCibleDropUid === uid) setSlideCibleDropUid(null);
        }}
        onDrop={(e) => {
          const srcUid = e.dataTransfer.getData(MIME_SLIDE_DND);
          if (!srcUid) return;
          e.preventDefault();
          setSlideGlisseeUid(null);
          setSlideCibleDropUid(null);
          reordonnerParUid(srcUid, uid);
        }}
        className={`nn-card flex flex-col gap-3 p-4 transition-colors ${
          estCibleDrop ? "border-accent bg-accent-soft" : estActive ? "border-accent" : ""
        }`}
      >
        {/* En-tête épuré : 4 contrôles essentiels + menu ⋯ */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(MIME_SLIDE_DND, uid);
                e.dataTransfer.effectAllowed = "move";
                setSlideGlisseeUid(uid);
              }}
              onDragEnd={() => {
                setSlideGlisseeUid(null);
                setSlideCibleDropUid(null);
              }}
              title={t.step2.dragTitle}
              className="nn-chip cursor-grab bg-accent-soft font-bold text-accent-ink active:cursor-grabbing"
            >
              ⠿ {slide.is_appendix ? `Q&A ${indexDansGroupe + 1}` : String(indexDansGroupe + 1).padStart(2, "0")}
            </span>

            <select
              aria-label={t.step2.layoutAria(indexDansGroupe + 1)}
              className="nn-input min-h-[36px] w-auto py-1 text-xs"
              value={slide.layout}
              onChange={(e) => changerLayoutSlide(uid, e.target.value as SlideLayout)}
            >
              {LAYOUTS.map((l) => (
                <option key={l.value} value={l.value}>
                  {t.layouts[l.value]}
                </option>
              ))}
            </select>

            <div className="nn-segmented" role="group" aria-label={t.step2.themeAria(indexDansGroupe + 1)}>
              <button
                type="button"
                aria-pressed={slide.theme === "dark"}
                onClick={() => modifierSlideParUid(uid, { theme: "dark" }, true)}
              >
                {t.step2.dark}
              </button>
              <button
                type="button"
                aria-pressed={slide.theme === "light"}
                onClick={() => modifierSlideParUid(uid, { theme: "light" }, true)}
              >
                {t.step2.light}
              </button>
            </div>
          </div>

          <div className="relative flex items-center gap-1">
            <button
              type="button"
              className="nn-icon-btn"
              onClick={(e) => {
                e.stopPropagation();
                setSlideActiveUid(uid);
                setModeVue("focus");
              }}
              title={t.step2.expandTitle}
              aria-label={t.step2.expandAria(indexDansGroupe + 1)}
            >
              ⤢
            </button>

            <button
              type="button"
              className="nn-icon-btn"
              aria-haspopup="menu"
              aria-expanded={menuOuvert}
              aria-label={t.step2.moreActionsAria(indexDansGroupe + 1)}
              title={t.step2.moreActionsTitle}
              onClick={(e) => {
                e.stopPropagation();
                setMenuCarteOuvertUid(menuOuvert ? null : uid);
              }}
            >
              ⋯
            </button>

            {menuOuvert && (
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                className="nn-card absolute right-0 top-10 z-20 flex min-w-[200px] flex-col gap-1 p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={indexDansGroupe === 0}
                  onClick={() => {
                    deplacerParDelta(uid, -1);
                    setMenuCarteOuvertUid(null);
                  }}
                  className="nn-btn nn-btn-secondary min-h-[36px] justify-start border-0 text-xs"
                >
                  {t.step2.moveUp}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={indexDansGroupe >= tailleGroupe - 1}
                  onClick={() => {
                    deplacerParDelta(uid, 1);
                    setMenuCarteOuvertUid(null);
                  }}
                  className="nn-btn nn-btn-secondary min-h-[36px] justify-start border-0 text-xs"
                >
                  {t.step2.moveDown}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    dupliquerSlide(uid);
                    setMenuCarteOuvertUid(null);
                  }}
                  className="nn-btn nn-btn-secondary min-h-[36px] justify-start border-0 text-xs"
                >
                  {t.step2.duplicate}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    modifierSlideParUid(uid, { is_appendix: !slide.is_appendix }, true);
                    setMenuCarteOuvertUid(null);
                  }}
                  className="nn-btn nn-btn-secondary min-h-[36px] justify-start border-0 text-xs"
                >
                  {slide.is_appendix ? t.step2.moveToMain : t.step2.moveToAppendix}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={(storyboard?.slides.length ?? 0) <= 1}
                  onClick={() => {
                    setMenuCarteOuvertUid(null);
                    supprimerSlide(uid);
                  }}
                  className="nn-btn nn-btn-secondary min-h-[36px] justify-start border-0 text-xs text-danger-text"
                >
                  {t.step2.deleteSlide}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Panneau de reformulation ciblée */}
        {reformuleOuverte && (
          <PanneauReformulation
            uid={uid}
            enCours={enReformulation}
            consigne={consigneReformulation}
            onConsigneChange={setConsigneReformulation}
            onSubmit={(txt) => void reformulerSlide(uid, txt)}
            onClose={() => setReformulationOuverteUid(null)}
          />
        )}

        {/* Visu HTML 16:9 directement éditable + détecteur de débordement */}
        <SlideCanvas
          slide={slide}
          deckStyle={deckStyle}
          customAccent={customAccent}
          customTheme={themePersonnaliseActif}
          subtitleFallback={!slide.is_appendix && indexDansGroupe === 0 ? storyboard?.subtitle : ""}
          editable
          onChange={(patch) => modifierSlideParUid(uid, patch, false)}
          onError={setErreur}
          onOverflowChange={(ov) =>
            setDebordements((prev) => (prev[uid] === ov ? prev : { ...prev, [uid]: ov }))
          }
        />

        {/* Pied de carte sobre : métriques + accès directs aux tiroirs contextuels */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`nn-chip ${mots <= 20 ? "nn-chip-success" : "nn-chip-warning"}`}>{t.step2.wordsShort(mots)}</span>
            <span className="nn-chip" title={t.step2.estTitle}>
              ~{formaterDuree(estSec)}
            </span>
            {deborde && (
              <span className="nn-chip nn-chip-danger" title={t.step2.overflowTitle}>
                {t.step2.overflowBadge}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {estCustomVisual && (
              <button
                type="button"
                aria-expanded={customVisible}
                className={`nn-btn min-h-[36px] px-3 text-xs ${customVisible ? "nn-btn-primary" : "nn-btn-soft"}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setCustomSvgOuvert((prev) => ({ ...prev, [uid]: !prev[uid] }));
                }}
              >
                {t.step2.btnSvgPrompt}
              </button>
            )}
            {estChart && (
              <button
                type="button"
                aria-expanded={chartVisible}
                className={`nn-btn min-h-[36px] px-3 text-xs ${chartVisible ? "nn-btn-primary" : "nn-btn-soft"}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setDonneesOuvertes((prev) => ({ ...prev, [uid]: !prev[uid] }));
                }}
              >
                {t.step2.btnData}
              </button>
            )}
            {slide.layout === "split_visual" && (
              <button
                type="button"
                aria-expanded={schemaVisible}
                className={`nn-btn min-h-[36px] px-3 text-xs ${schemaVisible || slide.diagram_code ? "nn-btn-soft" : "nn-btn-secondary"}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setDiagrammeOuvert((prev) => ({ ...prev, [uid]: !prev[uid] }));
                }}
              >
                {t.step2.btnDiagram}
              </button>
            )}
            <button
              type="button"
              aria-expanded={reformuleOuverte}
              className={`nn-btn min-h-[36px] px-3 text-xs ${reformuleOuverte ? "nn-btn-primary" : "nn-btn-soft"}`}
              onClick={(e) => {
                e.stopPropagation();
                setReformulationOuverteUid(reformuleOuverte ? null : uid);
                setConsigneReformulation("");
              }}
            >
              {enReformulation ? t.step2.btnRewriteBusy : t.step2.btnRewrite}
            </button>
            <button
              type="button"
              aria-expanded={notesVisibles}
              className={`nn-btn min-h-[36px] px-3 text-xs ${notesVisibles ? "nn-btn-soft" : "nn-btn-secondary"}`}
              onClick={(e) => {
                e.stopPropagation();
                setNotesOuvertes((prev) => ({ ...prev, [uid]: !prev[uid] }));
              }}
            >
              {t.step2.btnNotes}
            </button>
          </div>
        </div>

        {estCustomVisual && customVisible && (
          <EditeurCustomVisual
            uid={uid}
            customSvg={slide.custom_svg ?? ""}
            imagePrompt={slide.image_prompt ?? ""}
            onChange={(patch) => modifierSlideParUid(uid, patch, false)}
            onClose={() => setCustomSvgOuvert((prev) => ({ ...prev, [uid]: false }))}
          />
        )}

        {estChart && chartVisible && (
          <EditeurChartData
            uid={uid}
            slide={slide}
            onChange={(patch) => modifierSlideParUid(uid, patch, false)}
            onClose={() => setDonneesOuvertes((prev) => ({ ...prev, [uid]: false }))}
          />
        )}

        {schemaVisible && slide.layout === "split_visual" && (
          <EditeurDiagramme
            uid={uid}
            code={slide.diagram_code ?? ""}
            onChange={(code) => modifierSlideParUid(uid, { diagram_code: code || null, image_data: null }, false)}
            onClose={() => setDiagrammeOuvert((prev) => ({ ...prev, [uid]: false }))}
          />
        )}

        {notesVisibles && (
          <div className="flex flex-col gap-1 border-t border-line pt-3">
            <label htmlFor={`notes-${uid}`} className="text-xs font-medium text-ink-muted">
              {t.step2.notesLabel}
            </label>
            <textarea
              id={`notes-${uid}`}
              className="nn-input min-h-[78px] py-2 text-sm"
              value={slide.speaker_notes}
              onChange={(e) => modifierSlideParUid(uid, { speaker_notes: e.target.value }, false)}
              placeholder={t.step2.notesPlaceholder}
            />
          </div>
        )}
      </article>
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

      <div className="nn-page-head">
        <div>
          <h1 className="nn-page-title">{t.head.title}</h1>
          <p className="nn-page-subtitle">{t.head.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="nn-btn nn-btn-secondary min-h-[40px] px-3.5 text-xs"
            onClick={() => inputProjetRef.current?.click()}
          >
            {t.head.openProject}
          </button>
          {storyboard && (
            <button
              type="button"
              className="nn-btn nn-btn-soft min-h-[40px] px-3.5 text-xs"
              onClick={sauvegarderProjetJson}
            >
              {t.head.saveProject}
            </button>
          )}
          {ia?.configure ? (
            <span className="nn-chip nn-chip-ia">
              {t.head.aiBadge(ia.modele ?? "", ia.connexion ?? "")}
            </span>
          ) : ia ? (
            <span className="nn-chip nn-chip-warning">{t.head.aiUnconfigured}</span>
          ) : null}
        </div>
      </div>

      {/* Barre des 3 étapes */}
      <nav aria-label={t.head.stepsAria} className="grid gap-3 sm:grid-cols-3">
        {etapes.map((item) => {
          const courant = etape === item.num;
          return (
            <button
              key={item.num}
              type="button"
              disabled={!item.actif}
              onClick={() => item.actif && naviguerVersEtape(item.num)}
              className={`nn-card flex flex-col items-start gap-1 p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                courant
                  ? "border-accent bg-accent-softer"
                  : item.actif
                    ? "bg-surface hover:bg-surface-3 cursor-pointer"
                    : "bg-surface-2 opacity-60 cursor-not-allowed"
              }`}
              aria-current={courant ? "step" : undefined}
            >
              <span className={`text-sm font-bold ${courant ? "text-accent" : "text-ink"}`}>{item.titre}</span>
              <span className="text-xs text-ink-muted">{item.sousTitre}</span>
            </button>
          );
        })}
      </nav>

      {chargementActif === "rendu" && <BarreChargement mode="rendu" />}

      {erreur && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-danger bg-danger-soft px-4 py-3 text-sm text-danger-text">
          <span>{erreur}</span>
          <button type="button" className="nn-icon-btn" onClick={() => setErreur(null)} aria-label={t.head.closeError}>
            ✕
          </button>
        </div>
      )}

      {toastInfo && (
        <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 rounded border border-line bg-success-soft px-4 py-2.5 text-sm text-success-text">
          <span>{toastInfo.message}</span>
          <div className="flex items-center gap-2">
            {toastInfo.peutAnnuler && pileUndo.length > 0 && (
              <button
                type="button"
                className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                onClick={annulerAction}
              >
                {t.head.undo}
              </button>
            )}
            <button type="button" className="nn-icon-btn" onClick={() => setToastInfo(null)} aria-label={t.head.closeToast}>
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ==================== ÉTAPE 1 : IMPORT, AUDIENCE & DURÉE ==================== */}
      {etape === 1 && (
        <section className="flex flex-col gap-5">
          <div className="nn-card flex flex-col gap-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-lg font-bold text-ink">{t.step1.docTitle}</h2>
                <p className="m-0 mt-1 text-sm text-ink-muted">{t.step1.docSub}</p>
              </div>
              {extractionInfo && (
                <div className="flex flex-wrap gap-2">
                  <span className="nn-chip nn-chip-success">
                    {extractionInfo.filename} · {t.step1.words(extractionInfo.words)}
                  </span>
                  {extractionInfo.imagesCount > 0 && (
                    <span className="nn-chip nn-chip-ia">{t.step1.visuals(extractionInfo.imagesCount)}</span>
                  )}
                </div>
              )}
            </div>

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
              className={`flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-7 text-center transition-colors ${
                glisserDocument ? "border-accent bg-accent-soft" : "border-line-dashed bg-surface-2"
              }`}
            >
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
              <p className="m-0 text-base font-medium text-ink">
                {extractionEnCours ? t.step1.extracting : t.step1.dropPrompt}
              </p>
              <p className="m-0 text-xs text-ink-muted">{t.step1.dropHint}</p>
              <button
                type="button"
                className="nn-btn nn-btn-secondary"
                disabled={extractionEnCours}
                onClick={() => inputDocumentRef.current?.click()}
              >
                {t.step1.chooseDoc}
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="markdown-source" className="text-sm font-medium text-ink">
                {t.step1.mdLabel}
              </label>
              <textarea
                id="markdown-source"
                className="nn-input min-h-[180px] py-2.5 font-mono text-[13px]"
                placeholder={t.step1.mdPlaceholder}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
              />
            </div>

            {/* Ciblage Audience & Temps de parole */}
            <div className="grid gap-5 border-t border-line pt-5 lg:grid-cols-2">
              <div className="flex flex-col gap-2">
                <span className="text-sm font-bold text-ink">{t.step1.audienceTitle}</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  {AUDIENCES.map((a) => {
                    const actif = audiencePreset === a.value;
                    const loc = t.audiences[a.value];
                    return (
                      <button
                        key={a.value}
                        type="button"
                        onClick={() => setAudiencePreset(a.value)}
                        aria-pressed={actif}
                        className={`nn-card flex flex-col items-start gap-1 p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                          actif ? "border-accent bg-accent-soft" : "bg-surface-2 hover:bg-surface-3"
                        }`}
                      >
                        <span className={`text-sm font-bold ${actif ? "text-accent-ink" : "text-ink"}`}>{loc.label}</span>
                        <span className="text-xs text-ink-muted">{loc.detail}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-sm font-bold text-ink">{t.step1.durationTitle}</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  {DUREES.map((d) => {
                    const actif = durationMinutes === d.value;
                    const loc = t.durations[d.value];
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => choisirDuree(d.value)}
                        aria-pressed={actif}
                        className={`nn-card flex flex-col items-start gap-1 p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                          actif ? "border-accent bg-accent-soft" : "bg-surface-2 hover:bg-surface-3"
                        }`}
                      >
                        <span className={`text-sm font-bold ${actif ? "text-accent-ink" : "text-ink"}`}>{loc.label}</span>
                        <span className="text-xs text-ink-muted">{loc.detail}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="titre-souhaite" className="text-sm font-medium text-ink">
                  {t.step1.desiredTitle}
                </label>
                <input
                  id="titre-souhaite"
                  type="text"
                  className="nn-input"
                  placeholder={t.step1.desiredTitlePh}
                  value={titreSouhaite}
                  onChange={(e) => setTitreSouhaite(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="public-cible" className="text-sm font-medium text-ink">
                  {t.step1.audienceNote}
                </label>
                <input
                  id="public-cible"
                  type="text"
                  className="nn-input"
                  placeholder={t.step1.audienceNotePh}
                  value={publicCible}
                  onChange={(e) => setPublicCible(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="theme-initial" className="text-sm font-medium text-ink">
                  {t.step1.paletteLabel}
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
                <span className="text-xs text-ink-muted">{t.styles[deckStyle].description}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="nb-slides" className="text-sm font-medium text-ink">
                  {t.step1.slideCountLabel} <span className="text-accent">{nbSlides}</span>
                </label>
                <input
                  id="nb-slides"
                  type="range"
                  min={4}
                  max={22}
                  value={nbSlides}
                  onChange={(e) => setNbSlides(Number(e.target.value))}
                  className="mt-2 w-full accent-primary"
                />
                <span className="text-xs text-ink-muted">{t.step1.slideCountHint(durationMinutes)}</span>
              </div>
            </div>

            <label className="nn-check">
              <input
                type="checkbox"
                checked={includeAppendix}
                onChange={(e) => setIncludeAppendix(e.target.checked)}
              />
              <span>
                <strong className="text-ink">{t.step1.appendixBold}</strong> {t.step1.appendixDesc}{" "}
                <strong className="text-ink">O / G</strong>
                {t.step1.appendixDescEnd}
              </span>
            </label>

            {ia && !ia.configure && (
              <p className="m-0 rounded border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning-text">
                {t.step1.aiWarning}
              </p>
            )}

            {(chargementActif === "extraction" || chargementActif === "storyboard") && (
              <BarreChargement
                mode={chargementActif}
                modeleIA={ia?.configure ? ia.modele : undefined}
                onCancel={annulerRequeteEnCours}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-ink-muted">{t.step1.nextHint}</span>
              <button
                type="button"
                className="nn-btn nn-btn-primary"
                disabled={storyboardEnCours || extractionEnCours || !markdown.trim()}
                onClick={() => void genererSlides()}
              >
                {storyboardEnCours ? t.step1.generateBusy : t.step1.generateCta}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ==================== ÉTAPE 2 : ATELIER VISUEL DÉSENC0MBRÉ ==================== */}
      {etape === 2 && storyboard && (
        <section className="flex flex-col gap-5">
          {/* Barre d'outils globale allégée */}
          <div className="nn-card flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="grid flex-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="deck-title" className="text-xs font-medium text-ink-muted">
                    {t.step2.deckTitle}
                  </label>
                  <input
                    id="deck-title"
                    type="text"
                    className="nn-input font-medium"
                    value={storyboard.title}
                    onChange={(e) =>
                      appliquerMutation((c) => ({ ...c, title: e.target.value }), false)
                    }
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="deck-subtitle" className="text-xs font-medium text-ink-muted">
                    {t.step2.deckSubtitle}
                  </label>
                  <input
                    id="deck-subtitle"
                    type="text"
                    className="nn-input"
                    value={storyboard.subtitle}
                    onChange={(e) =>
                      appliquerMutation((c) => ({ ...c, subtitle: e.target.value }), false)
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="nn-segmented" role="group" aria-label={t.step2.viewAria}>
                  <button type="button" aria-pressed={modeVue === "grille"} onClick={() => setModeVue("grille")}>
                    {t.step2.gridView}
                  </button>
                  <button type="button" aria-pressed={modeVue === "focus"} onClick={() => setModeVue("focus")}>
                    {t.step2.focusView}
                  </button>
                </div>

                <div className="flex items-center gap-1" role="group" aria-label={t.step2.historyAria}>
                  <button
                    type="button"
                    className="nn-icon-btn"
                    disabled={pileUndo.length === 0}
                    onClick={annulerAction}
                    title={t.step2.undoTitle}
                    aria-label={t.step2.undoAria}
                  >
                    ↶
                  </button>
                  <button
                    type="button"
                    className="nn-icon-btn"
                    disabled={pileRedo.length === 0}
                    onClick={retablirAction}
                    title={t.step2.redoTitle}
                    aria-label={t.step2.redoAria}
                  >
                    ↷
                  </button>
                </div>

                <button
                  type="button"
                  aria-expanded={apparenceOuverte}
                  className={`nn-btn min-h-[40px] px-3.5 text-xs ${apparenceOuverte ? "nn-btn-soft" : "nn-btn-secondary"}`}
                  onClick={() => setApparenceOuverte((v) => !v)}
                >
                  {t.step2.appearance} · {themePersonnaliseActif ? themePersonnaliseActif.name : t.styles[deckStyle].label}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={menuExportOuvert}
                    disabled={renduEnCours}
                    className="nn-btn nn-btn-secondary min-h-[40px] px-3.5 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuExportOuvert((v) => !v);
                    }}
                  >
                    {t.step2.exportBtn}
                  </button>
                  {menuExportOuvert && (
                    <div
                      role="menu"
                      onClick={(e) => e.stopPropagation()}
                      className="nn-card absolute right-0 top-12 z-20 flex min-w-[220px] flex-col gap-1 p-1.5 shadow-lg"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="nn-btn nn-btn-secondary min-h-[38px] justify-start border-0 text-xs"
                        onClick={() => {
                          setMenuExportOuvert(false);
                          void rendreHtml(storyboard, { telechargerDirect: true });
                        }}
                      >
                        {t.step2.exportHtml}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nn-btn nn-btn-secondary min-h-[38px] justify-start border-0 text-xs"
                        onClick={() => {
                          setMenuExportOuvert(false);
                          void rendreHtml(storyboard, { exporterPdf: true });
                        }}
                      >
                        {t.step2.exportPdf}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nn-btn nn-btn-secondary min-h-[38px] justify-start border-0 text-xs"
                        onClick={() => {
                          setMenuExportOuvert(false);
                          void exporterMemoOral(storyboard);
                        }}
                      >
                        {t.step2.exportMemo}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nn-btn nn-btn-secondary min-h-[38px] justify-start border-0 text-xs"
                        onClick={() => {
                          setMenuExportOuvert(false);
                          void sauvegarderDansHistorique(storyboard, { afficherToast: true });
                        }}
                      >
                        {t.history.saveToHistoryBtn}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nn-btn nn-btn-secondary min-h-[38px] justify-start border-0 text-xs"
                        onClick={() => {
                          setMenuExportOuvert(false);
                          sauvegarderProjetJson();
                        }}
                      >
                        {t.step2.exportJson}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="nn-btn nn-btn-primary"
                  disabled={renduEnCours}
                  onClick={() => void rendreHtml(storyboard)}
                >
                  {renduEnCours ? t.step2.presentBusy : t.step2.presentCta}
                </button>
              </div>
            </div>

            {/* Tiroir repliable Apparence (Skins, Thèmes personnalisés, Transition, Révélation progressive) */}
            {apparenceOuverte && (
              <div className="flex flex-col gap-4 rounded-md border border-line bg-surface-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-ink-muted">{t.step2.builtinPalettes}</span>
                  {STYLES_DECK.map((s) => {
                    const actif = !themePersonnaliseActif && deckStyle === s.value;
                    const loc = t.styles[s.value];
                    return (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => selectionnerStyleIntegree(s.value)}
                        title={loc.description}
                        className={`nn-btn min-h-[36px] px-3 text-xs ${actif ? "nn-btn-primary" : "nn-btn-secondary"}`}
                        aria-pressed={actif}
                      >
                        {loc.label}
                      </button>
                    );
                  })}
                  {!themePersonnaliseActif && deckStyle === "corporate" && (
                    <label htmlFor="brand-accent-picker" className="flex items-center gap-2 rounded border border-line bg-surface px-3 py-1.5 text-xs text-ink">
                      <span>{t.step2.brandColor}</span>
                      <input
                        id="brand-accent-picker"
                        type="color"
                        value={customAccent}
                        onChange={(e) => {
                          setCustomAccent(e.target.value.toUpperCase());
                          setHtmlObsolete(true);
                        }}
                        className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  )}
                </div>

                <SectionThemesPersonnalises
                  idPrefix="etape2"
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

                <div className="flex flex-wrap items-center gap-5 border-t border-line pt-3">
                  <div className="flex items-center gap-2">
                    <label htmlFor="deck-transition" className="text-xs font-medium text-ink-muted">
                      {t.step2.transitionLabel}
                    </label>
                    <select
                      id="deck-transition"
                      className="nn-input min-h-[36px] w-auto py-1 text-xs"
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
                  </div>

                  <label className="nn-check text-xs">
                    <input
                      type="checkbox"
                      checked={progressiveReveal}
                      onChange={(e) => {
                        setProgressiveReveal(e.target.checked);
                        setHtmlObsolete(true);
                      }}
                    />
                    <span>{t.step2.progressiveReveal}</span>
                  </label>
                </div>
              </div>
            )}

            {/* Ligne de synthèse (Coach rythme + repères d'édition) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-muted">
              <span>
                {t.step2.editTipStart} <strong className="text-ink">⠿</strong> {t.step2.editTipMid}{" "}
                <strong className="text-ink">⋯</strong> {t.step2.editTipEnd}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="nn-chip">{t.step2.slidesCount(statsRythme.principales, statsRythme.annexes)}</span>
                <span
                  className={`nn-chip ${
                    Math.abs(statsRythme.ecartSecondes) <= 120
                      ? "nn-chip-success"
                      : statsRythme.ecartSecondes > 120
                        ? "nn-chip-warning"
                        : "nn-chip-ia"
                  }`}
                  title={t.step2.paceCoachTitle}
                >
                  {t.step2.paceCoach(formaterDuree(statsRythme.secondesTotales), durationMinutes)}
                </span>
              </div>
            </div>
          </div>

          {/* Galerie d'images extraites automatiquement du document */}
          {galerieImages.length > 0 && (
            <div className="nn-card flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-ink">{t.step2.galleryTitle}</span>
                  <span className="nn-chip nn-chip-ia">{t.step2.galleryCount(galerieImages.length)}</span>
                  <span className="text-xs text-ink-muted">{t.step2.galleryHint}</span>
                </div>
                <button
                  type="button"
                  aria-expanded={galerieOuverte}
                  className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                  onClick={() => setGalerieOuverte((v) => !v)}
                >
                  {galerieOuverte ? t.step2.galleryHide : t.step2.galleryShow}
                </button>
              </div>
              {galerieOuverte && (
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
                      title={t.step2.galleryItemTitle}
                      className="flex w-[148px] flex-none flex-col gap-1.5 rounded-md border border-line bg-surface-2 p-1.5 text-left transition-colors hover:border-accent hover:bg-accent-softer focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                    >
                      <img src={img.data_url} alt={img.name} className="aspect-video w-full rounded object-cover" />
                      <span className="truncate text-xs font-medium text-ink-muted">{img.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MODE 1 : VUE D'ENSEMBLE EN GRILLE (Principales puis section dédiée Annexes Q&A) */}
          {modeVue === "grille" && (
            <div className="flex flex-col gap-6">
              <div className="grid gap-5 lg:grid-cols-2">
                {slidesPrincipales.map((slide, idx) => renderCarteGrille(slide, idx, slidesPrincipales.length))}

                <button
                  type="button"
                  onClick={() => ajouterSlide(false)}
                  className="nn-card flex min-h-[260px] flex-col items-center justify-center gap-2 border-2 border-dashed border-line-dashed bg-surface-2 p-6 text-center transition-colors hover:border-accent hover:bg-accent-softer focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <span className="text-2xl font-bold text-accent">+</span>
                  <span className="text-sm font-bold text-ink">{t.step2.addSlideTitle}</span>
                  <span className="text-xs text-ink-muted">{t.step2.addSlideSub}</span>
                </button>
              </div>

              {/* Section dédiée Slides d'annexe (Q&A) */}
              <div className="flex flex-col gap-4 border-t border-line pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="m-0 text-base font-bold text-ink">
                      {t.step2.appendixSectionTitle(slidesAnnexes.length)}
                    </h2>
                    <p className="m-0 mt-0.5 text-xs text-ink-muted">{t.step2.appendixSectionSub}</p>
                  </div>
                  <button
                    type="button"
                    className="nn-btn nn-btn-secondary min-h-[36px] px-3.5 text-xs"
                    onClick={() => ajouterSlide(true)}
                  >
                    {t.step2.addAppendix}
                  </button>
                </div>

                {slidesAnnexes.length > 0 && (
                  <div className="grid gap-5 lg:grid-cols-2">
                    {slidesAnnexes.map((slide, idx) => renderCarteGrille(slide, idx, slidesAnnexes.length))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE 2 : FOCUS 16:9 */}
          {modeVue === "focus" && slideActive && (
            <div className="flex flex-col gap-5">
              <article className="nn-card flex flex-col gap-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="nn-chip bg-accent-soft font-bold text-accent-ink">
                      {slideActive.is_appendix
                        ? t.step2.focusAppendix
                        : t.step2.focusSlideCounter(slideActiveIdx + 1, slidesPrincipales.length)}
                    </span>
                    <select
                      aria-label={t.step2.focusLayoutAria}
                      className="nn-input min-h-[36px] w-auto"
                      value={slideActive.layout}
                      onChange={(e) => changerLayoutSlide(slideActive._uid, e.target.value as SlideLayout)}
                    >
                      {LAYOUTS.map((l) => (
                        <option key={l.value} value={l.value}>
                          {t.layouts[l.value]}
                        </option>
                      ))}
                    </select>
                    <div className="nn-segmented" role="group" aria-label={t.step2.focusThemeAria}>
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
                    <span
                      className={`nn-chip ${
                        compterMotsVisibles(slideActive) <= 20 ? "nn-chip-success" : "nn-chip-warning"
                      }`}
                    >
                      {t.step2.wordsShort(compterMotsVisibles(slideActive))}
                    </span>
                    <span className="nn-chip">~{formaterDuree(estimerSecondesSlide(slideActive))}</span>
                    {debordements[slideActive._uid] && (
                      <span className="nn-chip nn-chip-danger">{t.step2.overflowBadge}</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={reformulationOuverteUid === slideActive._uid}
                      className={`nn-btn min-h-[36px] px-3 text-xs ${
                        reformulationOuverteUid === slideActive._uid ? "nn-btn-primary" : "nn-btn-soft"
                      }`}
                      onClick={() => {
                        setReformulationOuverteUid(
                          reformulationOuverteUid === slideActive._uid ? null : slideActive._uid,
                        );
                        setConsigneReformulation("");
                      }}
                    >
                      {reformulationEnCoursUid === slideActive._uid ? t.step2.focusRewriteBusy : t.step2.btnRewrite}
                    </button>
                    <button
                      type="button"
                      className={`nn-btn min-h-[36px] px-3 text-xs ${slideActive.is_appendix ? "nn-btn-primary" : "nn-btn-secondary"}`}
                      onClick={() =>
                        modifierSlideParUid(slideActive._uid, { is_appendix: !slideActive.is_appendix }, true)
                      }
                    >
                      {slideActive.is_appendix ? t.step2.focusAppendixOn : t.step2.focusAppendixOff}
                    </button>
                    <button
                      type="button"
                      className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                      disabled={slideActiveIdx === 0}
                      onClick={() => setSlideActiveUid(storyboard.slides[slideActiveIdx - 1]._uid)}
                    >
                      {t.step2.prev}
                    </button>
                    <button
                      type="button"
                      className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                      disabled={slideActiveIdx >= storyboard.slides.length - 1}
                      onClick={() => setSlideActiveUid(storyboard.slides[slideActiveIdx + 1]._uid)}
                    >
                      {t.step2.next}
                    </button>
                    <button
                      type="button"
                      className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs text-danger-text"
                      disabled={storyboard.slides.length <= 1}
                      onClick={() => supprimerSlide(slideActive._uid)}
                    >
                      {t.step2.deleteBtn}
                    </button>
                  </div>
                </div>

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

                {slideActive.layout === "custom_visual" && (
                  <EditeurCustomVisual
                    uid={slideActive._uid}
                    customSvg={slideActive.custom_svg ?? ""}
                    imagePrompt={slideActive.image_prompt ?? ""}
                    onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                  />
                )}

                {LAYOUTS_CHART.includes(slideActive.layout) && (
                  <EditeurChartData
                    uid={slideActive._uid}
                    slide={slideActive}
                    onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                  />
                )}

                {slideActive.layout === "split_visual" && (
                  <EditeurDiagramme
                    uid={slideActive._uid}
                    code={slideActive.diagram_code ?? ""}
                    onChange={(code) =>
                      modifierSlideParUid(slideActive._uid, { diagram_code: code || null, image_data: null }, false)
                    }
                  />
                )}

                <div className="flex flex-col gap-1.5 border-t border-line pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="notes-focus" className="text-xs font-medium text-ink-muted">
                      {t.step2.focusNotesLabel(slideActiveIdx + 1)}
                    </label>
                    <span className="font-mono text-xs text-accent">
                      {t.step2.focusDuration(formaterDuree(estimerSecondesSlide(slideActive)))}
                    </span>
                  </div>
                  <textarea
                    id="notes-focus"
                    className="nn-input min-h-[92px] py-2 text-sm"
                    value={slideActive.speaker_notes}
                    onChange={(e) =>
                      modifierSlideParUid(slideActive._uid, { speaker_notes: e.target.value }, false)
                    }
                    placeholder={t.step2.focusNotesPh}
                  />
                </div>
              </article>

              {/* Bandeau d'aperçu glisser-déposer */}
              <div className="nn-card flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                    {t.step2.allSlidesStrip(storyboard.slides.length)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                      disabled={slideActiveIdx === 0}
                      onClick={() => deplacerParDelta(slideActive._uid, -1)}
                    >
                      {t.step2.moveBeforeShort}
                    </button>
                    <button
                      type="button"
                      className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                      disabled={slideActiveIdx >= storyboard.slides.length - 1}
                      onClick={() => deplacerParDelta(slideActive._uid, 1)}
                    >
                      {t.step2.moveAfterShort}
                    </button>
                    <button
                      type="button"
                      className="nn-btn nn-btn-soft min-h-[36px] px-3 text-xs"
                      onClick={() => setModeVue("grille")}
                    >
                      {t.step2.gridView}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                  {storyboard.slides.map((s, idx) => {
                    const active = s._uid === slideActive._uid;
                    const estCible =
                      slideCibleDropUid === s._uid && slideGlisseeUid !== null && slideGlisseeUid !== s._uid;
                    return (
                      <button
                        key={s._uid}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(MIME_SLIDE_DND, s._uid);
                          e.dataTransfer.effectAllowed = "move";
                          setSlideGlisseeUid(s._uid);
                        }}
                        onDragOver={(e) => {
                          if (!e.dataTransfer.types.includes(MIME_SLIDE_DND)) return;
                          e.preventDefault();
                          setSlideCibleDropUid(s._uid);
                        }}
                        onDrop={(e) => {
                          const srcUid = e.dataTransfer.getData(MIME_SLIDE_DND);
                          if (!srcUid) return;
                          e.preventDefault();
                          setSlideGlisseeUid(null);
                          setSlideCibleDropUid(null);
                          reordonnerParUid(srcUid, s._uid);
                        }}
                        onDragEnd={() => {
                          setSlideGlisseeUid(null);
                          setSlideCibleDropUid(null);
                        }}
                        onClick={() => setSlideActiveUid(s._uid)}
                        className={`flex cursor-grab flex-col gap-1.5 rounded-md border p-1.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus active:cursor-grabbing ${
                          estCible
                            ? "border-accent bg-accent-soft"
                            : active
                              ? "border-accent bg-accent-softer"
                              : "border-line bg-surface-2 hover:bg-surface-3"
                        }`}
                      >
                        <SlideCanvas
                          slide={s}
                          deckStyle={deckStyle}
                          customAccent={customAccent}
                          customTheme={themePersonnaliseActif}
                          subtitleFallback={idx === 0 ? storyboard.subtitle : ""}
                          editable={false}
                        />
                        <span className={`truncate text-xs font-medium ${active ? "text-accent-ink" : "text-ink-muted"}`}>
                          {s.is_appendix ? "Q&A · " : `${idx + 1}. `}
                          {s.headline || s.layout}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== ÉTAPE 3 : APERÇU IFRAME, PDF & TÉLÉCHARGEMENT ==================== */}
      {etape === 3 && (
        <section className="flex flex-col gap-5">
          <div className="nn-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex flex-col gap-1">
              <h2 className="m-0 text-lg font-bold text-ink">{storyboard?.title ?? t.step3.readyTitle}</h2>
              <p className="m-0 text-sm text-ink-muted">
                {t.step3.hint1} <strong className="text-ink">← / → / Space</strong> {t.step3.hintNav} ·{" "}
                <strong className="text-ink">S</strong> {t.step3.hintPresenter} ·{" "}
                <strong className="text-ink">O / G</strong> {t.step3.hintOverview} ·{" "}
                <strong className="text-ink">?</strong> {t.step3.hintHelp}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="nn-btn nn-btn-soft" onClick={() => setEtape(2)}>
                {t.step3.backToStudio}
              </button>
              <button
                type="button"
                className="nn-btn nn-btn-secondary"
                disabled={renduEnCours || !storyboard}
                onClick={() => void exporterMemoOral(storyboard)}
              >
                {t.step3.cueCard}
              </button>
              <button
                type="button"
                className="nn-btn nn-btn-secondary"
                disabled={!htmlDeck}
                onClick={() => {
                  const win = iframeApercuRef.current?.contentWindow;
                  if (win) {
                    win.focus();
                    win.print();
                  } else if (htmlDeck) {
                    imprimerHtmlEnPdf(htmlDeck);
                  }
                }}
              >
                {t.step3.exportPdf}
              </button>
              <button type="button" className="nn-btn nn-btn-secondary" onClick={ouvrirNouvelOnglet} disabled={!htmlDeck}>
                {t.step3.openNewTab}
              </button>
              <button
                type="button"
                className="nn-btn nn-btn-primary"
                onClick={() =>
                  telechargerFichier(
                    htmlDeck,
                    `${slugifier(storyboard?.title ?? "presentation-slideforge")}.html`,
                    "text/html;charset=utf-8",
                  )
                }
                disabled={!htmlDeck}
              >
                {t.step3.downloadHtml}
              </button>
            </div>
          </div>

          {/* Personnalisation visuelle & Studio de thèmes personnalisés (aperçu live dans l'iframe) */}
          <div className="nn-card flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h3 className="m-0 text-sm font-bold text-ink">{t.step3.customTitle}</h3>
                <p className="m-0 text-xs text-ink-muted">{t.step3.customSub}</p>
              </div>
              <div className="flex items-center gap-2">
                {synchroApercuEnCours && <span className="nn-chip nn-chip-ia">{t.step3.syncing}</span>}
                {themePersonnaliseActif && (
                  <span className="nn-chip bg-accent-soft text-accent-ink">
                    {t.step3.activeTheme(themePersonnaliseActif.name)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-ink-muted">{t.step2.builtinPalettes}</span>
              {STYLES_DECK.map((s) => {
                const actif = !themePersonnaliseActif && deckStyle === s.value;
                const loc = t.styles[s.value];
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => selectionnerStyleIntegree(s.value)}
                    title={loc.description}
                    className={`nn-btn min-h-[36px] px-3 text-xs ${actif ? "nn-btn-primary" : "nn-btn-secondary"}`}
                    aria-pressed={actif}
                  >
                    {loc.label}
                  </button>
                );
              })}
              {!themePersonnaliseActif && deckStyle === "corporate" && (
                <label htmlFor="export-brand-accent" className="flex items-center gap-2 rounded border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink">
                  <span>{t.step2.brandColor}</span>
                  <input
                    id="export-brand-accent"
                    type="color"
                    value={customAccent}
                    onChange={(e) => {
                      setCustomAccent(e.target.value.toUpperCase());
                      setHtmlObsolete(true);
                    }}
                    className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              )}
            </div>

            <SectionThemesPersonnalises
              idPrefix="etape3"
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
          </div>

          <div className="nn-card overflow-hidden p-3">
            <iframe
              ref={iframeApercuRef}
              title={storyboard?.title ?? t.step3.iframeDefaultTitle}
              srcDoc={htmlDeck}
              className="aspect-video w-full rounded border border-line bg-surface"
              allowFullScreen
            />
          </div>
        </section>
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
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-ink">{t.themes.sectionTitle}</span>
        <span className="nn-chip">{t.themes.savedCount(themes.length)}</span>
      </div>
      <button type="button" className="nn-btn nn-btn-soft min-h-[36px] px-3.5 text-xs" onClick={onNouveau}>
        {t.themes.newThemeBtn}
      </button>
    </div>

    {themes.length > 0 ? (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
                <span className="text-[11px] text-ink-muted">
                  {t.themes.cardStyles[theme.card_style]} · {t.themes.bgPatterns[theme.bg_pattern]} · {theme.card_radius}px
                </span>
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
    ) : (
      !editeurOuvert && (
        <p className="m-0 text-xs text-ink-muted">
          {t.themes.emptyPrefix} <strong className="text-ink">{t.themes.newThemeBtn}</strong> {t.themes.emptySuffix}
        </p>
      )
    )}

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

const DUREE_CHARGEMENT_MS: Record<ModeChargement, number> = {
  extraction: 4500,
  storyboard: 24000,
  rendu: 2500,
};

const BarreChargement: React.FC<{ mode: ModeChargement; modeleIA?: string; onCancel?: () => void }> = ({
  mode,
  modeleIA,
  onCancel,
}) => {
  const { t } = useLang();
  const config = t.loading[mode];
  const dureeEstimeeMs = DUREE_CHARGEMENT_MS[mode];
  const [ecouleMs, setEcouleMs] = React.useState(0);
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

  const pourcentage = Math.min(94, Math.round(8 + 86 * (1 - Math.exp((-2.2 * ecouleMs) / dureeEstimeeMs))));
  const indexPhase = Math.min(config.phases.length - 1, Math.floor((pourcentage / 95) * config.phases.length));
  const secondes = Math.floor(ecouleMs / 1000);
  const messagePhase = secondes >= 30 && mode === "storyboard" ? t.loading.longAiNote : config.phases[indexPhase];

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
