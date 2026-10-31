import type { AppState, Profile } from '../core/types';

/**
 * Fondos de pantalla de los monitores, en la línea de los setups que se ven en Instagram: degradados
 * abstractos, paisajes calmados, lofi nocturno, synthwave y la vista de cockpit para simracing.
 * Imágenes originales generadas con Magnific (sin texto ni logos). nits: luminancia media de la
 * imagen en pantalla (cd/m², para la luz que la pantalla echa al escritorio); tint: su tono medio.
 */
export interface Wallpaper { id: string; name: string; nits: number; tint: string }

export const WALLPAPERS: Wallpaper[] = [
  { id: 'ondas', name: 'Ondas cálidas', nits: 60, tint: '#e2b4a0' },
  { id: 'montanas', name: 'Montañas al anochecer', nits: 55, tint: '#b8c0cc' },
  { id: 'bosque', name: 'Bosque con niebla', nits: 50, tint: '#b9c4bb' },
  { id: 'tokio', name: 'Tokio lofi', nits: 40, tint: '#b6a6e2' },
  { id: 'aurora', name: 'Aurora oscura', nits: 20, tint: '#a6c2c0' },
  { id: 'synthwave', name: 'Synthwave', nits: 55, tint: '#e8a8c8' },
  { id: 'cockpit', name: 'Cockpit de carreras', nits: 60, tint: '#e8d2b4' },
];

/** Fondo por perfil cuando el usuario no ha elegido uno. */
const BY_PROFILE: Record<Profile, string> = { sim: 'cockpit', gamer: 'synthwave', office: 'montanas', studio: 'bosque', moody: 'tokio', creator: 'ondas' };

/** Fondo de pantalla en uso (el elegido o el del perfil). */
export function wallpaperOf(s: Pick<AppState, 'wallpaper' | 'profile'>): Wallpaper {
  const id = s.wallpaper ?? BY_PROFILE[s.profile];
  return WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0];
}
