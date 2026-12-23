import { type Lang } from "./i18n";
import {
  type BgPattern,
  type CardStyle,
  type CustomTheme,
  type DeckStyle,
  type DeckTransition,
  type Slide,
  type SlideLayout,
} from "./SlideCanvas";
import { type Page, type AudiencePreset, type DurationMinutes, type SlideUI, type StoryboardUI, type ProjetSlideForge } from "./types";

export const MIME_SLIDE_DND = "application/x-slideforge-slide";

export let _uidSeq = 1;
export const genererUid = (): string => `sf-slide-${Date.now().toString(36)}-${_uidSeq++}`;

export const attacherUids = (board: { title?: string; subtitle?: string; slides: Slide[] }): StoryboardUI => {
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

export const nettoyerSlidesPourApi = (slides: SlideUI[]): Slide[] =>
  slides.map((slide) => {
    const { _uid, ...propre } = slide;
    void _uid;
    return propre;
  });

export const lireCouleurPrimaireNightNavy = (): string => {
  try {
    const val = getComputedStyle(document.documentElement).getPropertyValue("--nn-primary").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) return val.toUpperCase();
  } catch {
    // environnement sans DOM calculé
  }
  return "#0F1D96";
};

/** Chaque langue s'écrit dans sa propre langue. */
export const LANGUES_SLIDES: { value: Lang; label: string }[] = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
];

export const ADRESSES: Record<Page, string> = {
  presentations: "#/",
  nouvelle: "#/nouvelle",
  studio: "#/studio",
  "a-propos": "#/a-propos",
};

export const LAYOUTS_CHART: SlideLayout[] = [
  "scale_bars",
  "donut_metric",
  "sparkline_trend",
  "column_chart",
  "versus",
  "stacked_share",
  "comparison_table",
  "kpi_grid",
  "dual_line",
  "waterfall",
  "funnel",
  "scatter_plot",
  "stacked_columns",
  "heatmap",
];

/** Mises en page dont les données se saisissent dans un tableau (table_data). */
export const LAYOUTS_TABLEAU: SlideLayout[] = ["comparison_table", "stacked_columns", "heatmap"];

export const AUDIENCES: { value: AudiencePreset; label: string; detail: string }[] = [
  { value: "direction", label: "Direction", detail: "Très synthétique, ROI & décisions" },
  { value: "equipe", label: "Équipe projet", detail: "Process, jalons & livrables" },
  { value: "client", label: "Client", detail: "Bénéfices, preuves & réassurance" },
];

export const DUREES: { value: DurationMinutes; slidesCible: number }[] = [
  { value: 15, slidesCible: 11 },
  { value: 30, slidesCible: 18 },
  { value: 45, slidesCible: 22 },
  { value: 60, slidesCible: 25 },
];
export const DUREE_MIN = 1;
export const DUREE_MAX = 180;
export const SLIDES_MIN = 4;
export const SLIDES_MAX = 25;

// Mêmes repères que le serveur (backend/main.py, slides_pour_duree) : (minutes, slides principales).
const REPERES_DUREE: [number, number][] = [[1, 3], [5, 6], [15, 11], [30, 18], [45, 22], [60, 25]];

export const dureeValide = (minutes: unknown): minutes is DurationMinutes =>
  typeof minutes === "number" && Number.isInteger(minutes) && minutes >= DUREE_MIN && minutes <= DUREE_MAX;

/** Nombre de slides principales visé pour un temps de parole (au-delà d'1 h : plafonné à SLIDES_MAX). */
export const slidesPourDuree = (minutes: number): number => {
  const dernier = REPERES_DUREE[REPERES_DUREE.length - 1];
  if (minutes >= dernier[0]) return SLIDES_MAX;
  for (let i = 0; i < REPERES_DUREE.length - 1; i++) {
    const [m0, s0] = REPERES_DUREE[i];
    const [m1, s1] = REPERES_DUREE[i + 1];
    if (minutes >= m0 && minutes <= m1) {
      return Math.max(SLIDES_MIN, Math.round(s0 + ((s1 - s0) * (minutes - m0)) / (m1 - m0)));
    }
  }
  return SLIDES_MIN;
};

export const STYLES_DECK: { value: DeckStyle; label: string; description: string }[] = [
  { value: "midnight", label: "Tech Slate", description: "Bleu nuit profond & accent indigo/cyan" },
  { value: "editorial", label: "Éditorial Crème", description: "Titres serif, papier ivoire & argile" },
  { value: "monochrome", label: "Bold Contrast", description: "Noir/blanc pur & accent rouge vermillon" },
  { value: "emerald", label: "Émeraude Impact", description: "Vert profond, menthe claire & teintes impact" },
  { value: "cyber", label: "Néon Studio", description: "Obsidienne, violet électrique & cyan" },
  { value: "corporate", label: "Sobre", description: "Palette sobre avec couleur de marque personnalisée" },
];

export const TRANSITIONS_DECK: { value: DeckTransition; label: string }[] = [
  { value: "morph", label: "Morphing fluide (mots-clés)" },
  { value: "cinematic", label: "Cinématique (profondeur)" },
  { value: "slide", label: "Glissement latéral" },
  { value: "zoom", label: "Zoom dynamique" },
  { value: "fade", label: "Fondu épuré" },
];

export const POLICES_SYSTEME: { value: string }[] = [
  {
    value: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
  },
  {
    value: '"Avenir Next", "Avenir", "Segoe UI", -apple-system, sans-serif',
  },
  {
    value: '"Georgia", "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif',
  },
  {
    value: '"Baskerville", "Palatino", "Book Antiqua", Georgia, serif',
  },
  {
    value: '"SFMono-Regular", ui-monospace, "Roboto Mono", Menlo, Consolas, monospace',
  },
];

export const CARD_STYLES: CardStyle[] = ["flat", "border", "shadow", "brutalist"];

export const BG_PATTERNS: BgPattern[] = ["none", "grid", "dots", "gradient"];

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contraste = (a: string, b: string): number => {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (sombre + 0.05);
};

/** Garde la couleur du texte si elle se lit sur ce fond, sinon prend un texte sombre ou clair qui se lit. */
export const texteLisible = (fond: string, texte: string): string => {
  if (contraste(fond, texte) >= 4.5) return texte;
  return contraste(fond, "#11162B") >= contraste(fond, "#FFFFFF") ? "#11162B" : "#FFFFFF";
};

export const creerThemeParDefaut = (): CustomTheme => ({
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

export const MODELES_SVG_CUSTOM: { label: string; svg: string }[] = [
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

export const MODELES_MERMAID: { label: string; code: string }[] = [
  { label: "Flux", code: "flowchart LR\n  A[Collecte] --> B[Analyse IA]\n  B --> C[Décision]" },
  { label: "Séquence", code: "sequenceDiagram\n  Client->>Equipe: Besoin\n  Equipe-->>Client: Prototype 48h" },
  { label: "Répartition", code: 'pie title Impact estimé\n  "Temps gagné" : 62\n  "Temps restant" : 38' },
];

export const EXTENSIONS_ACCEPTEES = ".pdf,.docx,.pptx,.xlsx,.md,.markdown,.txt,.html,.htm";
export const CHIP_BTN_CLASS =
  "nn-chip cursor-pointer border border-line bg-surface hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export const pageDepuisAdresse = (): Page => {
  const page = (Object.keys(ADRESSES) as Page[]).find((p) => ADRESSES[p] === window.location.hash);
  return page ?? "presentations";
};

export const estimerSecondesSlide = (slide: Slide): number => {
  const motsNotes = (slide.speaker_notes || "").trim().split(/\s+/).filter(Boolean).length;
  if (motsNotes === 0) {
    const motsTitre = (slide.headline || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(15, Math.min(35, motsTitre * 3));
  }
  return Math.max(15, Math.round((motsNotes / 135) * 60));
};

export const formaterDuree = (secondes: number): string => {
  const sTotal = Math.max(0, Math.round(secondes));
  const m = Math.floor(sTotal / 60);
  const s = sTotal % 60;
  if (m === 0) return `${s} s`;
  if (s === 0) return `${m} min`;
  return `${m} min ${String(s).padStart(2, "0")}`;
};

export const slugifier = (texte: string): string =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60) || "presentation-slideforge";

export const telechargerFichier = (contenu: string, nomFichier: string, mime: string) => {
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

export const imprimerHtmlEnPdf = (html: string) => {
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

/** Premier chiffre écrit sur la slide (vide s'il n'y en a pas : jamais de chiffre d'exemple). */
export const extraireStatAutomatique = (slide: Slide): string => {
  const source = [slide.headline, ...slide.body_items].join(" ");
  const match = source.match(/[-+]?\d+(?:[.,]\d+)?\s?(?:%|×|x|€|k€|M€|min|h|j)?/i);
  return match ? match[0].trim() : "";
};

/**
 * Projet contenu dans une page web exportée par SlideForge, ou null si la page vient d'ailleurs.
 * La page est seulement lue : DOMParser n'exécute pas ses scripts.
 */
export const projetDepuisPageHtml = (html: string): Partial<ProjetSlideForge> | null => {
  const page = new DOMParser().parseFromString(html, "text/html");
  const lireJson = (id: string) => {
    try {
      return JSON.parse(page.getElementById(id)?.textContent ?? "null");
    } catch {
      return null;
    }
  };
  const slides = lireJson("slideforge-data");
  if (!Array.isArray(slides) || slides.length === 0) return null;
  const config = lireJson("slideforge-config") ?? {};
  // Les pages exportées avant l'ajout de « project » n'ont que leur titre, leur palette et leurs réglages
  const projet = config.project ?? {};
  return {
    storyboard: { title: projet.title || page.title, subtitle: projet.subtitle || "", slides },
    style: config.style,
    transition: config.transition,
    progressive_reveal: config.progressive_reveal,
    duration_minutes: config.duration_minutes,
    language: config.lang,
    custom_accent: projet.custom_accent ?? undefined,
    custom_theme: projet.custom_theme,
    footer_text: projet.footer_text,
    footer_image: projet.footer_image,
  };
};
