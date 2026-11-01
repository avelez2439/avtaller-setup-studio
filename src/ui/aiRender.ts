import { buildRenderPrompt, nearestRatio, type RenderView } from '../core/renderPrompt';
import { esc } from '../core/format';
import type { AppState } from '../core/types';
import { saveFile } from './save';

/**
 * Render con IA (fase 1): captura limpia de la vista actual y un prompt armado con los datos reales
 * del diseño (acabados, productos, luz y cámara). Se pega en ChatGPT (GPT Image), Gemini
 * (Nano Banana), Magnific o Seedream junto con la captura como imagen de referencia.
 */

let box: HTMLDivElement | null = null;

const TOOLS = [
  ['Nano Banana 2.1', 'El más fotográfico: luz, lente y materiales de revista. Puede cambiar algún detalle (revisa techo y PC).'],
  ['Seedream 5 Pro', 'El más fiel a los productos y a la distribución; atmósfera más oscura.'],
  ['Nano Banana Pro', 'Equilibrado y limpio; reconoce bien productos como la silla Gesture.'],
  ['GPT 2.5', 'Buenos materiales, pero tiende a recortar en cuadrado: fija la proporción.'],
] as const;

/** Copia al portapapeles; si el visor lo bloquea, deja el texto seleccionado para Ctrl + C. */
async function copy(text: string, area: HTMLTextAreaElement): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* visor sin permiso */ }
  area.focus();
  area.select();
  try { return document.execCommand('copy'); } catch { return false; }
}

const dataUrlToBlob = async (url: string) => (await fetch(url)).blob();

export function openAiRender(s: AppState, view: RenderView, image: string, fileBase: string, size: [number, number]): void {
  const ratio = nearestRatio(size[0], size[1]);
  const { prompt, negative, resumen } = buildRenderPrompt(s, view, ratio);
  const full = `${prompt}\n\nAVOID: ${negative}`;
  box?.remove();
  box = document.createElement('div');
  box.className = 'airender';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Render con IA');
  box.innerHTML = `
    <div class="ai-card">
      <header><b>Render con IA</b><button class="ai-x" aria-label="Cerrar">×</button></header>
      <div class="ai-body">
        <div class="ai-left">
          <img class="ai-shot" src="${image}" alt="Captura de la vista actual">
          <ul class="ai-sum">${resumen.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
          <ol class="ai-steps">
            <li>Antes de abrir esta ventana, encuadra: acerca la cámara hasta que el cuarto llene la imagen (la vista del usuario sirve para el puesto de trabajo).</li>
            <li>Descarga la captura y copia el prompt.</li>
            <li>En la IA, adjunta la captura como <em>imagen de referencia</em> y pega el prompt.</li>
            <li>Formato ${ratio}, el mismo de la captura (en Magnific elige esa proporción; si la deja cuadrada, cambia el encuadre). 2K basta para revisar, 4K para entregar.</li>
          </ol>
          <div class="ai-tools">${TOOLS.map(([n, d]) => `<p><b>${esc(n)}</b> ${esc(d)}</p>`).join('')}</div>
        </div>
        <div class="ai-right">
          <label class="lbl" for="aiPrompt">Prompt (en inglés, que es como mejor responden estos modelos)</label>
          <textarea id="aiPrompt" class="txt ai-prompt" readonly spellcheck="false">${esc(full)}</textarea>
          <div class="ai-actions">
            <button class="btn primary" data-a="copy">Copiar prompt</button>
            <button class="btn" data-a="img">Descargar captura</button>
            <button class="btn" data-a="txt">Descargar prompt (.txt)</button>
          </div>
          <p class="ai-msg" aria-live="polite"></p>
          <p class="ai-note">La IA puede cambiar detalles (un producto parecido, un objeto movido). Úsala para presentar; para cotizar y fabricar mandan el 3D, el PDF y el inventario.</p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(box);
  const b = box;
  const msg = b.querySelector('.ai-msg') as HTMLElement;
  const area = b.querySelector('.ai-prompt') as HTMLTextAreaElement;
  const close = () => { b.remove(); if (box === b) box = null; document.removeEventListener('keydown', onKey); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  b.addEventListener('click', (e) => { if (e.target === b) close(); });
  (b.querySelector('.ai-x') as HTMLButtonElement).onclick = close;
  const say = (t: string) => { msg.textContent = t; };
  const result = (r: string) => say(r === 'saved' ? 'Listo: revisa tus descargas.' : r === 'declined' ? 'Descarga cancelada.' : 'Este visor no permitió la descarga.');
  b.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((btn) => (btn.onclick = async () => {
    const a = btn.dataset.a;
    if (a === 'copy') say((await copy(full, area)) ? 'Prompt copiado.' : 'Selecciona el texto y copia con Ctrl + C (o ⌘ + C).');
    else if (a === 'img') result(await saveFile(`${fileBase}.jpg`, await dataUrlToBlob(image)));
    else if (a === 'txt') result(await saveFile(`${fileBase}-prompt.txt`, new Blob([full], { type: 'text/plain' })));
  }));
  (b.querySelector('[data-a="copy"]') as HTMLButtonElement).focus();
}
