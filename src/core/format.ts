import type { AppState, Product } from './types';

export const n1 = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
export const n0 = (v: number) => Math.round(v).toLocaleString('es-CO');

export function money(s: Pick<AppState, 'cur' | 'trm'>, usd: number): string {
  if (s.cur === 'COP') return '$ ' + Math.round(usd * s.trm).toLocaleString('es-CO');
  return 'US$ ' + usd.toLocaleString('es-CO', { maximumFractionDigits: 0 });
}

export function priceText(s: Pick<AppState, 'cur' | 'trm'>, p: Pick<Product, 'price' | 'est'>): string {
  if (!p.price) return '—';
  return (p.est ? '≈ ' : '') + money(s, p.price);
}

export function esc(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
