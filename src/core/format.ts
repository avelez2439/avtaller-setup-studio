import type { AppState, Product } from './types';

export const n1 = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
export const n0 = (v: number) => Math.round(v).toLocaleString('es-CO');

export function money(s: Pick<AppState, 'cur' | 'trm'>, usd: number): string {
  if (s.cur === 'COP') return '$ ' + Math.round(usd * s.trm).toLocaleString('es-CO');
  return 'US$ ' + usd.toLocaleString('es-CO', { maximumFractionDigits: 0 });
}

/**
 * Valor del producto en USD. Si tiene precio en pesos (tienda en Colombia), se convierte con la TRM
 * del usuario, así en COP se muestra el precio exacto de la tienda.
 */
export function priceUsd(s: Pick<AppState, 'trm'>, p: Product): number {
  return p.cop != null ? p.cop / s.trm : p.price;
}

export function priceText(s: Pick<AppState, 'cur' | 'trm'>, p: Product): string {
  const v = priceUsd(s, p);
  if (!v) return '—';
  const approx = p.est || (p.cop != null && s.cur === 'USD');
  return (approx ? '≈ ' : '') + money(s, v);
}

export function esc(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
