import { type CustomTheme, type DeckStyle, type DeckTransition, type Slide } from "./SlideCanvas";
import { type Lang } from "./i18n";

export type Page = "atelier" | "historique" | "a-propos";
export type Etape = 1 | 2;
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

export interface EtatIA {
  configure: boolean;
  connexion?: string;
  modele?: string;
  local?: boolean;
}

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
  style: DeckStyle;
  custom_accent?: string;
  custom_theme_id?: string | null;
  custom_theme?: CustomTheme | null;
  transition: DeckTransition;
  progressive_reveal: boolean;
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
  language: Lang;
  preview_slide: Slide;
}

export interface DemandeOuvertureHistorique {
  entry: HistoryEntry;
  mode: "atelier" | "presenter";
  seq: number;
}
