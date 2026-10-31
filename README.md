# Estudio de Setups AV Taller

Configurador 3D en el navegador para diseñar espacios de **simracing**, **gamer** y **oficina**: el cuarto, el mobiliario, las pantallas, el audio, la iluminación, la acústica y el clima, con validación técnica y presupuesto en vivo.

El configurador es también un embudo comercial: muestra en cada setup qué parte del presupuesto es producto fabricado por AV Taller (escritorios, cockpits, muros de listones, bibliotecas, boiserie).

![Vista del piloto: triple pantalla, volante y pedalera](docs/img/vista-piloto.png)

| Oficina | Gamer |
| --- | --- |
| ![Perfil oficina](docs/img/oficina.png) | ![Perfil gamer](docs/img/gamer.png) |

## Qué hace hoy

**Gráficos**
- Render físico: iluminación ambiental con reflejos, oclusión ambiental (GTAO), antialiasing SMAA y sombras suaves.
- Luces en unidades reales (lúmenes → candelas y nits): poner o quitar una lámpara cambia la escena en la misma proporción que el cálculo de lux.
- Materiales procedurales con color, relieve y rugosidad: duela, madera con veta, ladrillo, piedra, pañete, concreto, tela, cuero, fieltro y aluminio cepillado.
- Modelos detallados: cockpit en perfil de aluminio 40×80 con ranuras, butaca envolvente, base directa, volante y pedalera; sillas con respaldo curvo y malla; pantallas curvas 1000R; escritorios elevables con columnas telescópicas; bibliotecas con libros; muros de listones y espuma con instancias.
- Tres vistas: 3D, planta y **vista del usuario** (desde la posición real de sus ojos).
- Modo de calidad rápida para celulares.

**Precisión**
- Medidas de fabricante con fuente en 19 productos (UPLIFT V3, Aeron, Gesture, Playseat, Next Level Racing, LG 27GP850, Odyssey G5 y G9, Ergotron LX, KALLAX, KEF LSX II, BenQ ScreenBar Pro, APC, Midea, Tolomeo…).
- Rotación libre en grados y choques exactos entre huellas rotadas (teorema del eje separador).
- Posición numérica: distancia libre a los muros izquierdo y de fondo, y giro; imán de 5 cm y 15°.
- Cotas en 3D: cuarto, objeto seleccionado, distancias a muros, altura del ojo y distancia ojo–pantalla.
- Ergonomía calculada con la estatura del usuario: altura de asiento y tablero, escritorio elevable que se ajusta solo, borde superior de pantalla respecto al ojo, distancia de lectura, paso detrás de la silla.
- Simracing: ojo según butaca reclinada, pantallas en arco tangentes a la vista, FOV real (incluye curvatura) y giro de las pantallas laterales.
- Audio: triángulo estéreo y separación del muro.
- Acústica por bandas de octava (125–4000 Hz) con Sabine/Eyring y alerta de graves.
- Iluminación por geometría: panel cenital lambertiano, lámparas como fuentes puntuales, componente reflejada y luz de tarea.

**Negocio**
- Tres perfiles precargados, 4 estilos de acabados y catálogo de 51 productos en 12 familias.
- Productos de IKEA Colombia (Top venta): escritorios UTESPELARE, MICKE, FJÄLLBO y LAGKAPTEN/ADILS; sillas MILLBERGET, JÄRVFJÄLLET, RENBERGET, MARKUS y ALEFJÄLL, con precio exacto en pesos.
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
  core/        lógica pura y probada
    geometry.ts   transformaciones, huellas rotadas, choques exactos
    layout.ts     ubicación, imán, distancias a muros
    rig.ts        ergonomía: ojo, pantallas, parlantes (lo usan la escena y las reglas)
    acoustics.ts  RT60 por bandas (Sabine / Eyring)
    lighting.ts   iluminancia en el plano de trabajo
    rules.ts      validación técnica
  data/        catálogo con fuentes, estilos y perfiles
  scene/       escena 3D: materiales, cuarto, modelos, pantallas, cotas, visor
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
