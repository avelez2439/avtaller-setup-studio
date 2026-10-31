import type { FamKey, Product } from '../core/types';

export const FAMS: Record<FamKey, string> = {
  mob: 'Mobiliario', sil: 'Sillas', pan: 'Pantallas', sop: 'Soportes', aud: 'Audio', vid: 'Video',
  ilu: 'Iluminación', acu: 'Acústica', cli: 'Clima', ene: 'Energía', alm: 'Almacenamiento', aca: 'Acabados',
};

const AZ = 'https://www.asinsight.com/report/US/';
const IK = 'https://www.ikea.com/co/es/p/';
/** Precio de referencia en USD a partir del precio en pesos (TRM de referencia 4.000). */
const usd = (cop: number) => Math.round((cop / 4000) * 100) / 100;

/**
 * Catálogo inicial del prototipo.
 * Precios en USD: referencia Amazon EE. UU. 2026 (campo `source`) o estimados (`est: true`).
 * Los productos AV Taller están por costear con el esquema de costeo de AV Taller.
 * Los datos técnicos son de ejemplo hasta validar cada ficha.
 */
export const CATALOG: Product[] = [
  // Mobiliario
  { id: 'desk-avt', fam: 'mob', kind: 'desk', name: 'Escritorio en roble macizo 160 cm', brand: 'AV Taller', tier: 'AV Taller', price: 1450, est: true, mount: 'floor', dims: [1.6, 0.75, 0.74], kg: 42, load: 120, spec: 'Carga 120 kg · pasacables integrado', top: 0.04 },
  { id: 'desk-ergear', fam: 'mob', kind: 'desk', name: 'Escritorio elevable 140 cm', brand: 'ErGear', tier: 'Entrada', price: 99.99, mount: 'floor', dims: [1.397, 0.61, 0.74], kg: 28, load: 60, lift: true, spec: '72–116 cm · carga no publicada (se asumen 60 kg)', source: AZ + 'sit-to-stand-desk', hMin: 0.719, hMax: 1.158, top: 0.025 },
  { id: 'desk-uplift', fam: 'mob', kind: 'desk', name: 'Escritorio elevable V3 152 × 76 cm', brand: 'UPLIFT', tier: 'Premium', price: 718, mount: 'floor', dims: [1.524, 0.762, 0.74], kg: 45, load: 161, lift: true, spec: '57–124 cm · carga 161 kg', source: 'https://www.content.upliftdesk.com/content/pdfs/desks-and-frames/FV3-200T-v3-standing-desk-frame-specs.pdf', hMin: 0.574, hMax: 1.237, top: 0.025 },
  // IKEA Colombia: escritorios Top venta (oct. 2026)
  { id: 'ik-utespelare', fam: 'mob', kind: 'desk', name: 'UTESPELARE escritorio gamer 160 × 80', brand: 'IKEA', tier: 'Entrada', cop: 799990, price: usd(799990), mount: 'floor', dims: [1.6, 0.8, 0.73], kg: 30, load: 50, hMin: 0.68, hMax: 0.78, top: 0.022, spec: 'Altura regulable 68–78 cm · carga 50 kg · panel de malla', source: IK + 'utespelare-escritorio-gamer-negro-80507627/', look: { type: 'ladder', top: '#1c1c1c', frame: '#141414', mesh: true } },
  { id: 'ik-micke', fam: 'mob', kind: 'desk', name: 'MICKE escritorio efecto roble 105 × 50', brand: 'IKEA', tier: 'Entrada', cop: 499990, price: usd(499990), mount: 'floor', dims: [1.05, 0.5, 0.75], kg: 26, load: 50, top: 0.03, spec: '75 cm · carga 50 kg · cajón y pasacables', source: IK + 'micke-escritorio-efecto-roble-40351741/', look: { type: 'panels', top: '#c9a678', frame: '#c9a678' } },
  { id: 'ik-fjallbo', fam: 'mob', kind: 'desk', name: 'FJÄLLBO escritorio negro 140 × 70', brand: 'IKEA', tier: 'Entrada', cop: 699990, price: usd(699990), mount: 'floor', dims: [1.4, 0.7, 0.75], kg: 27, load: 50, top: 0.028, spec: '75 cm · pino macizo y acero · gabinete con puerta', source: IK + 'fjaellbo-escritorio-negro-90587690/', look: { type: 'cabinet', top: '#3a2a1e', frame: '#151515' } },
  { id: 'ik-lagkapten', fam: 'mob', kind: 'desk', name: 'LAGKAPTEN / ADILS escritorio 140 × 60', brand: 'IKEA', tier: 'Entrada', cop: 239990, price: usd(239990), mount: 'floor', dims: [1.4, 0.6, 0.73], kg: 14, load: 50, top: 0.035, spec: '73 cm · carga 50 kg · 4 patas ADILS', source: IK + 'lagkapten-adils-escritorio-efecto-roble-tinte-blanco-blanco-s99417207/', look: { type: 'legs4', top: '#e2d6c2', frame: '#f2f1ec' } },
  { id: 'cock-avt', fam: 'mob', kind: 'cockpit', name: 'Cockpit en roble y aluminio', brand: 'AV Taller', tier: 'AV Taller', price: 1990, est: true, mount: 'floor', dims: [0.66, 1.45, 1.0], kg: 55, stand: true, torque: 25, spec: 'Perfil 40/80 · soporte de pantalla integrado' },
  { id: 'cock-ares', fam: 'mob', kind: 'cockpit', name: 'Cockpit con soporte de monitor', brand: 'ARES WING', tier: 'Media', price: 339.99, mount: 'floor', dims: [0.6, 1.4, 1.0], kg: 32, stand: true, torque: 15, spec: 'Incluye asiento y soporte de monitor', source: AZ + 'playseat-challenge' },
  { id: 'cock-nlr', fam: 'mob', kind: 'cockpit', name: 'GT Lite plegable', brand: 'Next Level Racing', tier: 'Entrada', price: 199.99, mount: 'floor', dims: [0.93, 1.76, 0.95], kg: 14.4, stand: false, torque: 8, spec: '176 × 93 × 95 cm · sin soporte de monitor', source: AZ + 'playseat-challenge' },
  { id: 'cock-play', fam: 'mob', kind: 'cockpit', name: 'Challenge', brand: 'Playseat', tier: 'Entrada', price: 179, mount: 'floor', dims: [0.54, 1.36, 0.96], kg: 9, stand: false, torque: 6, spec: '136 × 54 × 96 cm · sin soporte de monitor', source: AZ + 'playseat-challenge' },
  // Sillas
  { id: 'ch-bestoffice', fam: 'sil', kind: 'chair', name: 'Silla ergonómica básica', brand: 'BestOffice', tier: 'Entrada', price: 38.98, mount: 'floor', dims: [0.6, 0.6, 1.0], kg: 9, spec: 'Malla · altura ajustable', source: AZ + 'best-office-chair', seatMin: 0.43, seatMax: 0.53 },
  { id: 'ch-marsail', fam: 'sil', kind: 'chair', name: 'Silla ergonómica con soporte lumbar', brand: 'Marsail', tier: 'Entrada', price: 118.94, mount: 'floor', dims: [0.64, 0.62, 1.19], kg: 13, spec: '64 × 62 × 119 cm · rango de asiento no publicado', source: AZ + 'best-office-chair', seatMin: 0.46, seatMax: 0.56 },
  { id: 'ch-aeron', fam: 'sil', kind: 'chair', name: 'Aeron talla B', brand: 'Herman Miller', tier: 'Premium', price: 1800, est: true, mount: 'floor', dims: [0.72, 0.7, 1.04], kg: 20, spec: 'Asiento 40–53 cm · malla Pellicle', seatMin: 0.401, seatMax: 0.528 },
  { id: 'ch-gesture', fam: 'sil', kind: 'chair', name: 'Gesture', brand: 'Steelcase', tier: 'Premium', price: 1500, est: true, mount: 'floor', dims: [0.686, 0.629, 1.04], kg: 22, spec: 'Asiento 41–52 cm · apoyabrazos 360°', seatMin: 0.406, seatMax: 0.521 },
  // IKEA Colombia: sillas Top venta (oct. 2026)
  { id: 'ik-millberget', fam: 'sil', kind: 'chair', name: 'MILLBERGET silla giratoria', brand: 'IKEA', tier: 'Entrada', cop: 549990, price: usd(549990), mount: 'floor', dims: [0.7, 0.7, 1.23], kg: 15, seatMin: 0.45, seatMax: 0.58, spec: 'Asiento 45–58 cm · Murum beige · 110 kg', source: IK + 'millberget-silla-de-trabajo-giratoria-murum-beige-70489389/', look: { back: 'tufted', color: '#b39c7b', base: 'black' } },
  { id: 'ik-jarvfjallet', fam: 'sil', kind: 'chair', name: 'JÄRVFJÄLLET silla con apoyabrazos', brand: 'IKEA', tier: 'Media', cop: 999990, price: usd(999990), mount: 'floor', dims: [0.68, 0.68, 1.4], kg: 21, seatMin: 0.45, seatMax: 0.56, spec: 'Asiento 45–56 cm · cabecero, lumbar y apoyabrazos 2D · 10 años', source: IK + 'jaervfjaellet-silla-de-escritorio-con-apoyabrazos-glose-negro-80510639/', look: { back: 'fabric', head: true, color: '#202020', base: 'black' } },
  { id: 'ik-renberget', fam: 'sil', kind: 'chair', name: 'RENBERGET silla giratoria', brand: 'IKEA', tier: 'Entrada', cop: 249990, price: usd(249990), mount: 'floor', dims: [0.67, 0.67, 1.11], kg: 10, seatMin: 0.44, seatMax: 0.55, spec: 'Asiento 44–55 cm · Bomstad negro · 110 kg', source: IK + 'renberget-silla-de-trabajo-giratoria-bomstad-negro-60493546/', look: { back: 'leather', color: '#1b1b1b', base: 'black' } },
  { id: 'ik-markus', fam: 'sil', kind: 'chair', name: 'MARKUS silla de escritorio', brand: 'IKEA', tier: 'Media', cop: 749990, price: usd(749990), mount: 'floor', dims: [0.62, 0.6, 1.4], kg: 17, seatMin: 0.46, seatMax: 0.57, spec: 'Asiento 46–57 cm · respaldo alto en malla · 10 años', source: IK + 'markus-silla-escritorio-vissle-gris-oscuro-70261150/', look: { back: 'mesh', head: true, color: '#3a3b3d', base: 'black' } },
  { id: 'ik-alefjall', fam: 'sil', kind: 'chair', name: 'ALEFJÄLL silla de escritorio en cuero', brand: 'IKEA', tier: 'Premium', cop: 1199990, price: usd(1199990), mount: 'floor', dims: [0.64, 0.64, 0.95], kg: 18, seatMin: 0.45, seatMax: 0.56, spec: 'Asiento 45–56 cm · cuero · lumbar regulable · 10 años', source: IK + 'alefjaell-silla-escritorio-smidig-negro-20644123/', look: { back: 'leather', color: '#7a5434', base: 'chrome', frame: '#b9bcbf' } },
  // Pantallas
  { id: 'mon-27', fam: 'pan', kind: 'monitor', name: 'Monitor 27" QHD 165 Hz (27GP850)', brand: 'LG', tier: 'Media', price: 300, est: true, mount: 'desk', diag: 27, ar: 16 / 9, n: 1, kg: 4.2, W: 48, vesa: 100, spec: '61,4 × 36,5 cm · VESA 100 · 4,2 kg', standMin: 0.05, standMax: 0.16, bodyD: 0.052, bodyW: 0.614, bodyH: 0.365, source: 'https://www.ds.net.au/assets/files/web_documents/product_brochure_1/lg/LG27GP850B.pdf' },
  { id: 'mon-34', fam: 'pan', kind: 'monitor', name: 'Odyssey G5 34" ultrawide 1000R', brand: 'Samsung', tier: 'Media', price: 450, est: true, mount: 'desk', diag: 34, ar: 21 / 9, n: 1, kg: 5.2, W: 37, vesa: 75, spec: '80,7 × 38,1 cm · 1000R · VESA 75 · 5,2 kg', curve: 1.0, standMin: 0.06, standMax: 0.18, bodyD: 0.153, bodyW: 0.807, bodyH: 0.381, source: 'https://www.comx-computers.co.za/SAMSUNG-LC34G55TWW-specifications-287080.htm' },
  { id: 'mon-49', fam: 'pan', kind: 'monitor', name: 'Odyssey G9 49" super ultrawide', brand: 'Samsung', tier: 'Premium', price: 1000, est: true, mount: 'desk', diag: 49, ar: 32 / 9, n: 1, kg: 14.1, W: 45, vesa: 100, spec: '114,8 × 36,4 cm · 1000R · VESA 100 · 14,1 kg', curve: 1.0, standMin: 0.06, standMax: 0.18, bodyD: 0.291, bodyW: 1.148, bodyH: 0.364, source: 'https://multimedia.yeppon.it/products/lc49g95tsspxen/lc49g95tsspxen-leaflet.pdf' },
  { id: 'mon-triple', fam: 'pan', kind: 'monitor', name: 'Triple 32" para simracing', brand: 'AOC', tier: 'Media', price: 690, est: true, mount: 'desk', diag: 32, ar: 16 / 9, n: 3, kg: 6.5, W: 40, vesa: 100, spec: '3 × 32" 16:9 · 6,5 kg c/u', standMin: 0.05, standMax: 0.15, bodyD: 0.05 },
  // Soportes
  { id: 'arm-huanuo', fam: 'sop', kind: 'arm', name: 'Brazo doble para monitor', brand: 'HUANUO', tier: 'Entrada', price: 33.22, mount: 'desk', kg: 3.6, arms: 2, min: 2, max: 6.5, vesas: [75, 100], spec: '2 brazos · hasta 6,5 kg c/u · VESA 75/100', source: AZ + 'monitor-arms', reach: 0.44, liftMax: 0.42 },
  { id: 'arm-vivo', fam: 'sop', kind: 'arm', name: 'Brazo simple para monitor', brand: 'VIVO', tier: 'Entrada', price: 34.99, mount: 'desk', kg: 2.5, arms: 1, min: 2, max: 10, vesas: [75, 100], spec: '1 brazo · 2–10 kg · VESA 75/100', source: AZ + 'monitor-arms', reach: 0.45, liftMax: 0.4 },
  { id: 'arm-ergotron', fam: 'sop', kind: 'arm', name: 'Brazo LX', brand: 'Ergotron', tier: 'Premium', price: 189, est: true, mount: 'desk', kg: 3.2, arms: 1, min: 3.2, max: 11.3, vesas: [75, 100], spec: '1 brazo · 3,2–11,3 kg · VESA 75/100', reach: 0.64, liftMax: 0.33, source: 'https://res.cloudinary.com/iwh/image/upload/q_auto,g_center/assets/1/26/Ergotron_45-241-026_Spec.pdf' },
  // Audio
  { id: 'spk-anker', fam: 'aud', kind: 'speaker', name: 'Parlantes USB', brand: 'Anker', tier: 'Entrada', price: 29.99, mount: 'desk', kg: 1, W: 5, sz: 0.09, spec: '5 W · USB', source: AZ + 'computer-speaker', spk: [0.07, 0.07, 0.11] },
  { id: 'spk-creative', fam: 'aud', kind: 'speaker', name: 'Pebble V3', brand: 'Creative', tier: 'Entrada', price: 38.9, mount: 'desk', kg: 0.6, W: 8, sz: 0.1, spec: '12 × 12 cm · 8 W RMS', source: AZ + 'computer-speaker', spk: [0.122, 0.115, 0.116] },
  { id: 'spk-kef', fam: 'aud', kind: 'speaker', name: 'Parlantes activos LSX II', brand: 'KEF', tier: 'Premium', price: 1200, est: true, mount: 'desk', kg: 7.2, W: 100, sz: 0.16, spec: '15,5 × 18 × 24 cm · separar 15 cm del muro', spk: [0.155, 0.18, 0.24], wallGap: 0.15, source: 'https://hbh-woolacotts.co.uk/rpfiles/KEF-LSXII-TechnicalData.pdf' },
  // Video
  { id: 'cam-logi', fam: 'vid', kind: 'cam', name: 'Cámara web 1080p', brand: 'Logitech', tier: 'Media', price: 69.99, mount: 'desk', kg: 0.2, W: 2, spec: '1080p · 78° de campo visual', source: AZ + 'webcams' },
  { id: 'mic-fifine', fam: 'vid', kind: 'mic', name: 'Micrófono USB con brazo', brand: 'FIFINE', tier: 'Entrada', price: 54.99, mount: 'desk', kg: 0.9, W: 2, spec: 'Cardioide · brazo incluido', source: AZ + 'streamer-mic' },
  { id: 'mic-dji', fam: 'vid', kind: 'mic', name: 'Micrófono inalámbrico', brand: 'DJI', tier: 'Media', price: 59, mount: 'desk', kg: 0.1, W: 1, spec: 'Inalámbrico de solapa', source: AZ + 'streamer-mic' },
  // Iluminación
  { id: 'bar-benq', fam: 'ilu', kind: 'lightbar', name: 'ScreenBar Pro', brand: 'BenQ', tier: 'Premium', price: 199, mount: 'desk', kg: 0.62, W: 8.5, lux: 500, spec: '50 cm · 500 lux en 85 × 50 cm', source: 'https://www.benq.eu/en-uk/lighting/monitor-light/screenbar-pro/spec.html' },
  { id: 'bar-quntis', fam: 'ilu', kind: 'lightbar', name: 'Barra de luz para monitor', brand: 'Quntis', tier: 'Entrada', price: 39.95, mount: 'desk', kg: 0.4, W: 5, lux: 250, spec: 'Luz de tarea regulable', source: AZ + 'monitor-light-bar' },
  { id: 'led-govee', fam: 'ilu', kind: 'led', name: 'Tira LED RGB 5 m', brand: 'Govee', tier: 'Media', price: 69.99, mount: 'wall', wall: 'back', W: 24, lm: 600, spec: 'Luz indirecta en cielo · control por app', source: 'https://www.asinsight.com/market-analysis/US/strip-lights' },
  { id: 'ceil-led', fam: 'ilu', kind: 'ceil', name: 'Panel LED cenital 3.000 lm', brand: 'Genérico', tier: 'Entrada', price: 45, est: true, mount: 'ceiling', W: 30, lm: 3000, spec: '4000 K · 3.000 lm' },
  { id: 'lamp-floor', fam: 'ilu', kind: 'lamp', name: 'Tolomeo Terra', brand: 'Artemide', tier: 'Premium', price: 900, est: true, mount: 'floor', dims: [0.33, 0.33, 1.9], kg: 8, W: 20, lm: 1800, spec: 'Base Ø33 cm · hasta 226 cm', source: 'https://www.architonic.com/en/product/artemide-tolomeo-terra-tolomeo-lettura-tolomeo-micro-floor-lamp/1011534' },
  // Acústica
  { id: 'acu-foam', fam: 'acu', kind: 'panel', style: 'foam', name: 'Espuma acústica ×52', brand: 'Focusound', tier: 'Entrada', price: 36.99, mount: 'wall', wall: 'left', area: 4.7, nrc: 0.4, pw: 2.2, ph: 2.1, spec: '4,7 m² · NRC ≈ 0,4', source: AZ + 'acoustic-panels-sound-absorbing', bands: [0.05, 0.1, 0.3, 0.6, 0.75, 0.8] },
  { id: 'acu-tonor', fam: 'acu', kind: 'panel', style: 'slat', name: 'Paneles de listón ×4', brand: 'TONOR', tier: 'Media', price: 98.99, mount: 'wall', wall: 'left', area: 2.3, nrc: 0.65, pw: 1.0, ph: 2.3, spec: '2,3 m² · NRC ≈ 0,65', source: AZ + 'acoustic-panels-sound-absorbing', bands: [0.1, 0.35, 0.7, 0.8, 0.75, 0.65] },
  { id: 'acu-avt', fam: 'acu', kind: 'panel', style: 'slat', name: 'Muro de listones en roble 6 m²', brand: 'AV Taller', tier: 'AV Taller', price: 780, est: true, mount: 'wall', wall: 'left', area: 6, nrc: 0.75, pw: 2.5, ph: 2.4, spec: '6 m² · NRC ≈ 0,75 · fieltro posterior', bands: [0.15, 0.5, 0.85, 0.9, 0.75, 0.65] },
  // Clima
  { id: 'ac-portable', fam: 'cli', kind: 'acport', name: 'Aire portátil 8.000 BTU', brand: 'Midea', tier: 'Media', price: 239.99, mount: 'floor', dims: [0.33, 0.434, 0.719], kg: 24.3, W: 850, btu: 8000, spec: '8.000 BTU/h ASHRAE · 850 W', source: 'https://www.midea.com/ca/cooling/portable-air-conditioners/quiet-3-in-1-portable-air-conditioner.MAP08R1CWT' },
  { id: 'ac-split', fam: 'cli', kind: 'split', name: 'Minisplit inverter 12.000 BTU', brand: 'LG', tier: 'Media', price: 650, est: true, mount: 'wall', wall: 'left', W: 1000, btu: 12000, pw: 0.8, ph: 0.28, spec: '12.000 BTU/h · requiere instalación' },
  { id: 'fan-tower', fam: 'cli', kind: 'fan', name: 'Ventilador de torre', brand: 'Genérico', tier: 'Entrada', price: 60, est: true, mount: 'floor', dims: [0.28, 0.28, 1.0], kg: 5, W: 45, spec: '45 W · silencioso' },
  // Energía
  { id: 'ups-apc', fam: 'ene', kind: 'ups', name: 'Back-UPS Pro 1.500 VA', brand: 'APC', tier: 'Media', price: 230, est: true, mount: 'floor', dims: [0.1, 0.368, 0.26], kg: 12.5, W: 10, va: 1500, wcap: 900, spec: '1.500 VA / 900 W', source: 'https://content.abt.com/documents/158109/apc-surge-protector-BR1500MS2-spec-sheet.pdf' },
  { id: 'tray', fam: 'ene', kind: 'tray', name: 'Bandeja pasacables', brand: 'Cinati', tier: 'Entrada', price: 14.44, mount: 'desk', kg: 1, spec: 'Bajo el tablero', source: AZ + 'cable-management-tray' },
  { id: 'tower', fam: 'ene', kind: 'tower', name: 'Torre PC (equipo del cliente)', brand: 'Cliente', tier: 'Cliente', price: 0, mount: 'floor', dims: [0.23, 0.48, 0.5], kg: 15, W: 450, spec: '450 W promedio en juego' },
  // Almacenamiento
  { id: 'kallax', fam: 'alm', kind: 'shelf', style: 'grid', name: 'Kallax 2×4', brand: 'IKEA', tier: 'Entrada', price: 90, est: true, mount: 'floor', dims: [0.765, 0.39, 1.465], kg: 20.3, spec: '76,5 × 39 × 146,5 cm · 13 kg por repisa', source: 'https://www.ikea.com/ie/en/p/kallax-shelving-unit-white-80275887' },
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
