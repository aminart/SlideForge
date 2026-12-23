import React from "react";
import { type DeckStyle, type SlideTheme } from "../SlideCanvas";
import { useLang } from "../i18n";

// Aperçu d'une palette intégrée : une moitié sombre, une moitié claire, avec les vraies couleurs des slides
export const ApercuPalette: React.FC<{ style: DeckStyle; accent: string; actif: boolean }> = ({ style, accent, actif }) => {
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

export type NomIcone =
  | "annuler"
  | "retablir"
  | "palette"
  | "chevronBas"
  | "chevronDroite"
  | "lecture"
  | "fichier"
  | "points"
  | "fermer"
  | "pleinEcran";

export const Icone: React.FC<{ nom: NomIcone; taille?: number }> = ({ nom, taille = 18 }) => {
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
    pleinEcran: <path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5" />,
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

export const MenuActions: React.FC<{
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

export const MessagesAtelier: React.FC<{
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

const TAILLE_MAX_IMAGE = 2 * 1024 * 1024;

/** Une petite image (logo) gardée dans la présentation ou le thème : l'ajouter, la voir, la changer, la retirer. */
export const ChampImage: React.FC<{
  image: string | null;
  onChange: (image: string | null) => void;
  onErreur: (message: string | null) => void;
}> = ({ image, onChange, onErreur }) => {
  const { t } = useLang();
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const lire = (fichier: File) => {
    onErreur(null);
    if (!fichier.type.startsWith("image/")) return onErreur(t.image.errType);
    if (fichier.size > TAILLE_MAX_IMAGE) return onErreur(t.image.errSize);
    const lecteur = new FileReader();
    lecteur.onload = () => onChange(String(lecteur.result));
    lecteur.onerror = () => onErreur(t.image.errRead);
    lecteur.readAsDataURL(fichier);
  };
  return (
    <div className="flex min-w-0 items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) lire(fichier);
          e.target.value = "";
        }}
      />
      {image && (
        <span className="flex h-10 min-w-0 flex-1 items-center rounded border border-line bg-surface-2 px-2.5">
          <img src={image} alt="" className="max-h-7 max-w-full object-contain" />
        </span>
      )}
      <button type="button" className="nn-btn nn-btn-secondary flex-none" onClick={() => inputRef.current?.click()}>
        {image ? t.image.change : t.image.add}
      </button>
      {image && (
        <button
          type="button"
          className="nn-icon-btn flex-none"
          aria-label={t.image.remove}
          title={t.image.remove}
          onClick={() => onChange(null)}
        >
          <Icone nom="fermer" taille={16} />
        </button>
      )}
    </div>
  );
};

/** Champ de notes toujours aussi haut que son texte : le calque invisible donne sa hauteur à la grille. */
export const ChampNotes: React.FC<{
  id: string;
  value: string;
  placeholder: string;
  onChange: (valeur: string) => void;
}> = ({ id, value, placeholder, onChange }) => {
  const forme = "nn-input col-start-1 row-start-1 h-auto min-h-[160px] w-full px-4 py-3 text-base leading-relaxed";
  return (
    <div className="grid">
      <div aria-hidden="true" className={`${forme} pointer-events-none invisible block whitespace-pre-wrap break-words`}>
        {`${value}\n`}
      </div>
      <textarea
        id={id}
        className={`${forme} resize-none overflow-hidden`}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};
