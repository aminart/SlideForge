import React from "react";

/** Texte de la slide, modifiable sur place : la zone de saisie prend la hauteur de son contenu. */
export const AutoText: React.FC<{
  value: string;
  placeholder?: string;
  className?: string;
  ariaLabel: string;
  readOnly?: boolean;
  style?: React.CSSProperties;
  onChange: (val: string) => void;
}> = ({ value, placeholder, className = "", ariaLabel, readOnly = false, style, onChange }) => {
  const ref = React.useRef<HTMLTextAreaElement | null>(null);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.max(el.scrollHeight, 24)}px`;
  }, [value]);

  if (readOnly) {
    return <span className={className}>{value || placeholder || ""}</span>;
  }

  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={ariaLabel}
      className={`sf-edit ${className}`}
      style={style}
      value={value}
      placeholder={placeholder}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value)}
    />
  );
};
