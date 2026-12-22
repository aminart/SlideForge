import { type CustomTheme, type DeckStyle, type DeckTransition, type Slide } from "./SlideCanvas";
import { type Lang } from "./i18n";

/** « nouvelle » : l'écran Préparer ; « studio » n'est accessible qu'avec une présentation ouverte. */
export type Page = "presentations" | "nouvelle" | "studio" | "a-propos";
export type AudiencePreset = "direction" | "equipe" | "client";
/** Temps de parole en minutes : 15, 30, 45 ou 60 proposés à l'écran, ou une durée libre (1 à 180). */
export type DurationMinutes = number;

export interface SlideUI extends Slide {
  _uid: string;
}

export interface StoryboardUI {
  title: string;
  subtitle: string;
  slides: SlideUI[];
  // Fil rouge du plan narratif (non enregistré dans l'historique)
  key_message?: string;
  audience_action?: string;
}

export type ThemeMode = "auto" | "dark" | "light";
export const MODES_THEME: ThemeMode[] = ["auto", "dark", "light"];

export interface Sante {
  name: string;
  version: string;
}

/** Un modèle d'une connexion de Studio Dock (Réglages › Modèles d'IA). */
export interface ModeleIA {
  connexion_id: string;
  connexion: string;
  modele: string;
  local: boolean;
}

export interface EtatIA {
  configure: boolean;
  connexion?: string;
  connexion_id?: string;
  modele?: string;
  local?: boolean;
  /** « app » : choisi dans SlideForge ; « studiodock » : attribué par Studio Dock. */
  source?: "app" | "studiodock";
  /** Modèle attribué par Studio Dock, utilisé quand rien n'est choisi dans SlideForge. */
  defaut?: { connexion: string; modele: string } | null;
  /** Tous les modèles qu'on peut choisir. */
  modeles?: ModeleIA[];
}

/** Modèle à utiliser ; null : revenir à celui de Studio Dock. */
export type ChoixModeleIA = { connexion: string; modele: string } | null;

export interface ImageExtrait {
  id: string;
  name: string;
  width: number;
  height: number;
  data_url: string;
}

export interface ExtractionInfo {
  filename: string;
  words: number;
  characters: number;
  imagesCount: number;
}

export interface ProjetSlideForge {
  format: 1;
  app: "slideforge";
  saved_at: string;
  storyboard: { title: string; subtitle: string; slides: Slide[] };
  language?: Lang;
  style: DeckStyle;
  custom_accent?: string;
  custom_theme_id?: string | null;
  custom_theme?: CustomTheme | null;
  transition: DeckTransition;
  progressive_reveal: boolean;
  footer_text?: string;
  footer_image?: string | null;
  audience_preset?: AudiencePreset;
  audience_note?: string;
  extra_instructions?: string;
  duration_minutes?: DurationMinutes;
  markdown?: string;
  gallery?: ImageExtrait[];
}

export interface HistoryEntry {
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
  footer_text?: string;
  footer_image?: string | null;
  audience_preset?: AudiencePreset | null;
  audience_note?: string;
  extra_instructions?: string;
  duration_minutes?: number;
  markdown?: string;
  gallery?: ImageExtrait[];
  language?: Lang;
}

export interface HistorySummary {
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
  footer_text?: string;
  footer_image?: string | null;
  language: Lang;
  preview_slide: Slide;
}

/** Ouvrir une présentation enregistrée : dans le studio, ou directement en plein écran. */
export type ModeOuverture = "studio" | "presenter";
