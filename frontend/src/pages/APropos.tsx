import React from "react";
import { type Sante, type EtatIA } from "../types";
import { useLang } from "../i18n";

export const APropos: React.FC<{ sante: Sante | null; ia: EtatIA | null }> = ({ sante, ia }) => {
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
