import React from "react";
import { POLICES_SYSTEME, CARD_STYLES, BG_PATTERNS } from "../outils";
import { type CustomTheme } from "../SlideCanvas";
import { useLang } from "../i18n";

export const SectionThemesPersonnalises: React.FC<{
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

export const CHAMPS_COULEUR_THEME: { key: keyof Pick<CustomTheme, "bg_light" | "text_light" | "bg_dark" | "text_dark" | "muted" | "accent" | "accent_2">; label: string }[] = [
  { key: "bg_light", label: "Fond clair" },
  { key: "text_light", label: "Texte clair" },
  { key: "bg_dark", label: "Fond sombre" },
  { key: "text_dark", label: "Texte sombre" },
  { key: "muted", label: "Texte secondaire" },
  { key: "accent", label: "Accent principal" },
  { key: "accent_2", label: "Accent secondaire" },
];

export const EditeurThemePersonnalise: React.FC<{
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
