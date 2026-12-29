import katex from 'katex';

interface MathFormulaProps {
  tex: string;
  display?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function MathFormula({
  tex,
  display = false,
  className = '',
  ariaLabel,
}: MathFormulaProps) {
  const html = katex.renderToString(tex, {
    displayMode: display,
    output: 'html',
    throwOnError: false,
    strict: false,
  });

  if (display) {
    return (
      <div className={`max-w-full overflow-x-auto ${className}`}>
        {ariaLabel && <span className="sr-only">{ariaLabel}</span>}
        <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    );
  }

  return (
    <span className={className}>
      {ariaLabel && <span className="sr-only">{ariaLabel}</span>}
      <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
    </span>
  );
}
