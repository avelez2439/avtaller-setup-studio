# Estudio de Setups AV Taller — guía para Claude

- Idioma: todo el texto de la interfaz, comentarios y documentación en español (Colombia).
- Marca AV Taller: títulos en Poppins, texto en Lora; colores en `src/styles.css` (`--orange` #d97757 solo como acento, nunca para texto pequeño).
- La lógica de negocio vive en `src/core/` y debe ser pura (sin DOM ni Three.js) para poder probarla. Toda regla nueva lleva prueba en `src/core/rules.test.ts`.
- Las constantes técnicas van en el objeto `K` de `src/core/rules.ts`.
- Un producto nuevo se agrega en `src/data/catalog.ts` con unidades en m, kg, W, lm, lux, BTU/h y precio en USD; marcar `est: true` si el precio es estimado y `source` con la URL si viene de una fuente. Agregar también su ficha visual en inglés en `src/data/looks.ts` (nombre real y rasgos) para el render con IA.
- Antes de hacer commit: `npm test` y `npm run build` sin errores.
- Plan y fechas: `docs/ROADMAP.md`.
- Geometría: rotaciones en grados, convención de Three.js (rot 0 = frente hacia +z). Usar `toWorld`/`toLocal` de `src/core/geometry.ts`.
- `computeRig` (`src/core/rig.ts`) es la única fuente de posiciones de ojo, pantallas y parlantes: la escena y las reglas la usan igual.
- Luces en unidades reales multiplicadas por `PHOT` (`src/scene/fixtures.ts`).
- Medidas de producto: preferir ficha del fabricante y dejar la URL en `source`.
