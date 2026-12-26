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

/**
 * KaTeX lifts exponents and stacks fractions with relative positions. Safari (so every browser on an iPhone) draws
 * positioned HTML inside an SVG's foreignObject in the wrong place and at the wrong size, so shift with margins there.
 */
const unpositioned = (html: string): string =>
  html.replace(/top:(-?[\d.]+)em;/g, (_, top: string) => `margin-top:${top}em;margin-bottom:${-Number(top)}em;`);

/** TeX for inside an SVG `foreignObject`. Use this there instead of Tex, and position nothing else in it either. */
export function SvgTex({ children }: { children: string }) {
  const html = useMemo(
    () => unpositioned(katex.renderToString(children, { throwOnError: false, output: "html", trust: false })),
    [children],
  );
  return <span className="svg-tex" dangerouslySetInnerHTML={{ __html: html }} />;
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
