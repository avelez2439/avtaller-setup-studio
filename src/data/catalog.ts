import type { FamKey, Product } from '../core/types';

export const FAMS: Record<FamKey, string> = {
  mob: 'Mobiliario', sil: 'Sillas', pan: 'Pantallas', sop: 'Soportes', aud: 'Audio', vid: 'Video',
  ilu: 'Iluminación', acu: 'Acústica', cli: 'Clima', ene: 'Energía', alm: 'Almacenamiento', aca: 'Acabados',
};

const AZ = 'https://www.asinsight.com/report/US/';

/**
 * Catálogo inicial del prototipo.
 * Precios en USD: referencia Amazon EE. UU. 2026 (campo `source`) o estimados (`est: true`).
 * Los productos AV Taller están por costear con el esquema de costeo de AV Taller.
 * Los datos técnicos son de ejemplo hasta validar cada ficha.
 */
export const CATALOG: Product[] = [
  // Mobiliario
  { id: 'desk-avt', fam: 'mob', kind: 'desk', name: 'Escritorio en roble macizo 160 cm', brand: 'AV Taller', tier: 'AV Taller', price: 1450, est: true, mount: 'floor', dims: [1.6, 0.75, 0.74], kg: 42, load: 120, spec: 'Carga 120 kg · pasacables integrado' },
  { id: 'desk-ergear', fam: 'mob', kind: 'desk', name: 'Escritorio elevable 140 cm', brand: 'ErGear', tier: 'Entrada', price: 99.99, mount: 'floor', dims: [1.4, 0.6, 0.74], kg: 28, load: 60, lift: true, spec: 'Altura variable · carga 60 kg', source: AZ + 'sit-to-stand-desk' },
  { id: 'desk-uplift', fam: 'mob', kind: 'desk', name: 'Escritorio elevable V3 160 cm', brand: 'UPLIFT', tier: 'Premium', price: 718, mount: 'floor', dims: [1.6, 0.76, 0.74], kg: 45, load: 160, lift: true, spec: 'Altura variable · carga 160 kg', source: 'https://ocdevel.com/ergo/desks' },
  { id: 'cock-avt', fam: 'mob', kind: 'cockpit', name: 'Cockpit en roble y aluminio', brand: 'AV Taller', tier: 'AV Taller', price: 1990, est: true, mount: 'floor', dims: [0.66, 1.45, 1.0], kg: 55, stand: true, torque: 25, spec: 'Perfil 40/80 · soporte de pantalla integrado' },
  { id: 'cock-ares', fam: 'mob', kind: 'cockpit', name: 'Cockpit con soporte de monitor', brand: 'ARES WING', tier: 'Media', price: 339.99, mount: 'floor', dims: [0.6, 1.4, 1.0], kg: 32, stand: true, torque: 15, spec: 'Incluye asiento y soporte de monitor', source: AZ + 'playseat-challenge' },
  { id: 'cock-nlr', fam: 'mob', kind: 'cockpit', name: 'GT Lite plegable', brand: 'Next Level Racing', tier: 'Entrada', price: 199.99, mount: 'floor', dims: [0.6, 1.3, 0.95], kg: 15, stand: false, torque: 8, spec: 'Plegable · sin soporte de monitor', source: AZ + 'playseat-challenge' },
  { id: 'cock-play', fam: 'mob', kind: 'cockpit', name: 'Challenge', brand: 'Playseat', tier: 'Entrada', price: 179, mount: 'floor', dims: [0.55, 1.25, 0.95], kg: 10, stand: false, torque: 6, spec: 'Plegable · sin soporte de monitor', source: AZ + 'playseat-challenge' },
  // Sillas
  { id: 'ch-bestoffice', fam: 'sil', kind: 'chair', name: 'Silla ergonómica básica', brand: 'BestOffice', tier: 'Entrada', price: 38.98, mount: 'floor', dims: [0.6, 0.6, 1.0], kg: 9, spec: 'Malla · altura ajustable', source: AZ + 'best-office-chair' },
  { id: 'ch-marsail', fam: 'sil', kind: 'chair', name: 'Silla ergonómica con soporte lumbar', brand: 'Marsail', tier: 'Entrada', price: 118.94, mount: 'floor', dims: [0.65, 0.65, 1.2], kg: 14, spec: 'Lumbar ajustable · cabecero', source: AZ + 'best-office-chair' },
  { id: 'ch-aeron', fam: 'sil', kind: 'chair', name: 'Aeron', brand: 'Herman Miller', tier: 'Premium', price: 1800, est: true, mount: 'floor', dims: [0.68, 0.66, 1.05], kg: 20, spec: 'Malla Pellicle · 12 años de garantía' },
  { id: 'ch-gesture', fam: 'sil', kind: 'chair', name: 'Gesture', brand: 'Steelcase', tier: 'Premium', price: 1500, est: true, mount: 'floor', dims: [0.7, 0.66, 1.05], kg: 22, spec: 'Apoyabrazos 360°' },
  // Pantallas
  { id: 'mon-27', fam: 'pan', kind: 'monitor', name: 'Monitor 27" QHD 165 Hz', brand: 'LG', tier: 'Media', price: 300, est: true, mount: 'desk', diag: 27, ar: 16 / 9, n: 1, kg: 6, W: 45, vesa: 100, spec: '27" 16:9 · VESA 100 · 6 kg' },
  { id: 'mon-34', fam: 'pan', kind: 'monitor', name: 'Monitor 34" ultrawide curvo', brand: 'Samsung', tier: 'Media', price: 450, est: true, mount: 'desk', diag: 34, ar: 21 / 9, n: 1, kg: 8, W: 70, vesa: 100, spec: '34" 21:9 · VESA 100 · 8 kg' },
  { id: 'mon-49', fam: 'pan', kind: 'monitor', name: 'Monitor 49" super ultrawide', brand: 'Samsung', tier: 'Premium', price: 1000, est: true, mount: 'desk', diag: 49, ar: 32 / 9, n: 1, kg: 14, W: 120, vesa: 100, spec: '49" 32:9 · VESA 100 · 14 kg' },
  { id: 'mon-triple', fam: 'pan', kind: 'monitor', name: 'Triple 32" para simracing', brand: 'AOC', tier: 'Media', price: 690, est: true, mount: 'desk', diag: 32, ar: 16 / 9, n: 3, kg: 6.5, W: 40, vesa: 100, spec: '3 × 32" 16:9 · 6,5 kg c/u' },
  // Soportes
  { id: 'arm-huanuo', fam: 'sop', kind: 'arm', name: 'Brazo doble para monitor', brand: 'HUANUO', tier: 'Entrada', price: 33.22, mount: 'desk', kg: 3.6, arms: 2, min: 2, max: 9, vesas: [75, 100], spec: '2 brazos · 2–9 kg · VESA 75/100', source: AZ + 'monitor-arms' },
  { id: 'arm-vivo', fam: 'sop', kind: 'arm', name: 'Brazo simple para monitor', brand: 'VIVO', tier: 'Entrada', price: 34.99, mount: 'desk', kg: 2.5, arms: 1, min: 2, max: 10, vesas: [75, 100], spec: '1 brazo · 2–10 kg · VESA 75/100', source: AZ + 'monitor-arms' },
  { id: 'arm-ergotron', fam: 'sop', kind: 'arm', name: 'Brazo LX', brand: 'Ergotron', tier: 'Premium', price: 189, est: true, mount: 'desk', kg: 3.2, arms: 1, min: 3.2, max: 11.3, vesas: [75, 100], spec: '1 brazo · 3,2–11,3 kg · VESA 75/100' },
  // Audio
  { id: 'spk-anker', fam: 'aud', kind: 'speaker', name: 'Parlantes USB', brand: 'Anker', tier: 'Entrada', price: 29.99, mount: 'desk', kg: 1, W: 5, sz: 0.09, spec: '5 W · USB', source: AZ + 'computer-speaker' },
  { id: 'spk-creative', fam: 'aud', kind: 'speaker', name: 'Parlantes de escritorio', brand: 'Creative', tier: 'Entrada', price: 38.9, mount: 'desk', kg: 1.5, W: 10, sz: 0.1, spec: '10 W · Bluetooth', source: AZ + 'computer-speaker' },
  { id: 'spk-kef', fam: 'aud', kind: 'speaker', name: 'Parlantes activos LSX II', brand: 'KEF', tier: 'Premium', price: 1200, est: true, mount: 'desk', kg: 7, W: 100, sz: 0.16, spec: 'Alta fidelidad · separar 15 cm del muro' },
  // Video
  { id: 'cam-logi', fam: 'vid', kind: 'cam', name: 'Cámara web 1080p', brand: 'Logitech', tier: 'Media', price: 69.99, mount: 'desk', kg: 0.2, W: 2, spec: '1080p · 78° de campo visual', source: AZ + 'webcams' },
  { id: 'mic-fifine', fam: 'vid', kind: 'mic', name: 'Micrófono USB con brazo', brand: 'FIFINE', tier: 'Entrada', price: 54.99, mount: 'desk', kg: 0.9, W: 2, spec: 'Cardioide · brazo incluido', source: AZ + 'streamer-mic' },
  { id: 'mic-dji', fam: 'vid', kind: 'mic', name: 'Micrófono inalámbrico', brand: 'DJI', tier: 'Media', price: 59, mount: 'desk', kg: 0.1, W: 1, spec: 'Inalámbrico de solapa', source: AZ + 'streamer-mic' },
  // Iluminación
  { id: 'bar-benq', fam: 'ilu', kind: 'lightbar', name: 'ScreenBar Pro', brand: 'BenQ', tier: 'Premium', price: 199, mount: 'desk', kg: 0.5, W: 9, lux: 400, spec: 'Luz de tarea sin reflejo en pantalla', source: AZ + 'monitor-light-bar' },
  { id: 'bar-quntis', fam: 'ilu', kind: 'lightbar', name: 'Barra de luz para monitor', brand: 'Quntis', tier: 'Entrada', price: 39.95, mount: 'desk', kg: 0.4, W: 5, lux: 250, spec: 'Luz de tarea regulable', source: AZ + 'monitor-light-bar' },
  { id: 'led-govee', fam: 'ilu', kind: 'led', name: 'Tira LED RGB 5 m', brand: 'Govee', tier: 'Media', price: 69.99, mount: 'wall', wall: 'back', W: 24, lm: 600, spec: 'Luz indirecta en cielo · control por app', source: 'https://www.asinsight.com/market-analysis/US/strip-lights' },
  { id: 'ceil-led', fam: 'ilu', kind: 'ceil', name: 'Panel LED cenital 3.000 lm', brand: 'Genérico', tier: 'Entrada', price: 45, est: true, mount: 'ceiling', W: 30, lm: 3000, spec: '4000 K · 3.000 lm' },
  { id: 'lamp-floor', fam: 'ilu', kind: 'lamp', name: 'Lámpara de pie de diseño', brand: 'Artemide (referencia)', tier: 'Premium', price: 900, est: true, mount: 'floor', dims: [0.4, 0.4, 1.75], kg: 8, W: 20, lm: 1800, spec: 'Luz indirecta cálida 2700 K' },
  // Acústica
  { id: 'acu-foam', fam: 'acu', kind: 'panel', style: 'foam', name: 'Espuma acústica ×52', brand: 'Focusound', tier: 'Entrada', price: 36.99, mount: 'wall', wall: 'left', area: 4.7, nrc: 0.4, pw: 2.2, ph: 2.1, spec: '4,7 m² · NRC ≈ 0,4', source: AZ + 'acoustic-panels-sound-absorbing' },
  { id: 'acu-tonor', fam: 'acu', kind: 'panel', style: 'slat', name: 'Paneles de listón ×4', brand: 'TONOR', tier: 'Media', price: 98.99, mount: 'wall', wall: 'left', area: 2.3, nrc: 0.65, pw: 1.0, ph: 2.3, spec: '2,3 m² · NRC ≈ 0,65', source: AZ + 'acoustic-panels-sound-absorbing' },
  { id: 'acu-avt', fam: 'acu', kind: 'panel', style: 'slat', name: 'Muro de listones en roble 6 m²', brand: 'AV Taller', tier: 'AV Taller', price: 780, est: true, mount: 'wall', wall: 'left', area: 6, nrc: 0.75, pw: 2.5, ph: 2.4, spec: '6 m² · NRC ≈ 0,75 · fieltro posterior' },
  // Clima
  { id: 'ac-portable', fam: 'cli', kind: 'acport', name: 'Aire portátil 8.000 BTU', brand: 'Midea', tier: 'Media', price: 239.99, mount: 'floor', dims: [0.35, 0.33, 0.7], kg: 24, W: 900, btu: 8000, spec: '8.000 BTU/h · 900 W', source: AZ + 'portable-air-conditioner-8000-btu' },
  { id: 'ac-split', fam: 'cli', kind: 'split', name: 'Minisplit inverter 12.000 BTU', brand: 'LG', tier: 'Media', price: 650, est: true, mount: 'wall', wall: 'left', W: 1000, btu: 12000, pw: 0.8, ph: 0.28, spec: '12.000 BTU/h · requiere instalación' },
  { id: 'fan-tower', fam: 'cli', kind: 'fan', name: 'Ventilador de torre', brand: 'Genérico', tier: 'Entrada', price: 60, est: true, mount: 'floor', dims: [0.28, 0.28, 1.0], kg: 5, W: 45, spec: '45 W · silencioso' },
  // Energía
  { id: 'ups-apc', fam: 'ene', kind: 'ups', name: 'UPS 1.500 VA', brand: 'APC', tier: 'Media', price: 230, est: true, mount: 'floor', dims: [0.12, 0.38, 0.25], kg: 11, W: 10, va: 1500, wcap: 900, spec: '1.500 VA / 900 W' },
  { id: 'tray', fam: 'ene', kind: 'tray', name: 'Bandeja pasacables', brand: 'Cinati', tier: 'Entrada', price: 14.44, mount: 'desk', kg: 1, spec: 'Bajo el tablero', source: AZ + 'cable-management-tray' },
  { id: 'tower', fam: 'ene', kind: 'tower', name: 'Torre PC (equipo del cliente)', brand: 'Cliente', tier: 'Cliente', price: 0, mount: 'floor', dims: [0.23, 0.48, 0.5], kg: 15, W: 450, spec: '450 W promedio en juego' },
  // Almacenamiento
  { id: 'kallax', fam: 'alm', kind: 'shelf', style: 'grid', name: 'Kallax 2×4', brand: 'IKEA', tier: 'Entrada', price: 90, est: true, mount: 'floor', dims: [0.77, 0.39, 1.47], kg: 38, spec: '8 cubos' },
  { id: 'lib-avt', fam: 'alm', kind: 'shelf', style: 'lib', name: 'Biblioteca en nogal', brand: 'AV Taller', tier: 'AV Taller', price: 1600, est: true, mount: 'floor', dims: [1.8, 0.38, 2.2], kg: 90, spec: 'A medida · iluminación integrada' },
  // Acabados
  { id: 'rug', fam: 'aca', kind: 'rug', name: 'Tapete 2,4 × 1,7 m', brand: 'Genérico', tier: 'Media', price: 180, est: true, mount: 'floor', dims: [2.4, 1.7, 0.01], kg: 6, area: 4.08, spec: 'Lana · ayuda a la acústica' },
  { id: 'molding', fam: 'aca', kind: 'molding', name: 'Boiserie en muro de fondo', brand: 'AV Taller', tier: 'AV Taller', price: 650, est: true, mount: 'wall', wall: 'back', spec: 'Molduras pintadas hasta 1,0 m' },
];

export const BY_ID: Record<string, Product> = Object.fromEntries(CATALOG.map((p) => [p.id, p]));

export function product(id: string): Product {
  const p = BY_ID[id];
  if (!p) throw new Error(`Producto desconocido: ${id}`);
  return p;
}
