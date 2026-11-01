/**
 * Entrega un archivo generado al usuario.
 * Dentro del visor de artefactos de Claude las descargas directas están bloqueadas: se usa la
 * capacidad "downloads" (el visor pide confirmación). Fuera de él (sitio propio, desarrollo)
 * se descarga con un enlace normal.
 */
type Downloads = { save(r: { filename: string; data: Blob }): Promise<{ status: string }> };
type ClaudeWin = { claude?: { use(name: string): Promise<unknown> } };

export type SaveOutcome = 'saved' | 'declined' | 'failed';

export async function saveFile(filename: string, data: Blob): Promise<SaveOutcome> {
  const c = (window as unknown as ClaudeWin).claude;
  if (c?.use) {
    let dl: Downloads | null = null;
    try { dl = (await c.use('downloads')) as Downloads | null; } catch { dl = null; }
    if (dl) {
      try { await dl.save({ filename, data }); return 'saved'; } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'declined') return 'declined';
        console.error('No se pudo guardar', e);
        return 'failed';
      }
    }
    // Enmarcado por Claude pero sin la capacidad: un enlace tampoco funcionaría.
    if (window.top !== window) return 'failed';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
