import { itemProduct, product } from '../data/catalog';
import { collides, footprint, hostOf, inside, outline } from './layout';
import { wallConflicts } from './coexist';
import { deg, onWall, overlap, toWorld, wallFrame } from './geometry';
import { computeRig, ANTHRO, deskHeightRange, ERGO, panelSize, panelSpan, type Rig } from './rig';
import { midRt, reverbBands } from './acoustics';
import { workLux } from './lighting';
import { n0, n1 } from './format';
import { coverBox, itemPrice, panelBox, wallBox } from './walls';
import { COVERS } from '../data/covers';
import type { AppState, Metrics, Product, Rule, Status } from './types';

/**
 * Constantes de diseño. Son valores de referencia y deben validarse con norma
 * (RETIE, iluminación de puestos de trabajo, cálculo térmico) antes de usarse con clientes.
 */
export const K = {
  /** Luz natural difusa que entra por m² de vidrio (lm), valor de diseño para un día nublado claro. */
  dayLmM2: 1500,
  /** Ventana dentro de este ángulo frente a la vista: contraluz; a la espalda: reflejos en la pantalla (°). */
  winGlareDeg: 40,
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
  minFreeOk: 0.45,
  minFreeWarn: 0.3,
  /** Paso libre detrás de la silla (m). */
  chairClear: 0.9,
  upsMargin: 1.25,
  rtTarget: { office: 0.4, studio: 0.4, moody: 0.4, creator: 0.4, gamer: 0.5, sim: 0.6 },
  /** Si los graves (125 Hz) reverberan más que esto × el medio, se recomiendan trampas de graves. */
  bassRatio: 1.5,
  lux: { sim: [100, 300], gamer: [300, 750], office: [300, 750], studio: [300, 750], moody: [300, 750], creator: [300, 750] } as Record<string, [number, number]>,
  /** La fila guía del teclado debe quedar entre 6 cm bajo y 2 cm sobre el codo; hasta 5 cm sobre es advertencia. */
  kbBelowElbow: 0.06,
  kbAboveOk: 0.02,
  kbAboveWarn: 0.05,
  /** Iluminancia objetivo de trabajo en pantalla (lux) al regular la luz de tarea. */
  luxGoal: 500,
  /** Distancia recomendada del teclado al borde del escritorio (m). */
  kbEdgeMin: 0.05,
  kbEdgeMax: 0.2,
  /** Margen de carga en repisas de monitor. */
  riserUse: 0.8,
};

export const screenWidth = (d: Product) => panelSize(d).w;

/** FOV de referencia a una distancia fija (grados). */
export function fovDeg(d: Product, eye = 0.65): { total: number; perScreen: number } {
  const one = (panelSpan(d, eye) * 180) / Math.PI;
  return { total: one * (d.n ?? 1), perScreen: one };
}

export const reverb = (s: AppState) => midRt(reverbBands(s));

interface Entry { it: AppState['items'][number]; d: Product }

const cm = (m: number) => Math.round(m * 100);

export function analyze(s: AppState): { rules: Rule[]; m: Metrics; rig: Rig | null } {
  const R = s.room;
  const area = R.w * R.l;
  const out: Rule[] = [];
  const add = (key: string, a: string, status: Status, title: string, value: string, detail: string) =>
    out.push({ key, area: a, status, title, value, detail });

  const its: Entry[] = s.items.map((it) => ({ it, d: itemProduct(it) }));
  const of = (k: Product['kind']) => its.filter((o) => o.d.kind === k);
  const host = hostOf(s);
  const hd = host ? itemProduct(host) : null;
  const rig = computeRig(s);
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
    .reduce((t, o) => t + (o.d.dims ? o.d.dims[0] * o.d.dims[1] : 0), 0);
  const free = 1 - occ / area;
  if (outs.length) add('space-out', 'Espacio', 'bad', 'Objetos fuera del cuarto', String(outs.length), outs.map((o) => o.d.name).join(', ') + ' se sale del área. Muévelo o amplía el cuarto.');
  if (hits.length) add('space-hit', 'Espacio', 'warn', 'Objetos que se cruzan', String(hits.length), 'Separa ' + hits.map((o) => o.d.name).join(', ') + '.');
  add('space-free', 'Espacio', free >= K.minFreeOk ? 'ok' : free >= K.minFreeWarn ? 'warn' : 'bad', 'Área libre para circular', Math.round(free * 100) + ' %',
    free >= K.minFreeOk ? 'Hay espacio de circulación cómodo.' : 'Recomendado al menos 45 % del piso libre.');
  if (host && hd?.kind === 'desk') {
    // Paso libre detrás de la silla: desde el borde frontal del escritorio hasta el muro u obstáculo.
    const D = hd.dims ?? [1, 1, 1];
    const c = toWorld(host, 0, D[1] / 2);
    const f = toWorld(host, 0, D[1] / 2 + 1);
    const dir = { x: f.x - c.x, z: f.z - c.z };
    const tW = [
      dir.x > 1e-6 ? (R.w / 2 - c.x) / dir.x : Infinity, dir.x < -1e-6 ? (-R.w / 2 - c.x) / dir.x : Infinity,
      dir.z > 1e-6 ? (R.l / 2 - c.z) / dir.z : Infinity, dir.z < -1e-6 ? (-R.l / 2 - c.z) / dir.z : Infinity,
    ];
    let t = Math.min(...tW);
    for (const o of its) {
      if (o.it === host || o.d.mount !== 'floor' || ['rug', 'chair', 'tower', 'ups'].includes(o.d.kind)) continue;
      // Muestra el rayo cada 2 cm contra la huella del obstáculo.
      const poly = outline(o.it);
      for (let k = 0.02; k < t; k += 0.02) {
        const p = { x: c.x + dir.x * k, z: c.z + dir.z * k };
        if (pointIn(poly, p)) { t = k; break; }
      }
    }
    add('space-chair', 'Espacio', t >= K.chairClear ? 'ok' : t >= 0.7 ? 'warn' : 'bad', 'Paso detrás de la silla', cm(t) + ' cm',
      t >= K.chairClear ? 'Espacio suficiente para retirar la silla y circular.' : `Se recomiendan ${cm(K.chairClear)} cm desde el borde del escritorio.`);
  }

  // Objetos de pared tapados por otro panel o por un mueble recostado contra el muro.
  const wallHits = its.filter((o) => o.d.mount === 'wall' && wallConflicts(s, o.it, outline).length);
  if (wallHits.length) {
    const o = wallHits[0];
    const by = wallConflicts(s, o.it, outline).map((x) => product(x.id).name).join(', ');
    add('wall-hit', 'Espacio', 'warn', 'Panel tapado en el muro', String(wallHits.length),
      `${o.d.name} queda detrás o encima de ${by}. Córrelo a lo largo del muro, recórtalo o cámbialo de muro.`);
  }
  if (rig?.spkClash.length) {
    const sides = rig.spkClash.map((s) => (s < 0 ? 'izquierdo' : 'derecho')).join(' y ');
    add('spk-clash', 'Escritorio', 'warn', 'Parlante cruzado con la pantalla', String(rig.spkClash.length),
      `El parlante ${sides} atraviesa una pantalla. Muévelo hacia afuera o súbelo a un soporte que quede bajo el panel.`);
  }
  if (rig?.clashes.length) {
    const [a, b] = rig.clashes[0];
    add('desk-clash', 'Escritorio', 'warn', 'Objetos encimados en el escritorio', String(rig.clashes.length),
      `${a} quedó encima de ${b}. Muévelo con el manipulador o vuelve a su posición ergonómica.`);
  }
  const bumped = rig?.acc.filter((a) => a.bumped) ?? [];
  if (bumped.length)
    add('desk-bumped', 'Escritorio', 'info', 'Accesorios reacomodados', String(bumped.length),
      `${bumped.map((a) => a.d.name).join(', ')} no cabía en su lugar ergonómico y se corrió al espacio libre más cercano.`);

  // Puertas y ventanas
  const opens = its.filter((o) => o.d.kind === 'opening');
  if (rig && opens.length) {
    // Dirección de la vista: del ojo hacia la pantalla central (o hacia adelante del escritorio).
    const eyeW = toWorld(rig.host, rig.eye.x, rig.eye.z);
    const ahead = toWorld(rig.host, rig.eye.x, rig.eye.z - 1);
    const vx = ahead.x - eyeW.x, vz = ahead.z - eyeW.z;
    const wins = opens.filter((o) => o.d.style !== 'door' || o.it.id === 'op-puerta-v');
    for (const o of wins) {
      const fr = wallFrame(R, o.it.wall ?? 'back');
      const c = onWall(fr, o.it.w ?? 0);
      const wx = c.x - eyeW.x, wz = c.z - eyeW.z;
      const ang = deg(Math.acos(Math.max(-1, Math.min(1, (wx * vx + wz * vz) / (Math.hypot(wx, wz) * Math.hypot(vx, vz) || 1)))));
      const name = o.d.name.split(' ')[0];
      // Con cortina o persiana casi cerrada y poco translúcida, el contraluz o el reflejo quedan controlados.
      const cb = coverBox(s, o.it);
      if (cb && cb.light < 0.35 && (ang < K.winGlareDeg || ang > 180 - K.winGlareDeg)) add('win-glare', 'Iluminación', 'ok', 'Ventana controlada', `${Math.round(ang)}°`, `${name}: la ${COVERS[o.it.cover!].name.toLowerCase()} controla el contraluz o los reflejos en la pantalla.`);
      else if (ang < K.winGlareDeg) add('win-glare', 'Iluminación', 'warn', 'Ventana detrás de la pantalla', `${Math.round(ang)}°`, `${name}: mirar la pantalla contra la luz cansa la vista. Lo ideal es la ventana a un costado (90°) o una cortina traslúcida.`);
      else if (ang > 180 - K.winGlareDeg) add('win-glare', 'Iluminación', 'warn', 'Ventana a la espalda', `${Math.round(ang)}°`, `${name}: la luz se refleja en la pantalla. Gira el escritorio para que la ventana quede de lado o usa una cortina.`);
      else add('win-glare', 'Iluminación', 'ok', 'Luz natural de lado', `${Math.round(ang)}°`, `${name}: la ventana queda a un costado de la vista, sin contraluz ni reflejos.`);
    }
  }
  for (const o of opens.filter((x) => x.d.style === 'door' || x.d.style === 'french')) {
    // Barrido de la hoja: un cuadrado del ancho de la puerta hacia adentro del cuarto.
    const fr = wallFrame(R, o.it.wall ?? 'back');
    const b = wallBox(s, o.it);
    const w = o.it.w ?? 0;
    const pts = [onWall(fr, w - b.pw / 2, 0.02), onWall(fr, w + b.pw / 2, 0.02), onWall(fr, w + b.pw / 2, b.pw * (o.d.style === 'french' ? 0.5 : 1)), onWall(fr, w - b.pw / 2, b.pw * (o.d.style === 'french' ? 0.5 : 1))];
    const blocked = its.filter((x) => x.d.mount === 'floor' && x.d.kind !== 'rug' && overlap(pts, outline(x.it), 0.005));
    if (blocked.length) add('door-swing', 'Espacio', 'warn', 'Puerta bloqueada', String(blocked.length), `${blocked.map((x) => x.d.name).join(', ')} queda en el barrido de ${o.d.name.split(' ').slice(0, 2).join(' ').toLowerCase()}. Deja libre el ancho de la hoja frente a la puerta.`);
  }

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

  // Ergonomía con la geometría real (estatura del usuario)
  if (rig?.isDesk && hd) {
    const S = s.stature / 100;
    // En un escritorio elevable la meta descuenta el alto del teclado: la fila guía va a la altura del codo.
    // De pie, la meta es el codo de pie; sentado, el codo sentado. Con teclado, la fila guía va al codo.
    const kbOff = rig.kbHomeY != null ? rig.kbHomeY - rig.top : 0;
    const ideal = rig.standing ? ANTHRO.elbowStanding * S - kbOff : hd.lift && rig.kbHomeY != null ? rig.idealDesk - kbOff : rig.idealDesk;
    const dTop = rig.top - ideal;
    const hRange = deskHeightRange(hd);
    const manualH = rig.host.deskH != null && !!hRange;
    add('ergo-desk', 'Ergonomía', Math.abs(dTop) <= ERGO.deskTol ? 'ok' : 'warn', rig.standing ? 'Altura del tablero (de pie)' : 'Altura del tablero', `${cm(rig.top)} cm (ideal ${cm(ideal)})`,
      Math.abs(dTop) <= ERGO.deskTol ? `Codos a 90° ${rig.standing ? 'de pie' : 'sentado'} para una estatura de ${s.stature} cm.`
        : manualH && (dTop > 0 ? ideal >= (hRange?.[0] ?? 9) : ideal <= (hRange?.[1] ?? 0))
          ? `El tablero queda ${cm(Math.abs(dTop))} cm ${dTop > 0 ? 'alto' : 'bajo'}: ${dTop > 0 ? 'bájalo' : 'súbelo'} a ${cm(ideal)} cm.`
          : dTop > 0 ? (hd.lift ? `El escritorio no baja de ${cm(rig.top)} cm, ${cm(dTop)} cm sobre lo ideal: sube la silla y usa reposapiés.` : `El tablero queda ${cm(dTop)} cm alto: sube la silla y usa reposapiés, o elige un escritorio elevable.`)
            : `El tablero queda ${cm(-dTop)} cm bajo para esta estatura.`);
    if (hd.lift && hd.hMax != null) {
      const stand = ANTHRO.elbowStanding * S;
      add('ergo-stand', 'Ergonomía', hd.hMax >= stand - 0.02 ? 'ok' : 'warn', 'Trabajo de pie', `máx. ${cm(hd.hMax)} cm`,
        hd.hMax >= stand - 0.02 ? `Alcanza la altura de pie ideal (${cm(stand)} cm).` : `De pie se necesitan ${cm(stand)} cm; el escritorio no llega.`);
    }
    const chairs = of('chair');
    if (!chairs.length) add('ergo-chair', 'Ergonomía', 'warn', 'Falta silla', '', 'Agrega una silla para validar la altura de trabajo.');
    else {
      const ch = chairs[0].d;
      const need = rig.seatH;
      const inRange = ch.seatMin == null || ch.seatMax == null || (need >= ch.seatMin - 0.005 && need <= ch.seatMax + 0.005);
      add('ergo-seat', 'Ergonomía', inRange ? 'ok' : 'warn', 'Altura del asiento', `${cm(need)} cm`,
        inRange ? `${ch.brand} se ajusta a la altura requerida.` : `${ch.brand} va de ${cm(ch.seatMin ?? 0)} a ${cm(ch.seatMax ?? 0)} cm; no alcanza ${cm(need)} cm.`);
      if ((['office', 'studio', 'moody', 'creator'].includes(s.profile)) && ch.tier !== 'Premium')
        add('ergo-chair', 'Ergonomía', 'warn', 'Silla para jornadas largas', ch.brand, 'Para oficina de jornada completa conviene una silla con más ajustes.');
    }
    if (rig.panels.length) {
      const dv = rig.topVsEye;
      const ok = dv <= 0.005 && dv >= -(ERGO.topTol + 0.01);
      add('ergo-monitor', 'Ergonomía', ok ? 'ok' : 'warn', 'Borde superior de pantalla', dv <= 0 ? `${cm(-dv)} cm bajo el ojo` : `${cm(dv)} cm sobre el ojo`,
        ok ? 'A la altura de los ojos o un poco abajo.' : rig.hasArm ? 'Ajusta el brazo para bajar o subir la pantalla.'
          : 'La base no alcanza la altura correcta. Considera un brazo VESA.');
      const wide = rig.panels.some((p) => (p.d.diag ?? 0) >= 34);
      const max = wide ? 0.9 : ERGO.viewMax;
      const okD = rig.dist >= ERGO.viewMin && rig.dist <= max;
      add('ergo-dist', 'Ergonomía', okD ? 'ok' : 'warn', 'Distancia a la pantalla', cm(rig.dist) + ' cm',
        okD ? 'Dentro del rango de lectura cómoda.' : rig.dist < ERGO.viewMin ? 'Muy cerca: el escritorio es poco profundo para esta pantalla. Usa un brazo o un tablero más profundo.' : 'Muy lejos para leer con comodidad.');
    }
  }

  // Accesorios sobre el escritorio
  if (rig?.isDesk && hd) {
    if (rig.kbHomeY != null) {
      const dk = rig.kbHomeY - rig.elbowY;
      const ok = dk >= -K.kbBelowElbow && dk <= K.kbAboveOk;
      const st: Status = ok ? 'ok' : dk > 0 && dk <= K.kbAboveWarn ? 'warn' : dk > 0 ? 'bad' : 'warn';
      add('ergo-kb', 'Ergonomía', st, 'Teclado a la altura del codo', dk >= 0 ? `${cm(dk)} cm sobre el codo` : `${cm(-dk)} cm bajo el codo`,
        ok ? 'Antebrazos horizontales y hombros relajados.'
          : dk > 0 ? `La fila guía queda ${cm(dk)} cm alta: baja el escritorio, sube la silla o usa un teclado más delgado.`
            : 'El teclado queda bajo; sube el escritorio o baja la silla.');
    }
    // Teclado movido a mano: debe quedar espacio para apoyar las muñecas, sin alejarse del borde.
    const kbA = rig.acc.find((a) => a.d.kind === 'keyboard');
    if (kbA?.manual) {
      const D = hd.dims ?? [1, 1, 1];
      const gap = D[1] / 2 - (kbA.z + kbA.dp / 2);
      const ok = gap >= K.kbEdgeMin && gap <= K.kbEdgeMax;
      add('kb-edge', 'Ergonomía', ok ? 'ok' : 'warn', 'Teclado respecto al borde', cm(gap) + ' cm',
        ok ? 'Espacio para apoyar las muñecas sin estirar los brazos.'
          : gap < K.kbEdgeMin ? `Muy al borde: deja entre ${cm(K.kbEdgeMin)} y ${cm(K.kbEdgeMax)} cm para las muñecas.`
            : `Muy adentro: los brazos quedan estirados; acércalo a ${cm(K.kbEdgeMax)} cm del borde o menos.`);
    }
    const mat = rig.acc.find((a) => a.d.kind === 'deskmat');
    if (mat?.d.dims) {
      const D = hd.dims ?? [1, 1, 1];
      const [mw, md] = mat.d.dims;
      const fits = mw <= D[0] - 0.02 && md <= D[1] - 0.02;
      add('mat-fit', 'Escritorio', fits ? 'ok' : 'warn', 'Tapete de escritorio', `${cm(mw)} × ${cm(md)} cm`,
        fits ? `Cabe en el tablero de ${cm(D[0])} × ${cm(D[1])} cm.` : `No cabe en el tablero de ${cm(D[0])} × ${cm(D[1])} cm; elige una talla menor.`);
    }
    const riser = rig.acc.find((a) => a.d.kind === 'riser');
    if (riser && screens && !rig.hasArm) {
      const kg = mons.reduce((t, m) => t + (m.d.kg ?? 0) * (m.d.n ?? 1), 0);
      const cap = riser.d.load ?? 0;
      add('riser-load', 'Carga', kg <= cap * K.riserUse ? 'ok' : kg <= cap ? 'warn' : 'bad', 'Carga sobre la repisa', `${n1(kg)} / ${cap} kg`,
        kg <= cap * K.riserUse ? 'La repisa soporta las pantallas con margen.' : 'Las pantallas superan la carga recomendada de la repisa.');
    }
  }

  // Simracing
  if (rig && !rig.isDesk && rig.panels.length) {
    const fov = rig.fov;
    const triple = rig.panels.length === 3;
    const perScreen = triple ? (rig.panels[0].span * 180) / Math.PI : fov;
    const sideAngle = triple ? Math.round((Math.abs(rig.panels[0].yaw) * 180) / Math.PI) : 0;
    add('sim-fov', 'Simracing', fov >= 90 ? 'ok' : 'warn', 'Campo de visión (FOV)', Math.round(fov) + '°',
      `${fov >= 90 ? 'Buena inmersión.' : 'Inmersión limitada; considera ultrawide o triple.'} Ojo a ${cm(rig.dist)} cm de la pantalla central. ` +
      (triple ? `Configura ${Math.round(perScreen)}° por pantalla y gira las laterales ${sideAngle}°.` : `Configura ${Math.round(fov)}° horizontales en el simulador.`));
    const cy = rig.panels[0].y;
    const dEye = cy - rig.eye.y;
    add('sim-height', 'Simracing', Math.abs(dEye) <= 0.08 ? 'ok' : 'warn', 'Altura de la pantalla', `centro ${cm(cy)} cm`,
      `El ojo queda a ${cm(rig.eye.y)} cm del piso para ${s.stature} cm de estatura; el centro de la pantalla debe estar a su altura o un poco abajo.`);
  }

  // Audio
  if (rig?.speakers.length) {
    const a = rig.speakers[0].angle;
    add('audio-stereo', 'Audio', a >= 25 && a <= 35 ? 'ok' : 'info', 'Triángulo estéreo', `±${Math.round(a)}°`,
      a >= 25 && a <= 35 ? 'Parlantes a ±30° del oyente.' : 'Lo ideal es ±30°; el ancho de las pantallas o del escritorio lo impide.');
    const spk = of('speaker')[0].d;
    if (spk.wallGap && host) {
      const back = Math.min(...rig.speakers.map((p) => toWorld(host, p.x, p.z - (spk.spk?.[1] ?? 0.15) / 2).z)) + R.l / 2;
      add('audio-wall', 'Audio', back >= spk.wallGap ? 'ok' : 'warn', 'Separación del muro', cm(back) + ' cm',
        back >= spk.wallGap ? 'Distancia suficiente para graves limpios.' : `${spk.brand} recomienda al menos ${cm(spk.wallGap)} cm del muro.`);
    }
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

  // Acústica por bandas
  const bands = reverbBands(s);
  const rt = midRt(bands);
  const tgt = K.rtTarget[s.profile];
  const use = ['office', 'studio', 'moody', 'creator'].includes(s.profile) ? 'llamadas y grabación' : s.profile === 'gamer' ? 'juego y streaming' : 'simracing';
  add('rt60', 'Acústica', rt <= tgt ? 'ok' : rt <= tgt * 1.6 ? 'warn' : 'bad', 'Reverberación (RT60)', n1(rt) + ' s',
    `${rt <= tgt ? 'Adecuada para' : 'Alta para'} ${use} (meta ≤ ${n1(tgt)} s a 500–1000 Hz).${rt > tgt ? ' Agrega paneles o un tapete.' : ''}`);
  if (bands[0] > rt * K.bassRatio && bands[0] > tgt)
    add('rt-bass', 'Acústica', 'info', 'Graves con mucha cola', `${n1(bands[0])} s a 125 Hz`, 'Los graves reverberan más que la voz. Considera trampas de graves en las esquinas.');

  // Iluminación con geometría de luminarias
  const L = workLux(s, rig);
  const [lo, hi] = K.lux[s.profile];
  // La luz de tarea (barra o lámpara) es regulable: si el exceso viene de ella, basta con bajarla.
  const base = L.total - L.task;
  const dimmable = L.total > hi && L.task > 0 && base < K.luxGoal;
  const dimPct = dimmable ? Math.max(10, Math.round(((K.luxGoal - base) / L.task) * 100)) : 100;
  add('lux', 'Iluminación', (L.total >= lo && L.total <= hi) || dimmable ? 'ok' : 'warn', 'Luz en el plano de trabajo', n0(L.total) + ' lux',
    (L.total < lo ? `Poca luz (meta ${lo}–${s.profile === 'sim' ? 300 : 500} lux). Agrega luz de tarea o cenital.`
      : dimmable ? `A plena potencia sobra luz; regula la luz de tarea al ${dimPct} % para unos ${K.luxGoal} lux.`
        : L.total > hi ? 'Exceso de luz; riesgo de deslumbramiento.' : 'Dentro del rango recomendado.') +
    ` Directa ${n0(L.direct)}, reflejada ${n0(L.indirect)}${L.task ? `, tarea ${n0(L.task)}` : ''} lux.`);
  if (screens && !L.task && s.profile !== 'sim')
    add('lux-task', 'Iluminación', 'info', 'Sin luz de tarea', '', 'Una barra de monitor ilumina el escritorio sin reflejarse en la pantalla.');

  return {
    rules: out,
    rig,
    m: { watts, heat, cap, rt, rtTarget: tgt, rtBands: bands, lux: L.total, fov: rig && !rig.isDesk && rig.panels.length ? rig.fov : undefined, free, viewDist: rig?.panels.length ? rig.dist : undefined },
  };
}

function pointIn(poly: { x: number; z: number }[], p: { x: number; z: number }): boolean {
  let inside_ = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside_ = !inside_;
  }
  return inside_;
}

/** Línea de presupuesto: producto, objeto colocado y precio real (un panel recortado cuesta según su área). */
export interface BudgetLine { it: AppState['items'][number]; d: Product; price: number; est: boolean; note?: string }

export function budget(s: AppState) {
  const lines: BudgetLine[] = s.items.map((it) => {
    const d = product(it.id);
    const price = itemPrice(s, it);
    const box = d.kind === 'panel' && d.area ? panelBox(s, it) : null;
    const sz = d.custom ? itemProduct(it).dims : null;
    const cv = coverBox(s, it);
    const note = box ? `${cm(box.pw)} × ${cm(box.ph)} cm · ${n1(box.area)} m²` : sz ? `a medida ${cm(sz[0])} × ${cm(sz[1])} cm` : cv && it.cover ? `con ${COVERS[it.cover].name.toLowerCase()} de ${n1(cv.area)} m²` : undefined;
    return { it, d, price, est: !!d.est, note };
  });
  const total = lines.reduce((t, l) => t + l.price, 0);
  const avt = lines.filter((l) => l.d.brand === 'AV Taller').reduce((t, l) => t + l.price, 0);
  return { lines, total, avt, avtShare: total ? avt / total : 0 };
}

export { footprint };
