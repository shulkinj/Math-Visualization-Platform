import katex from "katex";
import { Fragment, useMemo } from "react";

interface TexProps {
  /** LaTeX source. Manim colours work via \color{#83C167}{...}. */
  children: string;
  /** Display (block) mode instead of inline. */
  block?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/** Renders LaTeX with KaTeX. Fonts are bundled, so this works offline. */
export function Tex({ children, block = false, className, style }: TexProps) {
  const html = useMemo(
    () =>
      katex.renderToString(children, {
        displayMode: block,
        throwOnError: false,
        output: "html",
        trust: false,
      }),
    [children, block],
  );
  return <span className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Plain text with $inline TeX$ pieces, e.g. "Moved $+5$ to the other side." */
export function TexText({ children, className }: { children: string; className?: string }) {
  const parts = children.split("$");
  return (
    <span className={className}>
      {parts.map((part, i) => (i % 2 ? <Tex key={i}>{part}</Tex> : <Fragment key={i}>{part}</Fragment>))}
    </span>
  );
}
