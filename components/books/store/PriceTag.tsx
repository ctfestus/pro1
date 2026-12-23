import { formatMoney } from '@/lib/books/format';

type Price = { currency: string; amount: number; original?: number };

/**
 * A product's price as buyers see it: while a sale is on, the regular price crossed out next to the
 * sale price (lib/books/pricing.ts decides the sale). Several currencies are listed side by side.
 */
export function PriceTag({ prices, className, style, plain = false }: {
  prices: Price[];
  /** The sale price in the text's own colour instead of green (the store's cards). */
  plain?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  if (!prices.length) return null;
  return (
    <span className={className} style={style}>
      {prices.map((p, i) => (
        <span key={p.currency} className="whitespace-nowrap">
          {i > 0 && <span style={{ opacity: 0.5 }}> / </span>}
          {p.original !== undefined && (
            <>
              <s style={{ opacity: 0.55, fontWeight: 400 }} aria-label={`Was ${formatMoney(p.original, p.currency)}`}>{formatMoney(p.original, p.currency)}</s>{' '}
            </>
          )}
          <span style={p.original !== undefined && !plain ? { color: '#16a34a' } : undefined}>{formatMoney(p.amount, p.currency)}</span>
        </span>
      ))}
    </span>
  );
}
