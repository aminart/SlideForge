import React from "react";
import { useLang } from "../i18n";
import { CHIP_BTN_CLASS, MODELES_MERMAID } from "../outils";
import { MIME_IMAGE_GALERIE } from "../SlideCanvas";
import { type ImageExtrait } from "../types";
import { LARGEUR_MIN, largeurMaxVisuel, lireImage, placerVisuel, redimensionnerVisuel, type Visuel } from "../Visuels";
import { Icone } from "./Petits";

const BoutonFichierImage: React.FC<{ className: string; label: string; onFichier: (fichier: File) => void }> = ({
  className,
  label,
  onFichier,
}) => {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label={label}
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) onFichier(fichier);
          e.target.value = "";
        }}
      />
      <button type="button" className={className} onClick={() => inputRef.current?.click()}>
        {label}
      </button>
    </>
  );
};

/** Ajouter un visuel sur la slide ouverte : une image, un schéma ou une image du document. */
export const PanneauVisuels: React.FC<{
  galerie: ImageExtrait[];
  onFichier: (fichier: File) => void;
  onImage: (dataUrl: string, nom: string) => void;
  onSchema: (code: string) => void;
  onFermer: () => void;
}> = ({ galerie, onFichier, onImage, onSchema, onFermer }) => {
  const { t } = useLang();
  return (
    <section
      aria-label={t.visuals.panelTitle}
      className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-ink">{t.visuals.panelTitle}</span>
        <button type="button" className="nn-icon-btn" onClick={onFermer} aria-label={t.visuals.closePanel}>
          <Icone nom="fermer" taille={16} />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <BoutonFichierImage className="nn-btn nn-btn-primary" label={t.visuals.addImage} onFichier={onFichier} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-muted">{t.visuals.addDiagram}</span>
          {MODELES_MERMAID.map((m, i) => (
            <button key={m.label} type="button" className={CHIP_BTN_CLASS} onClick={() => onSchema(m.code)}>
              + {t.editors.mermaidPresets[i] ?? m.label}
            </button>
          ))}
        </div>
      </div>
      <span className="text-[13px] text-ink-subtle">{t.visuals.help}</span>
      {galerie.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <span className="text-[13px] font-medium text-ink-muted">{t.visuals.fromDocument}</span>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {galerie.map((img) => (
              <button
                key={img.id}
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(MIME_IMAGE_GALERIE, img.data_url);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => onImage(img.data_url, img.name)}
                title={img.name}
                aria-label={t.visuals.useImage(img.name)}
                className="w-[132px] flex-none overflow-hidden rounded-md border border-line bg-surface-2 p-0 transition-colors hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
              >
                <img src={img.data_url} alt="" className="block aspect-video w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

/** Réglages du visuel sélectionné : place, taille, description, contenu. */
export const ReglagesVisuel: React.FC<{
  visuel: Visuel;
  onChange: (visuel: Visuel, avecHistorique: boolean) => void;
  onRetirer: () => void;
  onFermer: () => void;
  onErreur: (message: string | null) => void;
}> = ({ visuel, onChange, onRetirer, onFermer, onErreur }) => {
  const { t } = useLang();
  const estSchema = visuel.kind === "diagram";
  const places: { value: Visuel["place"]; label: string }[] = [
    { value: "left", label: t.visuals.left },
    { value: "right", label: t.visuals.right },
    { value: "free", label: t.visuals.free },
  ];
  const remplacer = async (fichier: File) => {
    onErreur(null);
    try {
      onChange({ ...visuel, src: await lireImage(fichier, t.image) }, true);
    } catch (err) {
      onErreur(err instanceof Error ? err.message : t.image.errRead);
    }
  };
  const titre = estSchema ? t.visuals.settingsDiagram : t.visuals.settingsImage;
  return (
    <section aria-label={titre} className="flex flex-col gap-3 rounded-md border border-accent bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-ink">{titre}</span>
        <button type="button" className="nn-icon-btn" onClick={onFermer} aria-label={t.visuals.closeSettings}>
          <Icone nom="fermer" taille={16} />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="nn-segmented h-10" role="group" aria-label={t.visuals.placeAria}>
          {places.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={visuel.place === p.value}
              onClick={() => onChange(placerVisuel(visuel, p.value), true)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          {t.visuals.size}
          <input
            type="range"
            min={LARGEUR_MIN}
            max={largeurMaxVisuel(visuel.place)}
            value={visuel.w}
            // Un seul retour en arrière pour tout le glissement
            onPointerDown={() => onChange({ ...visuel }, true)}
            onChange={(e) => onChange(redimensionnerVisuel(visuel, Number(e.target.value)), false)}
          />
        </label>
        <span className="flex-1" />
        {!estSchema && (
          <BoutonFichierImage
            className="nn-btn nn-btn-secondary"
            label={t.visuals.replace}
            onFichier={(fichier) => void remplacer(fichier)}
          />
        )}
        <button type="button" className="nn-btn nn-btn-secondary text-danger-text" onClick={onRetirer}>
          {t.visuals.remove}
        </button>
      </div>
      <span className="text-[13px] text-ink-subtle">{t.visuals.placeHelp}</span>
      {estSchema && (
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-muted">
          {t.visuals.code}
          <textarea
            className="nn-input min-h-[96px] py-2 font-mono text-xs"
            value={visuel.code}
            onChange={(e) => onChange({ ...visuel, code: e.target.value }, false)}
          />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-muted">
        {t.visuals.alt}
        <input
          type="text"
          className="nn-input"
          maxLength={200}
          placeholder={t.visuals.altPh}
          value={visuel.alt}
          onChange={(e) => onChange({ ...visuel, alt: e.target.value }, false)}
        />
      </label>
    </section>
  );
};
