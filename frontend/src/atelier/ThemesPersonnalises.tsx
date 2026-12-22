import React from "react";
import { exempleDeSlide } from "../exemplesMiseEnPage";
import { useLang } from "../i18n";
import { BG_PATTERNS, CARD_STYLES, POLICES_SYSTEME, texteLisible } from "../outils";
import { SlideCanvas, type CustomTheme } from "../SlideCanvas";
import { ChampImage, Icone } from "./Petits";

export const SectionThemesPersonnalises: React.FC<{
  themes: CustomTheme[];
  activeThemeId: string | null;
  suppressionThemeId: string | null;
  onSelect: (theme: CustomTheme) => void;
  onNouveau: () => void;
  onModifier: (theme: CustomTheme) => void;
  onSupprimer: (theme: CustomTheme) => void;
}> = ({
  themes,
  activeThemeId,
  suppressionThemeId,
  onSelect,
  onNouveau,
  onModifier,
  onSupprimer,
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
      <div className="flex flex-col gap-3">
        {themes.map((theme) => {
          const estActif = activeThemeId === theme.id;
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
  </div>
  );
};

type CleCouleur = "accent" | "accent_2" | "bg_dark" | "bg_light" | "text_dark" | "text_light" | "muted";
const COULEURS_PRINCIPALES: CleCouleur[] = ["accent", "accent_2", "bg_dark", "bg_light"];
const COULEURS_AVANCEES: CleCouleur[] = ["text_dark", "text_light", "muted"];

/** Vue « Nouveau thème » du panneau Apparence : l'essentiel d'abord, le reste sous « Plus de réglages ». */
export const EditeurThemePersonnalise: React.FC<{
  theme: CustomTheme;
  sauvegardeEnCours: boolean;
  onChange: (patch: Partial<CustomTheme>) => void;
  onEnregistrer: () => void;
  onFermer: () => void;
  onErreur: (msg: string | null) => void;
}> = ({ theme, sauvegardeEnCours, onChange, onEnregistrer, onFermer, onErreur }) => {
  const { lang, t } = useLang();
  const [plusOuvert, setPlusOuvert] = React.useState(false);

  const changerCouleur = (cle: CleCouleur, valeur: string) => {
    const patch: Partial<CustomTheme> = { [cle]: valeur };
    if (cle === "bg_dark") patch.text_dark = texteLisible(valeur, theme.text_dark);
    if (cle === "bg_light") patch.text_light = texteLisible(valeur, theme.text_light);
    onChange(patch);
  };

  const champCouleur = (cle: CleCouleur) => (
    <label key={cle} className="flex min-w-0 cursor-pointer items-center gap-2.5 text-[13px] text-ink">
      <input
        type="color"
        value={theme[cle]}
        onChange={(e) => changerCouleur(cle, e.target.value.toUpperCase())}
        className="h-9 w-9 flex-none cursor-pointer appearance-none overflow-hidden rounded-md border border-line-strong bg-transparent p-0 [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0"
      />
      <span className="min-w-0">{t.themes.colors[cle]}</span>
    </label>
  );

  const champPolice = (cle: "font_heading" | "font_body", label: string) => (
    <label className="flex min-w-0 items-center gap-3 text-[13px] text-ink">
      <span className="w-14 flex-none">{label}</span>
      <select
        className="nn-input min-w-0 flex-1 truncate"
        style={{ fontFamily: theme[cle] }}
        value={POLICES_SYSTEME.some((p) => p.value === theme[cle]) ? theme[cle] : POLICES_SYSTEME[0].value}
        onChange={(e) => onChange({ [cle]: e.target.value })}
      >
        {t.themes.fonts.map((p) => (
          <option key={p.value} value={p.value} style={{ fontFamily: p.value }}>
            {p.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-2.5" aria-hidden="true">
        {(["dark", "light"] as const).map((mode) => (
          <div key={mode} className="overflow-hidden rounded-xl border border-line">
            <SlideCanvas slide={exempleDeSlide("three_pillars", mode, lang)} customTheme={theme} editable={false} />
          </div>
        ))}
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-bold text-ink">
        {t.themes.nameLabel}
        <input
          type="text"
          className="nn-input font-normal"
          value={theme.name}
          maxLength={80}
          placeholder={t.themes.namePh}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </label>

      <div role="group" aria-label={t.themes.colorsTitle} className="flex flex-col gap-2.5">
        <span className="text-sm font-bold text-ink">{t.themes.colorsTitle}</span>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">{COULEURS_PRINCIPALES.map(champCouleur)}</div>
        <span className="text-[13px] text-ink-subtle">{t.themes.contrastHelp}</span>
      </div>

      <div role="group" aria-label={t.themes.fontsTitle} className="flex flex-col gap-2.5">
        <span className="text-sm font-bold text-ink">{t.themes.fontsTitle}</span>
        {champPolice("font_heading", t.themes.fontHeadingLabel)}
        {champPolice("font_body", t.themes.fontBodyLabel)}
      </div>

      <div role="group" aria-label={t.themes.logoTitle} className="flex flex-col gap-2">
        <span className="text-sm font-bold text-ink">{t.themes.logoTitle}</span>
        <ChampImage
          image={theme.logo_data_url}
          onChange={(image) => onChange({ logo_data_url: image })}
          onErreur={onErreur}
        />
        <span className="text-[13px] text-ink-subtle">{t.themes.logoHint}</span>
      </div>

      <div className="flex flex-col gap-4 border-t border-line pt-3">
        <button
          type="button"
          aria-expanded={plusOuvert}
          className="flex min-h-[40px] items-center gap-2 self-start border-0 bg-transparent p-0 text-sm font-medium text-accent"
          onClick={() => setPlusOuvert((v) => !v)}
        >
          <Icone nom={plusOuvert ? "chevronBas" : "chevronDroite"} taille={16} />
          {t.themes.more}
        </button>
        {plusOuvert && (
          <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">{COULEURS_AVANCEES.map(champCouleur)}</div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] text-ink">{t.themes.cardStyleLabel}</span>
              <div
                className="nn-segmented w-full [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-[13px]"
                role="group"
                aria-label={t.themes.cardStyleLabel}
              >
                {CARD_STYLES.map((style) => (
                  <button
                    key={style}
                    type="button"
                    aria-pressed={theme.card_style === style}
                    onClick={() => onChange({ card_style: style })}
                  >
                    {t.themes.cardStyles[style]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] text-ink">{t.themes.bgPatternLabel}</span>
              <div
                className="nn-segmented w-full [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-[13px]"
                role="group"
                aria-label={t.themes.bgPatternLabel}
              >
                {BG_PATTERNS.map((motif) => (
                  <button
                    key={motif}
                    type="button"
                    aria-pressed={theme.bg_pattern === motif}
                    onClick={() => onChange({ bg_pattern: motif })}
                  >
                    {t.themes.bgPatterns[motif]}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex flex-col gap-1.5 text-[13px] text-ink">
              {t.themes.cardRadiusLabel}
              <input
                type="range"
                min={0}
                max={24}
                value={theme.card_radius}
                onChange={(e) => onChange({ card_radius: Number(e.target.value) })}
                className="w-full accent-primary"
              />
            </label>
          </>
        )}
      </div>

      <div className="flex gap-2 border-t border-line pt-4">
        <button type="button" className="nn-btn nn-btn-secondary" onClick={onFermer}>
          {t.themes.closeBtn}
        </button>
        <button
          type="button"
          className="nn-btn nn-btn-primary flex-1"
          disabled={sauvegardeEnCours || !theme.name.trim()}
          onClick={onEnregistrer}
        >
          {sauvegardeEnCours ? t.themes.saveBusy : t.themes.saveBtn}
        </button>
      </div>
    </div>
  );
};
