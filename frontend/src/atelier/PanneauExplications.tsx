import React from "react";
import { EXPLICATION_MAX, ecrireExplication, type ChiffreExplique } from "../explications";
import { useLang } from "../i18n";
import { type Slide } from "../SlideCanvas";

/** « Pourquoi ce chiffre ? » : le chiffre choisi (dans la slide ou dans la liste) et son explication. */
export const PanneauExplications: React.FC<{
  slide: Slide;
  chiffres: ChiffreExplique[];
  ouvert: ChiffreExplique;
  /** Placer le curseur dans l'explication à l'ouverture. */
  saisir: boolean;
  onChoisir: (cle: string) => void;
  onChange: (patch: Partial<Slide>) => void;
  onClose: () => void;
}> = ({ slide, chiffres, ouvert, saisir, onChoisir, onChange, onClose }) => {
  const { t } = useLang();
  return (
    <section
      aria-labelledby="titre-explications"
      className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="titre-explications" className="m-0 text-sm font-bold text-ink">
          {t.ui.explainTitle}
        </h2>
        <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.ui.explainClose}>
          ✕
        </button>
      </div>

      {chiffres.length > 1 && (
        <div role="group" aria-label={t.ui.explainPick} className="flex flex-wrap gap-2">
          {chiffres.map((ch) => (
            <button
              key={ch.cle}
              type="button"
              aria-pressed={ch.cle === ouvert.cle}
              className={`nn-btn min-h-[36px] px-3 text-[13px] ${ch.cle === ouvert.cle ? "nn-btn-soft" : "nn-btn-secondary"}`}
              onClick={() => onChoisir(ch.cle)}
            >
              <span>{ch.libelle}</span>
              <strong>{ch.valeur}</strong>
              {ch.texte && (
                <span role="img" aria-label={t.ui.explainDone} className="text-accent">
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="explication-chiffre" className="text-[13px] font-medium text-ink-muted">
            {ouvert.libelle} : <strong className="text-ink">{ouvert.valeur}</strong>
          </label>
          {ouvert.texte && (
            <button
              type="button"
              className="nn-btn nn-btn-secondary h-8 px-3 text-[13px]"
              onClick={() => onChange(ecrireExplication(slide, ouvert.cle, ""))}
            >
              {t.ui.explainClear}
            </button>
          )}
        </div>
        <textarea
          key={ouvert.cle}
          id="explication-chiffre"
          autoFocus={saisir}
          aria-describedby="aide-explications"
          className="nn-input min-h-[96px] py-2 text-sm"
          maxLength={EXPLICATION_MAX}
          placeholder={t.ui.explainPh}
          value={ouvert.texte}
          onChange={(e) => onChange(ecrireExplication(slide, ouvert.cle, e.target.value))}
        />
        <span id="aide-explications" className="text-[13px] text-ink-subtle">
          {t.ui.explainHelp}
        </span>
      </div>
    </section>
  );
};
