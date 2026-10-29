# Estudio de Setups AV Taller

Configurador 3D en el navegador para diseñar espacios de **simracing**, **gamer** y **oficina**: el cuarto, el mobiliario, las pantallas, el audio, la iluminación, la acústica y el clima, con validación técnica y presupuesto en vivo.

El configurador es también un embudo comercial: muestra en cada setup qué parte del presupuesto es producto fabricado por AV Taller (escritorios, cockpits, muros de listones, bibliotecas, boiserie).

## Qué hace hoy

- Cuarto en 3D con medidas editables y 4 estilos de acabados (Roble y piedra, Ladrillo industrial, Minimal claro, Motorsport).
- Tres perfiles precargados: simracing, gamer y oficina.
- Catálogo de 42 productos en 12 familias, con precios de referencia (Amazon EE. UU. 2026) o estimados.
- Arrastrar, rotar y quitar objetos; pantallas y accesorios se ubican solos sobre el escritorio o frente al cockpit.
- Validación técnica: espacio libre y choques, carga sobre el escritorio, rango y VESA de brazos, FOV de simracing, consumo del circuito y UPS, calor contra capacidad del aire, reverberación (RT60, Sabine) e iluminación en el plano de trabajo.
- Presupuesto en USD o COP, agrupado por familia, con participación de AV Taller y lista para copiar.

## Uso

Requiere Node 20 o superior.

```bash
npm install
npm run dev        # servidor local en http://localhost:5173
npm test           # pruebas de reglas y ubicación
npm run build      # build estático en dist/
```

El build es estático (HTML + JS), así que se puede publicar en cualquier hosting: Hostinger, Cloudflare Pages, Netlify o GitHub Pages.

## Estructura

```
src/
  core/        lógica pura y probada: tipos, ubicación, reglas, formato
  data/        catálogo, estilos y perfiles precargados
  scene/       escena 3D con Three.js: cuarto, objetos, selección y arrastre
  ui/          paneles: catálogo, validación, presupuesto, indicadores
  main.ts      arranque y eventos
docs/
  ROADMAP.md   plan de trabajo
```

## Datos y advertencias

- Precios: referencia de Amazon EE. UU. (fuente en cada producto) o estimados (≈). Los productos AV Taller están por costear con el esquema de costeo de AV Taller.
- Las reglas usan valores de diseño de referencia (circuito de 15 A a 120 V, Sabine, lúmenes, BTU). Deben validarse con RETIE, la norma de iluminación de puestos de trabajo y un cálculo térmico antes de usarse con clientes.
- Las constantes viven en `src/core/rules.ts` (objeto `K`) para ajustarlas en un solo lugar.

© AV Taller · Arquitectura, Diseño y Fabricación · Medellín
