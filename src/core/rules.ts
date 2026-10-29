import { product } from '../data/catalog';
import { collides, footprint, hostOf, inside } from './layout';
import { n0, n1 } from './format';
import type { AppState, Metrics, Product, Rule, Status } from './types';

/**
 * Constantes de diseño. Son valores de referencia y deben validarse con norma
 * (RETIE, iluminación de puestos de trabajo, cálculo térmico) antes de usarse con clientes.
 */
export const K = {
  /** Circuito de 15 A a 120 V. */
  circuitW: 1440,
  /** Uso continuo recomendado: 80 % del circuito. */
  circuitUse: 0.8,
  wToBtu: 3.412,
  personBtu: 400,
  /** Ganancia por envolvente por m² de piso (clima templado). */
  envelopeBtuM2: 95,
  /** Calor sin aire a partir del cual se recomienda climatizar. */
  heatNoAc: 4000,
  /** Distancia ojo-pantalla en cockpit (m). */
  cockpitEye: 0.65,
  minFreeOk: 0.45,
  minFreeWarn: 0.3,
  upsMargin: 1.25,
  sabine: 0.161,
  alpha: { floor: 0.05, ceiling: 0.05, wall: 0.03, chair: 0.5, cockpit: 0.6, shelf: 0.8, library: 2.2, rug: 0.15 },
  rtTarget: { office: 0.4, gamer: 0.5, sim: 0.6 },
  /** Fracción del flujo que llega al plano de trabajo (utilización × mantenimiento). */
  lumenFactor: 0.4,
  ledFactor: 0.3,
  lux: { sim: [100, 300], gamer: [300, 750], office: [300, 750] } as Record<string, [number, number]>,
};

interface Entry { it: AppState['items'][number]; d: Product }

export function screenWidth(d: Product): number {
  const ar = d.ar ?? 16 / 9;
  return ((d.diag ?? 27) * 0.0254 * ar) / Math.sqrt(1 + ar * ar);
}

/** FOV horizontal en grados; para triple pantalla asume laterales orientadas hacia el ojo. */
export function fovDeg(d: Product, eye = K.cockpitEye): { total: number; perScreen: number } {
  const one = (2 * Math.atan(screenWidth(d) / 2 / eye) * 180) / Math.PI;
  return { total: (d.n ?? 1) === 3 ? Math.min(3 * one, 200) : one, perScreen: one };
}

/** Tiempo de reverberación por Sabine. */
export function reverb(s: AppState): number {
  const R = s.room;
  const area = R.w * R.l;
  const V = area * R.h;
  const a = K.alpha;
  let A = area * a.floor + area * a.ceiling + 2 * (R.w + R.l) * R.h * a.wall;
  for (const it of s.items) {
    const d = product(it.id);
    if (d.kind === 'chair') A += a.chair;
    if (d.kind === 'cockpit') A += a.cockpit;
    if (d.kind === 'shelf') A += d.style === 'lib' ? a.library : a.shelf;
    if (d.kind === 'panel') A += (d.area ?? 0) * (d.nrc ?? 0);
    if (d.kind === 'rug') A += (d.area ?? 0) * a.rug;
  }
  return (K.sabine * V) / A;
}

export function analyze(s: AppState): { rules: Rule[]; m: Metrics } {
  const R = s.room;
  const area = R.w * R.l;
  const out: Rule[] = [];
  const add = (key: string, area_: string, status: Status, title: string, value: string, detail: string) =>
    out.push({ key, area: area_, status, title, value, detail });

  const its: Entry[] = s.items.map((it) => ({ it, d: product(it.id) }));
  const of = (k: Product['kind']) => its.filter((o) => o.d.kind === k);
  const host = hostOf(s);
  const hd = host ? product(host.id) : null;
  const mons = of('monitor');
  const screens = mons.reduce((t, m) => t + (m.d.n ?? 1), 0);
  const watts = its.reduce((t, o) => t + (o.d.W ?? 0) * (o.d.n ?? 1), 0);
  const acs = its.filter((o) => o.d.btu);
  const acW = acs.reduce((t, o) => t + (o.d.W ?? 0), 0);
  const cap = acs.reduce((t, o) => t + (o.d.btu ?? 0), 0);
  const heat = (watts - acW) * K.wToBtu + K.personBtu + area * K.envelopeBtuM2;

  // Espacio
  const outs = its.filter((o) => o.d.mount === 'floor' && !inside(s, o.it));
  const hits = its.filter((o) => collides(s, o.it));
  const occ = its
    .filter((o) => o.d.mount === 'floor' && o.d.kind !== 'rug')
    .reduce((t, o) => { const f = footprint(o.it); return t + 4 * f.hw * f.hd; }, 0);
  const free = 1 - occ / area;
  if (outs.length) add('space-out', 'Espacio', 'bad', 'Objetos fuera del cuarto', String(outs.length), outs.map((o) => o.d.name).join(', ') + ' se sale del área. Muévelo o amplía el cuarto.');
  if (hits.length) add('space-hit', 'Espacio', 'warn', 'Objetos que se cruzan', String(hits.length), 'Separa ' + hits.map((o) => o.d.name).join(', ') + '.');
  add('space-free', 'Espacio', free >= K.minFreeOk ? 'ok' : free >= K.minFreeWarn ? 'warn' : 'bad', 'Área libre para circular', Math.round(free * 100) + ' %',
    free >= K.minFreeOk ? 'Hay espacio de circulación cómodo.' : 'Recomendado al menos 45 % libre y 90 cm detrás de la silla.');

  // Carga
  if (host && hd) {
    const kg = its.filter((o) => o.d.mount === 'desk').reduce((t, o) => t + (o.d.kg ?? 0) * (o.d.n ?? 1), 0);
    if (hd.kind === 'desk') {
      const load = hd.load ?? 0;
      add('load-desk', 'Carga', kg <= load * 0.8 ? 'ok' : kg <= load ? 'warn' : 'bad', 'Peso sobre el escritorio', n1(kg) + ' / ' + load + ' kg',
        kg <= load * 0.8 ? 'Dentro de la capacidad con margen.' : kg <= load ? 'Cerca del límite del escritorio.' : 'Supera la carga del escritorio. Cambia a uno de mayor capacidad.');
    } else if (screens && !hd.stand) {
      add('load-stand', 'Carga', 'warn', 'Cockpit sin soporte de pantalla', screens + ' pant.', `${hd.brand} ${hd.name} no trae soporte. Agrega un soporte de piso para las pantallas.`);
    }
  } else if (its.some((o) => o.d.mount === 'desk')) {
    add('load-nohost', 'Carga', 'bad', 'Equipos sin escritorio', '', 'Hay pantallas o accesorios sin dónde apoyarse. Agrega un escritorio o un cockpit.');
  }

  // Montaje
  const arms = of('arm');
  if (arms.length && screens) {
    const nA = arms.reduce((t, o) => t + (o.d.arms ?? 1), 0);
    const mn = Math.max(...arms.map((o) => o.d.min ?? 0));
    const mx = Math.min(...arms.map((o) => o.d.max ?? 99));
    const bad = mons.filter((m) => (m.d.kg ?? 0) < mn || (m.d.kg ?? 0) > mx || !arms.every((a) => (a.d.vesas ?? []).includes(m.d.vesa ?? 0)));
    if (bad.length) add('arm-range', 'Montaje', 'bad', 'Pantalla fuera del rango del brazo', (bad[0].d.kg ?? 0) + ' kg', bad.map((b) => b.d.name).join(', ') + ` no está entre ${mn} y ${mx} kg o no coincide el VESA.`);
    else add('arm-range', 'Montaje', 'ok', 'Peso y VESA compatibles', `${mn}–${mx} kg`, 'Todas las pantallas están dentro del rango del brazo.');
    if (nA < screens) add('arm-count', 'Montaje', 'warn', 'Faltan brazos', `${nA} / ${screens}`, `${screens} pantallas y ${nA} brazos. Agrega otro brazo o usa la base de la pantalla.`);
  }

  // Ergonomía
  if (hd?.kind === 'desk') {
    if (screens && !arms.length && s.profile !== 'sim')
      add('ergo-height', 'Ergonomía', 'warn', 'Altura de pantalla fija', '', 'Sin brazo la pantalla no se ajusta a la línea de los ojos. Considera un brazo VESA.');
    const chairs = of('chair');
    if (!chairs.length) add('ergo-chair', 'Ergonomía', 'warn', 'Falta silla', '', 'Agrega una silla para validar la altura de trabajo.');
    else {
      const ch = chairs[0].d;
      const good = ch.tier === 'Premium' || s.profile !== 'office';
      add('ergo-chair', 'Ergonomía', good ? 'ok' : 'warn', 'Silla para jornadas largas', ch.brand,
        ch.tier === 'Premium' ? 'Ajustes completos para trabajo de 8 horas.' : good ? 'Adecuada para sesiones de juego.' : 'Para oficina de jornada completa conviene una silla con más ajustes.');
    }
    if (s.profile === 'office' && !hd.lift) add('ergo-lift', 'Ergonomía', 'info', 'Escritorio de altura fija', '74 cm', 'Para alternar sentado y de pie usa un escritorio elevable.');
  }

  // Simracing
  let fov: number | undefined;
  if (hd?.kind === 'cockpit' && screens) {
    const m = mons[0].d;
    const f = fovDeg(m);
    fov = f.total;
    const triple = (m.n ?? 1) === 3;
    add('sim-fov', 'Simracing', fov >= 90 ? 'ok' : 'warn', 'Campo de visión (FOV)', Math.round(fov) + '°',
      (fov >= 90 ? 'Buena inmersión. ' : 'Inmersión limitada; considera ultrawide o triple. ') +
      `Configura ${Math.round(triple ? f.perScreen : fov)}° ${triple ? 'por pantalla ' : ''}en el simulador con el ojo a 65 cm.`);
  }

  // Eléctrica
  const lim = K.circuitW;
  add('elec-circuit', 'Eléctrica', watts <= lim * K.circuitUse ? 'ok' : acW && watts > lim ? 'bad' : 'warn', 'Consumo del circuito', n0(watts) + ' W',
    watts <= lim * K.circuitUse ? 'Por debajo del 80 % de un circuito de 15 A a 120 V (1.152 W).' : acW ? 'Lleva el aire acondicionado en un circuito dedicado.' : 'Cerca del límite del circuito; reparte las cargas.');
  const towers = of('tower');
  if (towers.length) {
    const ups = of('ups')[0];
    const prot = towers.reduce((t, o) => t + (o.d.W ?? 0), 0) + mons.reduce((t, m) => t + (m.d.W ?? 0) * (m.d.n ?? 1), 0);
    if (!ups) add('elec-ups', 'Eléctrica', 'warn', 'PC sin respaldo', n0(prot) + ' W', 'Agrega una UPS para proteger PC y pantallas de cortes y picos.');
    else {
      const ok = (ups.d.wcap ?? 0) >= prot * K.upsMargin;
      add('elec-ups', 'Eléctrica', ok ? 'ok' : 'warn', 'Capacidad de la UPS', `${n0(prot)} / ${ups.d.wcap} W`, ok ? 'Cubre PC y pantallas con 25 % de margen.' : 'La UPS queda justa; busca una de mayor capacidad.');
    }
  }

  // Térmica
  if (cap) add('heat', 'Térmica', cap >= heat ? 'ok' : 'warn', 'Calor vs. aire acondicionado', `${n0(heat)} / ${n0(cap)} BTU/h`,
    cap >= heat ? 'El aire cubre equipos, persona y envolvente.' : 'El aire queda corto para la carga estimada.');
  else add('heat', 'Térmica', heat > K.heatNoAc ? 'warn' : 'ok', 'Calor generado', n0(heat) + ' BTU/h',
    heat > K.heatNoAc ? 'Sin aire acondicionado el cuarto se calentará en sesiones largas.' : 'Carga baja; con ventilación natural basta.');

  // Acústica
  const rt = reverb(s);
  const tgt = K.rtTarget[s.profile];
  const use = s.profile === 'office' ? 'llamadas y grabación' : s.profile === 'gamer' ? 'juego y streaming' : 'simracing';
  add('rt60', 'Acústica', rt <= tgt ? 'ok' : rt <= tgt * 1.6 ? 'warn' : 'bad', 'Reverberación (RT60)', n1(rt) + ' s',
    `${rt <= tgt ? 'Adecuada para' : 'Alta para'} ${use} (meta ≤ ${n1(tgt)} s).${rt > tgt ? ' Agrega paneles o un tapete.' : ''}`);

  // Iluminación
  const amb = (its.reduce((t, o) => t + (o.d.lm ? o.d.lm * (o.d.kind === 'led' ? K.ledFactor : 1) : 0), 0) * K.lumenFactor) / area;
  const task = Math.max(0, ...of('lightbar').map((o) => o.d.lux ?? 0));
  const lux = amb + task;
  const [lo, hi] = K.lux[s.profile];
  add('lux', 'Iluminación', lux >= lo && lux <= hi ? 'ok' : 'warn', 'Luz en el plano de trabajo', n0(lux) + ' lux',
    lux < lo ? `Poca luz; agrega luz de tarea o cenital (meta ${lo}–${s.profile === 'sim' ? 300 : 500} lux).` : lux > hi ? 'Exceso de luz; riesgo de deslumbramiento.' : 'Dentro del rango recomendado.');
  if (screens && !task && s.profile !== 'sim')
    add('lux-task', 'Iluminación', 'info', 'Sin luz de tarea', '', 'Una barra de monitor ilumina el escritorio sin reflejarse en la pantalla.');

  return { rules: out, m: { watts, heat, cap, rt, rtTarget: tgt, lux, fov, free } };
}

export function budget(s: AppState) {
  const lines = s.items.map((i) => product(i.id));
  const total = lines.reduce((t, d) => t + d.price, 0);
  const avt = lines.filter((d) => d.brand === 'AV Taller').reduce((t, d) => t + d.price, 0);
  return { lines, total, avt, avtShare: total ? avt / total : 0 };
}
