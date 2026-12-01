# Estudio de Setups AV Taller

**Demo en vivo: [avelez2439.github.io/avtaller-setup-studio](https://avelez2439.github.io/avtaller-setup-studio/)**

Configurador 3D en el navegador para diseñar espacios de **simracing**, **gamer**, **oficina** y **estudio**: el cuarto, el mobiliario, las pantallas, el audio, la iluminación, la acústica y el clima, con validación técnica y presupuesto en vivo.

El configurador es también un embudo comercial: muestra en cada setup qué parte del presupuesto es producto fabricado por AV Taller (escritorios, cockpits, repisas de monitores, bandejas, muros de listones, bibliotecas, boiserie).

![Perfil Estudio: escritorio AV Taller en roble, muro de listones y piso en espiga](docs/img/estudio.png)

> **In English.** An open-source, browser-based 3D configurator for simracing, gaming, home-office and studio setups. Unlike brand configurators (Corsair, BuildCores, Fanatec), it models the whole room — furniture, screens, audio, lighting, acoustics, climate and finishes — and validates the design with real engineering: ergonomics from the user's height, simracing field of view, stereo triangle, octave-band acoustics (Sabine/Eyring), illuminance from real lumens, desk load and electrical capacity. It runs entirely client-side (Vite + TypeScript + Three.js), exports glTF/GLB to Unreal, D5, Twinmotion and Blender, generates PDF quotes, and keeps its business logic pure and unit-tested in `src/core/`. The catalog is plain data (`src/data/catalog.ts`), so any maker, retailer or small studio can plug in their own products. Licensed under MIT; the documentation below is in Spanish.
>
> ```bash
> npm install && npm run dev   # http://localhost:5173
> npm test                     # rules, layout, acoustics, lighting, navigation
> ```

| Vista del usuario (Estudio) | Oficina |
| --- | --- |
| ![Vista del usuario en el perfil Estudio](docs/img/estudio-usuario.png) | ![Perfil oficina](docs/img/oficina.png) |

| Vista del piloto (Simracing) | Gamer |
| --- | --- |
| ![Vista del piloto: triple pantalla, volante y pedalera](docs/img/vista-piloto.png) | ![Perfil gamer](docs/img/gamer.png) |

## Qué hace hoy

**Gráficos**
- Render físico: iluminación ambiental con reflejos, oclusión ambiental (GTAO), antialiasing SMAA, sombras suaves y mapeo tonal AgX (respeta el color de maderas y piedras con luz cálida).
- **Reconstrucción por objeto** (como el LiveSync de D5): `src/core/sceneKeys.ts` da a cada objeto una ficha con todo lo que influye en su forma (y una al cuarto); la escena compara fichas y rehace solo lo que cambió. Mover la silla rehace la silla; cambiar un accesorio rehace el escritorio con lo que tiene encima; cambiar el piso rehace el cuarto. Probado contra la reconstrucción completa: misma imagen, píxel a píxel.
- **Rendimiento**: las sombras se calculan solo cuando cambia la escena (no al mover la cámara); mientras se orbita, desplaza o acerca en 3D se dibuja sin GTAO ni SMAA y al soltar sale el cuadro con toda la calidad; las miniaturas se generan solo con el catálogo abierto y tras 2,5 s sin tocar la escena, con codificación asíncrona (quedan guardadas hasta que cambien los modelos); las texturas definitivas también esperan a que la cámara pare; al arrastrar objetos del escritorio o del muro solo se reconstruye la escena (los paneles se actualizan al soltar); la música programa 1,2 s por adelantado para que una pausa no la corte. la escena aparece primero con texturas livianas y las definitivas (hasta 2048 px) se calculan en tajadas de 12 ms sin congelar la interfaz; los shaders se compilan en paralelo donde el navegador lo permite; cada cambio libera la memoria de video del cuarto anterior (geometrías, materiales, texturas y mapas de sombra); la resolución baja sola si el equipo no alcanza 22 cuadros por segundo; las miniaturas del catálogo se generan solo cuando entran en pantalla, en los momentos libres, y quedan guardadas en el navegador para la siguiente visita.
- Luces en unidades reales (lúmenes → candelas y nits): poner o quitar una lámpara cambia la escena en la misma proporción que el cálculo de lux.
- Materiales procedurales a escala real con color, relieve y rugosidad: duela de roble en tablas de 1,6 a 2,4 m con albura y vetas minerales, espiga húngara de 8 × 24 piezas, porcelanato 120 × 120 tipo piedra y 60 × 120 tipo cemento trabado a un tercio (junta de 2 mm, brillo satinado), microcemento, travertino, pintura a la cal, piedra almohadillada, ladrillo con despuntes, pañete, concreto, madera con veta y poro, tela, cuero, fieltro y aluminio cepillado.
- Luz de pantalla: cada monitor alumbra el escritorio según su contenido (documento claro o juego oscuro), y las lámparas de escritorio proyectan sombra.
- Acabados elegibles por separado: piso y muro de fondo (incluye muro completo de listones de roble sobre fieltro); cambian también la acústica y la luz reflejada.
- Modelos detallados: cockpit en perfil de aluminio 40×80 con ranuras, butaca envolvente, base directa, volante y pedalera; sillas con respaldo curvo y malla; pantallas curvas 1000R; escritorios elevables con columnas telescópicas; bibliotecas y repisas con decoración moderna acorde a la escena (libros blancos, negros y en los tonos del estilo, lomos minimalistas, piezas escultóricas y fotos en blanco y negro): libros instanciados con lomo impreso (bandas, título y sello), bloque de páginas y colecciones del mismo tono, pilas acostadas, libros recostados y sujetalibros, cerámicas torneadas, marcos con foto, piedras apiladas, velas, canastas tejidas en el Kallax y pothos que cae por el borde; muros de listones, espuma, hexágonos de fieltro PET (con color de acento) y fieltro PET ranurado en V; parlantes por marca con woofer real (suspensión, cono curvo y tapa), tweeter con guía de onda, puerto y perilla (KEF Uni-Q coaxial, Kanto con aramida amarilla, Audioengine, Edifier con anillo de luz); lámparas articuladas con resortes, tensores y pantallas torneadas (Tolomeo, Type 75, Dyson con tubo de cobre); brazo de micrófono de doble varilla con resortes y araña; cámara web con pinza; torre con ventiladores, gráfica y memorias a la vista; UPS, aire portátil con manguera corrugada y ventilador de torre; teclados con teclas instanciadas, mouse esculpido con ala de pulgar, Stream Deck con íconos, audífonos con almohadillas, tapetes de fieltro, corcho o cuero, repisas de monitores, lámparas de escritorio con foco real, barras Hue que bañan el muro, cargador, organizador y planta.
- Cuatro vistas: 3D, planta, **vista del usuario** (desde sus ojos) y **recorrido en primera persona**: se camina por el cuarto con joystick en el celular o W A S D en el computador, sin atravesar muros ni muebles. **En Recorrer también se edita, como en D5**: clic en un objeto lo selecciona y se arrastra; el manipulador (flechas, disco y anillo) funciona igual que en 3D; clic derecho o arrastrar en vacío mira alrededor; clic en piso, muro o techo abre sus acabados; R gira y Supr quita. **Q / E** bajan y suben la cámara (de 30 cm del piso hasta el techo), la **rueda** cambia la velocidad (×0,25 a ×4) y **Mayús** corre.
- **Celular como juego**: 3D a pantalla completa, barra inferior (Catálogo, Espacio, Validar, Presupuesto) con hojas deslizables, barra de acciones del objeto seleccionado (girar 15°, mover con flechas de 5 cm que repiten al mantener, ficha, quitar), vibración al tocar, aviso al agregar y guía de gestos la primera vez.
- **Navegación tipo D5 Render.** Computador: clic izquierdo selecciona y arrastra; clic derecho orbita alrededor del punto bajo el cursor (se marca en pantalla); rueda acerca hacia el cursor sin tope; botón central desplaza; clic derecho + W A S D vuela (Q/E bajar y subir, Mayús rápido, rueda cambia la velocidad); F o doble clic enfoca el objeto. Celular: un dedo orbita alrededor del punto tocado, dos dedos desplazan y el pellizco acerca hacia el centro de los dedos; doble toque enfoca. Las vistas cambian con transición suave y la cámara se queda donde el usuario la deja.
- En pantalla táctil el primer toque selecciona y el arrastre posterior mueve: así no se corren muebles por accidente.
- **Manipulador tipo D5** sobre el objeto seleccionado: flechas por eje, disco para mover libre y anillo para girar (imán de 5 cm y 15°). Funciona en el piso, en los muros (a lo largo y en altura) y **sobre el escritorio**: teclado, mouse, tapete, lámpara, planta y demás accesorios se mueven y giran a mano, con botón para volver a la posición ergonómica. Una etiqueta muestra la medida mientras se arrastra.
- **Paneles recortables**: arrastrando sus bordes o escribiendo ancho, alto y altura desde el piso. Los de listones se cortan en módulos de 4 cm; el área recalcula la acústica y el precio (a medida en proporción, de tienda por paquetes).
- **Convivencia de objetos**: al agregar algo que ya existe (tapete, silla, teclado, escritorio…) pregunta *Reemplazar* (conserva el lugar, la posición a mano y el tono), *Conservar ambos* o *Cancelar*. Los tapetes se apilan (el último queda encima) y cada objeto se apoya sobre el tapete más alto que tenga debajo. Lo automático del escritorio se corre al lugar libre más cercano si choca con la repisa, las bases de pantalla, los parlantes o algo ubicado a mano. Los paneles nuevos buscan un tramo libre del muro (sin quedar detrás de bibliotecas) y la cabeza de la lámpara de pie no puede quedar sobre las pantallas. Reglas que avisan cuando algo queda tapado o encimado.
- **Tonos**: madera, fieltro y pintura por objeto (paneles, boiserie, tapetes y piezas AV Taller) y para el piso, el muro de fondo y la pintura de muros.
- **Interfaz con el espacio primero**: en pantallas grandes el 3D ocupa toda la ventana; riel de herramientas a la izquierda (Catálogo, Espacio, Validar, Presupuesto) con paneles flotantes que se abren a pedido, perfil en un menú, vistas arriba al centro, indicadores en píldoras y ficha del objeto compacta con los ajustes plegados. La ayuda de navegación queda tras el botón «?».
- **Hora del día**: el sol real según la hora (5:00 a 19:00), el mes, la ciudad (latitud) y hacia dónde mira el cuarto; animación del día, color del sol según su altura, noche con solo las lámparas, y la luz natural del cálculo según la hora.
- **Espuma acústica realista**: cuñas de crestas redondeadas, textura de celda abierta y tono por módulo.
- **Cortinas y persianas** en cada ventana: lino en onda perfecta y blackout (riel al techo, caen al piso, 15 cm más anchas a cada lado), enrollable screen 5 % y veneciana de madera; apertura, color, precio por m², luz que dejan pasar, absorción acústica y control de contraluz.
- **Color de la luz**: al seleccionar una luminaria, blancos cálido, neutro y frío, de 2.200 a 6.500 K, brillo y rueda de color en las luminarias de color; cuenta en la iluminancia.
- **Sol por la ventana**: con vanos vidriados, los muros y el techo proyectan sombra (aunque estén cortados para la cámara) y el sol entra solo por el vidrio, con la sombra de los marcos y las cortinas.
- **Listones de madera real**: el roble AV Taller con veta distinta en cada listón; opción en WPC, parejo como el producto.
- **Cualquier objeto en cualquier mueble**: lo de piso se apoya solo al arrastrarlo sobre otro mueble (el PC sobre el escritorio, una planta sobre la cajonera) o desde *Apoyado sobre* en la ficha; los accesorios de escritorio (impresora, lámpara, planta, organizador…) se llevan a otro mueble o al piso y vuelven al escritorio con un botón.
- **Escala de los cuadros**: de 50 % a 250 % sin deformarse, con tamaños rápidos y la medida resultante; el precio crece con el área.
- **Iluminación empotrada**: ojos de buey fijo, orientable, sin marco y bañador de pared, y rieles magnéticos empotrados de 1 y 2 m con módulos encajables (spot, lineal, rejilla de 6 focos y colgante); aro o perfil blanco o negro, y cada luminaria se arrastra por el techo y alumbra desde su punto.
- **Monitores detallados**: bisel fino, vidrio negro del borde inactivo, mentón con logo y luz, carcasa trasera con lomo, placa VESA con tornillos, rejillas de ventilación, curvos con bisel y tapas, y bases por marca con cuello, canal de cables y articulación.
- **Puertas y EKET en chapa de madera**: puerta de entablerado con largueros, travesaños, tableros rehundidos con moldura, jamba y contramarco perfilado, tres bisagras y manija de palanca con bocallave; en chapa de roble, nogal o roble negro, o lacada (blanco, gris, negro o cualquier color). El EKET en chapa de nogal satinada con tapacanto y junta, o blanco lacado mate.
- **PC**: torre del cliente con frente de malla, vidrio templado, placa base, gráfica con disipador, memorias y disipador de aire; y dos PC gamer de doble cámara (blanco y negro) con vidrio panorámico, refrigeración líquida de 360 mm y nueve ventiladores, iluminados por dentro con un solo color a elegir.
- **Fondos de pantalla**: siete fondos al estilo de los setups de Instagram (ondas cálidas, montañas al anochecer, bosque con niebla, Tokio lofi, aurora oscura, synthwave y cockpit de carreras), uno por perfil o elegido en la ficha del monitor; con varias pantallas se extiende de punta a punta, y la luz que echa al escritorio sigue el tono de la imagen.
- **Color de ventanas**: el marco de ventanas y puertas-ventana se elige entre blanco, negro mate, grafito, champaña, bronce o roble, o en cualquier color con el selector libre; la alfajía de la ventana, en piedra clara, mármol, travertino, granito negro, roble o pintada del color que se quiera.
- **Tapetes**: 16 modelos y tamaños, entre ellos IKEA STOCKHOLM (rayas tejidas a mano), LOHALS (yute), VINDUM y ÅDUM (pelo largo), LANGSTED y STOENSE (pelo corto) y TIPHEDE (algodón), un tapete de lana con borde y un protector transparente para la silla; colores elegibles y absorción acústica según el tipo (el pelo largo absorbe más).
- **Arte de pared**: *Serie Circuitos* de fotografías de autor generadas con IA (parque, bosque y puerto, y un monoplaza sin patrocinadores), presentada como edición limitada AV Taller con paspartú de galería y placa de latón grabada con título y numeración; y *Serie Cine* de ilustraciones originales en estilo serigrafía. Sin texto, marcas, logos ni firmas; marco negro, roble o blanco con vidrio.
- **Altura del escritorio**: deslizador en la ficha con atajos *Sentado* y *De pie* según la estatura; los elevables se mueven dentro del rango de su motor y los de AV Taller se fabrican entre 60 y 110 cm (los comerciales fijos conservan su altura). De pie, el ojo, las pantallas y la ergonomía pasan a esa postura.
- **Copiar y pegar**: Ctrl + C copia el objeto seleccionado (con su tono, luz y medidas) y Ctrl + V lo pega al lado sin chocar, encadenando copias; Ctrl + D duplica de una vez (⌘ en Mac). En celular, botón *Duplicar*.
- **Guardar y compartir**: el diseño en curso se guarda solo en el navegador y se recupera al recargar; *Mis diseños* guarda versiones con nombre (cliente o proyecto); *Copiar enlace* comprime el diseño en la URL (`#d=…`, sin servidor) para enviarlo, y *Abrir* acepta un enlace o código pegado. Los productos que ya no existan en el catálogo se descartan con aviso.
- **Presupuesto en PDF**: portada con la vista 3D, la vista desde el puesto, los indicadores técnicos y el total; detalle por familia con marca, medidas y precio; validación técnica y notas. Texto vectorial en Poppins y Lora incrustadas, con enlace para abrir el diseño.
- **Catálogo por niveles con miniaturas**: primero las familias en mosaicos; al entrar, los productos con su miniatura (el mismo modelo 3D fotografiado solo, sobre fondo de estudio), nombre, marca y precio; tocar uno abre su ficha con la imagen grande, medidas y enlace al fabricante. Lo que no sirve se oculta (*No me sirve*) y se puede volver a mostrar. Paneles flotantes: se mueven por su título y se cambian de tamaño desde la esquina; se recuerda su posición.
- **Acabados por superficie**: se toca el piso, un muro o el techo en el 3D y una tarjeta muestra sus acabados con la textura real (miniaturas), sus tonos y, en los muros, *Aplicar a los cuatro muros*. Cada muro tiene su acabado y la acústica lo suma muro por muro.
- **Materiales a escala real**: caliza en sillares (hiladas de 30 cm, piezas de 40 a 80 cm, cara aserrada), piedra laja apilada (tiras de 3 a 10 cm), concreto a la vista con tableros de 120 × 60 cm y pasadores, ladrillo tolete 24,5 × 5,5 cm, todo en 1024 px.
- **Pantallas con imán y bisagras**: la pantalla principal se arrastra y gira con toda la cadena; las demás quedan pegadas por el costado y solo giran sobre su bisagra (5° con imán, o el ángulo escrito en la ficha). Los brazos, bases y parlantes siguen a la cadena; un botón vuelve al arco automático hacia el ojo.
- **Puertas, ventanas y puertas-ventana** que abren el muro de verdad (también en el corte a 30 cm): ancho, alto y antepecho editables, carpintería, vidrio, alféizar, arco de giro y luz natural que entra. Reglas de contraluz o reflejos según dónde quede la ventana respecto a la pantalla, y de puerta bloqueada.
- **Techo** liso, en listones de madera, en concreto a la vista o con buña perimetral y luz indirecta; se ve desde adentro y cuenta en la iluminación.
- **Objetos en los cuatro muros**: paneles, boiserie, decoración, puertas y ventanas en fondo, derecho, frontal e izquierdo.
- **Cuatro muros con corte según la cámara**: los muros que quedan entre la cámara y el espacio se ven *ocultos*, *cortados a 30 cm* (con canto de corte, como una planta-corte) o *transparentes*, a elección del usuario (Espacio › Herramientas o el botón junto a las vistas). Al girar el modelo aparecen los muros de atrás; en Vista del usuario y Recorrer los cuatro quedan completos.
- **Sillas por referencia**: Aeron (malla Pellicle con marco, PostureFit y base curva), Embody (columna con costillas y matriz de píxeles), Gesture (tapizada, carcasa trasera y brazos 360°), ergonómica con cabecero y básica de malla; bases con rodachinas encapuchadas y fuelle.
- **Plantas realistas**: hojas con silueta, nervaduras y perforaciones (monstera, ficus lyrata, zamioculca, pothos colgante), curvadas en la vena y caídas en la punta; materas de revolución con tierra y piedras.
- **Impresoras con medidas de fábrica** (Brother, Epson, Canon, HP, Kyocera): van a un rincón del escritorio y su peso cuenta en la carga.
- **Parlantes independientes**: cada uno se mueve por separado, siempre girado hacia el oído; en automático no se cruzan con las pantallas y hay regla si se fuerza.
- **Escritorios largos y a medida**: de línea hasta 246 cm (UPLIFT V3 203 × 76, KARLBY 246 sobre cajoneras ALEX) y cinco escritorios AV Taller a medida —roble con caballetes (120–360 cm), nogal con marcos de acero (140–400 cm), flotante anclado al muro (100–400 cm), con cajoneras (160–340 cm) y elevable (140–240 cm)— con largo y fondo editables, botón *De muro a muro* y precio de 40 % fijo más tablero por área.
- **Muros por capas**: zócalo de 8 cm (se puede quitar), paneles *sobre el zócalo* o *desde el piso* (el zócalo se corta detrás), y boiserie de 90 cm por defecto (60–150 cm) que recorta los paneles del mismo muro sin mover su borde superior; si se quita el boiserie, el panel recupera su tamaño. El área recortada recalcula precio y acústica.
- **Decoración de muro** (Vestaboard, repisa con libros, lámpara dona) que se mueve a lo largo y en altura y se cuelga sobre los paneles; soportes de parlante que levantan los parlantes; la pantalla dominante queda centrada al frente.
- Modo de calidad rápida para celulares.

**Precisión**
- Fuente (ficha o tienda) en 99 de 149 productos, incluido el equipo de los perfiles Urbano oscuro y Creador (LG UltraGear 45" OLED, KARLBY/UPPSPEL, Edifier QR65, Mode SixtyFive, Lofree Hyzen, Meirro, Vestaboard, BALOLO): UPLIFT V3, Aeron, Embody, Gesture, LG 27GP850, Odyssey G5 y G9, ViewFinity S9, Studio Display, UltraSharp, Ergotron LX, MX Keys S, MX Master 3S, Keychron Q1 Max, Grovemade, Oakywood, Orbitkey, ScreenBar Halo, Hue Play, Dyson Solarcycle, Anglepoise, Audioengine, KEF LSX II, APC, Midea, Tolomeo…
- Rotación libre en grados y choques exactos entre huellas rotadas (teorema del eje separador).
- Posición numérica: distancia libre a los muros izquierdo y de fondo, y giro; imán de 5 cm y 15°.
- Cotas en 3D: cuarto, objeto seleccionado, distancias a muros, altura del ojo y distancia ojo–pantalla.
- Ergonomía calculada con la estatura del usuario: altura de asiento y tablero, escritorio elevable que se ajusta solo, borde superior de pantalla respecto al ojo, distancia de lectura, paso detrás de la silla.
- Accesorios ubicados por ergonomía: teclado a 10 cm del borde con la fila guía a la altura del codo (el escritorio o la silla compensan su altura), mouse al lado, tapete debajo; la repisa sube pantallas y parlantes; lámpara, planta, organizador y cargador en rincones libres.
- Simracing: ojo según butaca reclinada, pantallas en arco tangentes a la vista, FOV real (incluye curvatura) y giro de las pantallas laterales.
- Audio: triángulo estéreo y separación del muro.
- Acústica por bandas de octava (125–4000 Hz) con Sabine/Eyring y alerta de graves.
- Iluminación por geometría: panel cenital lambertiano, lámparas como fuentes puntuales, lámpara de escritorio con haz de 50°, luz de fondo detrás de la pantalla, componente reflejada y luz de tarea regulable.

**Negocio**
- Seis perfiles precargados (Simracing, Gamer, Oficina, Estudio, **Urbano oscuro** —muros oscuros, nogal y plantas— y **Creador**, escritorio de nogal con pantalla 6K), 8 estilos, 8 pisos, 8 muros de fondo y catálogo de 149 productos en 15 familias.
- Productos elegidos a partir de los referentes de setups elegantes: ver [docs/REFERENTES.md](docs/REFERENTES.md).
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
    rig.ts        ergonomía: ojo, pantallas, parlantes y accesorios (lo usan la escena y las reglas)
    coexist.ts    convivencia: reemplazar o conservar, tapetes apilados, lugar libre, muros y volúmenes altos
    walls.ts      paneles recortables: medidas, área y precio
    acoustics.ts  RT60 por bandas (Sabine / Eyring)
    lighting.ts   iluminancia en el plano de trabajo
    rules.ts      validación técnica
  data/        catálogo con fuentes, estilos y perfiles
  scene/       escena 3D: materiales, cuarto, modelos, pantallas, accesorios de escritorio, cotas, visor
    nav.ts        navegación de cámara tipo D5 (orbitar, mirar, desplazar, acercar, transiciones), con pruebas
  ui/          paneles: catálogo, validación, presupuesto, indicadores
  main.ts      arranque y eventos
docs/
  ROADMAP.md     plan de trabajo
  REFERENTES.md  creadores, productos de moda, tendencias y oportunidades para AV Taller
```

## Música de fondo: radio lo-fi

El botón **Música** de la barra superior pone una radio lo-fi original compuesta en vivo con Web Audio. El planificador (`src/core/lofi.ts`, puro y con pruebas) arma temas de 2 a 3 minutos con forma de canción (intro, A, B, quiebre con filtro "bajo el agua" y salida) y los encadena en tonalidades vecinas (quintas o relativas) y tempos cercanos (70–86 BPM), cambiando en cada tema la progresión (10 de jazz), la batería (6 con swing, notas fantasma y remates), el estilo de acordes (bloque, quebrado o golpes), el instrumento (piano eléctrico, piano de fieltro o cuerdas pulsadas) y el motivo melódico. El motor (`src/audio/music.ts`) suma vinilo, cinta, reverberación y eco. Las pruebas simulan tres horas de radio sin repetir un tema. Cada tema tiene nombre (por ejemplo, "Café de nogal · Re♭ · 73 BPM") y se puede saltar al siguiente. No usa archivos, internet ni música con derechos de autor.

## Versión para el computador (un solo archivo)

`npm run build:local` genera `dist-local/AVTaller-Estudio.html`: código, estilos, fuentes, imágenes y módulos diferidos incrustados en un solo HTML (unos 5 MB) que se abre con doble clic en Chrome o Edge, sin servidor ni internet (los navegadores no cargan módulos JS sueltos desde `file://`). Sirve para ensayar la app antes de publicarla y para llevarla en un portátil.

## Render con IA

**Guardar y compartir → Render con IA** toma una captura limpia de la vista actual (sin cotas ni selección) y arma un prompt en inglés con los datos reales del diseño: acabados de piso, muros y techo con su color, cada producto con marca y modelo, la luz del día según la hora y la ventana, la temperatura o color de cada luminaria y la cámara. La primera instrucción le pide a la IA conservar geometría, encuadre y objetos; la segunda, dibujar cada objeto como el producto real (marca, modelo, rasgos y medidas de `src/data/looks.ts`, que una prueba exige para todo el catálogo) y no como uno genérico. El prompt fija la proporción de la captura para que la IA no la recorte. Se usa con Gemini (Nano Banana), ChatGPT (GPT Image), Seedream o Magnific adjuntando la captura como imagen de referencia. La lógica está en `src/core/renderPrompt.ts`, con pruebas.

## Exportar a Unreal, D5, Twinmotion o Blender

En **Guardar y compartir → Descargar modelo 3D** sale un `.zip` con el modelo `.glb` (glTF 2.0 binario, el estándar abierto de Khronos, validado sin errores con el glTF Validator), `LEEME.txt` con los pasos para abrirlo y `objetos.csv` con el inventario (medidas, marca, precio y fuente). Va en ZIP porque el visor de artefactos de Claude solo deja descargar ciertos formatos; las descargas (PDF y modelo) pasan por su confirmación.

- **Todo en un archivo**: geometría en metros con Y hacia arriba, materiales PBR (color, relieve, rugosidad, metal, laca y terciopelo), texturas hasta 2048 px (JPEG; PNG en las hojas con recorte) y lámparas con su brillo emisivo.
- **Texturas a escala real**: las repeticiones se pasan a las coordenadas UV, así la duela, la espiga o el ladrillo llegan con su tamaño correcto aunque el programa no lea `KHR_texture_transform`.
- **Ficha de cada objeto** en los *extras* del nodo (Blender: propiedades personalizadas; Unreal: metadatos): `avtaller_id`, producto, marca, familia, montaje, medidas en m, precio en USD, si es estimado y la fuente. La raíz lleva perfil, fecha, versión y medidas del cuarto.
- **Nombres legibles**: "Muro de fondo", "Piso", "Logitech MX Keys S", "Duela de roble #b08a62"…
- Se exporta solo lo construido: sin cotas, retícula, cortes de muro, paisaje de ventana ni luces (cada motor ilumina a su manera).

**Unreal Engine 5**: arrastrar el `.glb` al Content Browser o *File → Import Into Level* (Interchange). Crea instancias de material glTF que se pueden reemplazar por materiales propios.
**D5 Render**: *Importar modelo* con glTF/GLB en las versiones recientes. Si la versión instalada no lo acepta, abrirlo en Blender (gratis) y exportar FBX.
**Twinmotion / Blender**: importar glTF directamente.

## Datos y advertencias

- Precios: referencia de Amazon EE. UU. o de la tienda del fabricante (fuente en cada producto) o estimados (≈). Los productos AV Taller están por costear con el esquema de costeo de AV Taller.
- Las reglas usan valores de diseño de referencia (circuito de 15 A a 120 V, Sabine, lúmenes, BTU). Deben validarse con RETIE, la norma de iluminación de puestos de trabajo y un cálculo térmico antes de usarse con clientes.
- Las constantes viven en `src/core/rules.ts` (objeto `K`) para ajustarlas en un solo lugar.

## Licencia

Código bajo licencia [MIT](LICENSE). Las fuentes Poppins y Lora van con su licencia SIL OFL 1.1 (ver [NOTICE.md](NOTICE.md)). El nombre y la marca AV Taller no se licencian: quien haga un fork no puede presentarse como AV Taller.

© AV Taller · Arquitectura, Diseño y Construcción · Medellín
