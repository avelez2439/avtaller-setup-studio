import { jsPDF } from 'jspdf';
import poppinsR from '../assets/fonts/Poppins-Regular.ttf?inline';
import poppinsSB from '../assets/fonts/Poppins-SemiBold.ttf?inline';
import loraR from '../assets/fonts/Lora-Regular.ttf?inline';
import loraI from '../assets/fonts/Lora-Italic.ttf?inline';
import { analyze, budget } from '../core/rules';
import { money, n0, n1, priceText } from '../core/format';
import { FAMS } from '../data/catalog';
import { PROFILE_NAMES, styleOf } from '../data/styles';
import type { AppState, FamKey, Status } from '../core/types';

/**
 * Presupuesto en PDF con la marca AV Taller: portada con la vista 3D, indicadores técnicos y
 * total; después el detalle por familia y la validación. Texto vectorial en Poppins y Lora
 * (fuentes incluidas en el proyecto, licencia OFL).
 */

const C = { fg: '#141413', muted: '#5d5c56', line: '#e1ded2', panel: '#f3f1ea', orange: '#d97757', ok: '#788c5d', warn: '#c4952f', bad: '#b5523b', info: '#6a9bcc' };
const DOT: Record<Status, string> = { ok: C.ok, warn: C.warn, bad: C.bad, info: C.info };
const PW = 210;
const PH = 297;
const M = 16;
const CW = PW - 2 * M;
const FOOT = PH - 12;

export interface ReportInput { iso: string; eye: string | null; link: string | null }

/** Fuente en base64: en la versión publicada viene incrustada (data URL); en desarrollo, se descarga. */
async function b64(src: string): Promise<string> {
  if (src.startsWith('data:')) return src.slice(src.indexOf(',') + 1);
  const buf = new Uint8Array(await (await fetch(src)).arrayBuffer());
  let t = '';
  for (let i = 0; i < buf.length; i += 0x8000) t += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(t);
}

const FONTS: [string, string, string, string][] = [
  ['Poppins-Regular.ttf', poppinsR, 'Poppins', 'normal'],
  ['Poppins-SemiBold.ttf', poppinsSB, 'Poppins', 'bold'],
  ['Lora-Regular.ttf', loraR, 'Lora', 'normal'],
  ['Lora-Italic.ttf', loraI, 'Lora', 'italic'],
];
let fontData: Promise<string[]> | null = null;

async function fonts(doc: jsPDF) {
  fontData ??= Promise.all(FONTS.map(([, src]) => b64(src)));
  const data = await fontData;
  FONTS.forEach(([file, , fam, style], i) => {
    doc.addFileToVFS(file, data[i]);
    doc.addFont(file, fam, style);
  });
}

const today = () => new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
const cm = (m: number) => n0(m * 100);

/** Arma el PDF del diseño actual. */
export async function buildReport(s: AppState, input: ReportInput): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  await fonts(doc);
  const font = (f: 'h' | 'hb' | 'b' | 'bi', size: number, color = C.fg) => {
    doc.setFont(f[0] === 'h' ? 'Poppins' : 'Lora', f === 'hb' ? 'bold' : f === 'bi' ? 'italic' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color);
  };
  const hair = (y: number, x0 = M, x1 = PW - M) => { doc.setDrawColor(C.line); doc.setLineWidth(0.2); doc.line(x0, y, x1, y); };
  const label = (t: string, x: number, y: number, align: 'left' | 'right' = 'left') => {
    font('hb', 7, C.muted);
    const u = t.toUpperCase();
    // El espaciado entre letras no entra en la alineación a la derecha de jsPDF: se mide a mano.
    const w = doc.getTextWidth(u) + 0.35 * (u.length - 1);
    doc.text(u, align === 'right' ? x - w : x, y, { charSpace: 0.35 });
  };
  const { lines, total, avtShare } = budget(s);
  const { rules, m } = analyze(s);
  const st = styleOf(s.style);
  const pages: number[] = [];

  /** Encabezado de cada página. */
  const header = (first: boolean) => {
    font('hb', first ? 15 : 11);
    doc.text('AV TALLER', M, first ? 20 : 15, { charSpace: 0.4 });
    const w = doc.getTextWidth('AV TALLER') + 3.5;
    font('bi', first ? 10 : 8.5, C.muted);
    doc.text('Estudio de setups', M + w + (first ? 1.5 : 0.8), first ? 20 : 15);
    label('Presupuesto de setup', PW - M, first ? 16 : 15, 'right');
    if (first) { font('b', 9, C.muted); doc.text(today(), PW - M, 21.5, { align: 'right' }); }
    // Acento naranja: solo una línea corta, nunca texto.
    doc.setDrawColor(C.orange);
    doc.setLineWidth(0.7);
    doc.line(M, first ? 24.5 : 18.5, M + 22, first ? 24.5 : 18.5);
    pages.push(doc.getNumberOfPages());
  };
  const footer = () => {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      hair(FOOT - 4);
      font('b', 7.5, C.muted);
      doc.text('AV TALLER · Diseño y construcción · Precios de referencia; ≈ indica precio estimado.', M, FOOT);
      doc.text(`${i} / ${n}`, PW - M, FOOT, { align: 'right' });
    }
  };

  /* ---------- Portada ---------- */
  header(true);
  font('hb', 20);
  doc.text(`Setup ${PROFILE_NAMES[s.profile]}`, M, 38);
  font('b', 10, C.muted);
  const R = s.room;
  doc.text(`Cuarto de ${n1(R.w)} × ${n1(R.l)} m, altura ${n1(R.h)} m · estilo ${st.name} · ${lines.length} productos`, M, 44.5);
  const imgH = CW * (900 / 1400);
  doc.addImage(input.iso, 'JPEG', M, 50, CW, imgH, undefined, 'FAST');
  let y = 50 + imgH + 7;

  // Vista del usuario e indicadores técnicos.
  const halfW = (CW - 8) / 2;
  const eyeH = halfW * (900 / 1400);
  if (input.eye) {
    doc.addImage(input.eye, 'JPEG', M, y, halfW, eyeH, undefined, 'FAST');
    font('bi', 7.5, C.muted);
    doc.text('Vista desde el puesto de trabajo', M, y + eyeH + 4);
  }
  const kx = input.eye ? M + halfW + 8 : M;
  const kw = input.eye ? halfW : CW;
  label('Indicadores técnicos', kx, y + 3);
  const stOf = (k: string) => rules.find((r) => r.key === k)?.status ?? 'info';
  const kpis: [string, string, Status][] = [
    ['Consumo eléctrico', `${n0(m.watts)} W`, stOf('elec-circuit')],
    ['Calor a disipar', `${n0(m.heat)} BTU/h`, stOf('heat')],
    ['Reverberación', `${n1(m.rt)} s`, stOf('rt60')],
    ['Iluminación de trabajo', `${n0(m.lux)} lux`, stOf('lux')],
  ];
  if (m.fov != null) kpis.push(['Campo de visión', `${Math.round(m.fov)}°`, stOf('sim-fov')]);
  else if (m.viewDist != null) kpis.push(['Distancia ojo–pantalla', `${cm(m.viewDist)} cm`, stOf('ergo-dist')]);
  let ky = y + 10;
  for (const [t, v, sts] of kpis) {
    doc.setFillColor(DOT[sts]);
    doc.circle(kx + 1.2, ky - 1.2, 1.1, 'F');
    font('b', 9.5);
    doc.text(t, kx + 4.5, ky);
    font('h', 9.5);
    doc.text(v, kx + kw, ky, { align: 'right' });
    hair(ky + 2.6, kx, kx + kw);
    ky += 8.2;
  }
  y = Math.max(y + (input.eye ? eyeH + 10 : 0), ky + 4);

  // Total.
  doc.setFillColor(C.panel);
  doc.roundedRect(M, y, CW, 30, 2, 2, 'F');
  label('Total del setup', M + 6, y + 8);
  font('hb', 22);
  doc.text(money(s, total), M + 6, y + 20);
  font('b', 8.5, C.muted);
  const cur = s.cur === 'COP' ? `Pesos colombianos con TRM de ${n0(s.trm)}.` : 'Dólares de EE. UU.';
  doc.text(cur, M + 6, y + 26);
  // Participación AV Taller.
  const bx = M + CW / 2 + 6;
  const bw = CW / 2 - 12;
  label(`Producto AV Taller: ${Math.round(avtShare * 100)} %`, bx, y + 8);
  doc.setFillColor(C.line);
  doc.roundedRect(bx, y + 12, bw, 2.4, 1.2, 1.2, 'F');
  if (avtShare > 0) { doc.setFillColor(C.fg); doc.roundedRect(bx, y + 12, Math.max(2.4, bw * avtShare), 2.4, 1.2, 1.2, 'F'); }
  if (input.link) {
    font('b', 8.5, C.fg);
    doc.textWithLink('Abrir este diseño en el estudio', bx, y + 22, { url: input.link });
    doc.setDrawColor(C.fg);
    doc.setLineWidth(0.2);
    doc.line(bx, y + 22.8, bx + doc.getTextWidth('Abrir este diseño en el estudio'), y + 22.8);
  }

  /* ---------- Detalle ---------- */
  doc.addPage();
  header(false);
  y = 30;
  font('hb', 14);
  doc.text('Detalle por familia', M, y);
  y += 8;
  const room = (need: number) => {
    if (y + need < FOOT - 8) return;
    doc.addPage();
    header(false);
    y = 28;
  };
  for (const f of Object.keys(FAMS) as FamKey[]) {
    const ls = lines.filter((l) => l.d.fam === f);
    if (!ls.length) continue;
    room(18);
    const sub = ls.reduce((t, l) => t + l.price, 0);
    label(FAMS[f], M, y);
    font('hb', 8.5, C.muted);
    doc.text(money(s, sub), PW - M, y, { align: 'right' });
    y += 2.5;
    hair(y);
    y += 5;
    for (const l of ls) {
      const sub2 = `${l.d.brand}${l.note ? ' · ' + l.note : ''}${l.d.spec ? ' · ' + l.d.spec : ''}`;
      font('b', 7.8, C.muted);
      const wrap = doc.splitTextToSize(sub2, CW - 40) as string[];
      room(6 + wrap.length * 3.4);
      font('h', 9.5);
      doc.text(doc.splitTextToSize(l.d.name, CW - 40)[0], M, y);
      doc.text(priceText(s, l), PW - M, y, { align: 'right' });
      font('b', 7.8, C.muted);
      doc.text(wrap, M, y + 4);
      y += 4 + wrap.length * 3.4 + 2.8;
    }
    y += 3;
  }
  room(14);
  doc.setDrawColor(C.fg);
  doc.setLineWidth(0.4);
  doc.line(M, y, PW - M, y);
  y += 7;
  font('hb', 12);
  doc.text('Total', M, y);
  doc.text(money(s, total), PW - M, y, { align: 'right' });
  y += 12;

  /* ---------- Validación ---------- */
  const flagged = rules.filter((r) => r.status === 'warn' || r.status === 'bad');
  const okN = rules.filter((r) => r.status === 'ok').length;
  room(24);
  font('hb', 14);
  doc.text('Validación técnica', M, y);
  y += 6;
  font('b', 9, C.muted);
  doc.text(`${okN} de ${rules.length} criterios en rango${flagged.length ? `; ${flagged.length} por revisar:` : '.'}`, M, y);
  y += 7;
  for (const r of flagged) {
    font('b', 8.3, C.muted);
    const wrap = doc.splitTextToSize(r.detail, CW - 6) as string[];
    room(8 + wrap.length * 3.6);
    doc.setFillColor(DOT[r.status]);
    doc.circle(M + 1.2, y - 1.2, 1.1, 'F');
    font('hb', 9.5);
    doc.text(r.title, M + 4.5, y);
    font('h', 9.5, C.muted);
    doc.text(r.value, PW - M, y, { align: 'right' });
    font('b', 8.3, C.muted);
    doc.text(wrap, M + 4.5, y + 4.3);
    y += 4.3 + wrap.length * 3.6 + 3.5;
  }
  room(16);
  y += 2;
  font('bi', 8, C.muted);
  doc.text(doc.splitTextToSize('Valores de referencia de diseño. Validar con RETIE, la norma de iluminación de puestos de trabajo y el cálculo térmico antes de ejecutar. Los precios son de referencia (tienda del fabricante o Amazon EE. UU.) y no incluyen envío, importación ni instalación.', CW) as string[], M, y);

  footer();
  return doc;
}

/** Nombre del archivo: AVTaller-setup-oficina-2026-10-31.pdf */
export function reportName(s: AppState): string {
  const slug = PROFILE_NAMES[s.profile].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '-');
  return `AVTaller-setup-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`;
}
