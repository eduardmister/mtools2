# MisterTools

Ayudante para [Mister Fantasy](https://mister.mundodeportivo.com). Se carga desde un marcador y añade información a las pantallas de Mister: titularidades, rivales, cláusulas, evolución de valores, el mejor once para la jornada, a quién fichar y a quién vender, de uno en uno o con un plan de varios a la vez, cuánto pujar, a quién conviene proteger y qué ha cambiado en la liga desde la última vez.

**Solo lee.** No puja, no vende y no toca cláusulas: el código solo puede pedir cuatro consultas de lectura (`PERMITIDAS` en `src/nucleo/red.js`) y la pantalla «Mercado».

## Instalación

Crea un marcador con esta dirección y púlsalo con Mister abierto:

```
javascript:(()=>{const s=document.createElement('script');s.src='https://eduardmister.github.io/mtools2/mistertools.min.js';document.body.append(s)})()
```

Aparece un botón redondo arriba, en el centro. Al recargar la página hay que volver a pulsar el marcador.

### En el iPhone, sin tocar el marcador

Con la extensión gratuita [Userscripts](https://apps.apple.com/app/userscripts/id1463298887), MisterTools se carga solo cada vez que se abre Mister en Safari:

1. Instala Userscripts, ábrela una vez y actívala en *Configuración → Apps → Safari → Extensiones*, con permiso para `mister.mundodeportivo.com`.
2. Abre en Safari [mistertools.user.js](https://eduardmister.github.io/mtools2/mistertools.user.js), toca el icono de la extensión y elige instalar.
3. Abre Mister en Safari, abre ahí la ventana de Userscripts (hasta entonces el archivo nuevo no se activa), permite siempre `mister.mundodeportivo.com` si lo pide y recarga la página.
4. Desactiva la precarga del mejor resultado en *Configuración → Apps → Safari*: con ella, a veces [la extensión no se ejecuta](https://github.com/quoid/userscripts/issues/977).
5. Para tener un icono: con Mister abierto en Safari, *Compartir → Añadir a pantalla de inicio*, con «Abrir como app web» **desactivado**.

El archivo carga siempre la última versión publicada: no hay que volver a instalarlo. El marcador sigue sirviendo, y si MisterTools ya está cargado abre su ventana.

La primera vez tarda menos de un minuto en leer tu liga. Después se pone al día sola cuando la usas, si los datos tienen más de 6 horas, ha cambiado el mercado o hay una versión nueva. En cada lectura completa el historial de 30 jugadores más, hasta tener el de toda la liga. Se puede apagar en *Ajustes* y leer solo con «Actualizar datos».

## Qué hace

- **Filas de jugadores**: cambio de valor de hoy, lo que sumaría a tu once, cláusula, titularidad, próximo rival y dificultad, días para recuperar lo que se paga de más y lo que se espera que cambie su valor en 7 días. En los que has pujado, cuántas pujas como la tuya habrían ganado. El botón «i», que en tus favoritos de Mister es una ★, abre el detalle, con la curva de valor, la previsión a 7 y 14 días y, si está libre, cuánto pujar. Desde ahí se puede ir a su ficha de Mister.
- **Alineación**: titularidad, puntos, mercado o riesgo sobre cada jugador, resumen del once y avisos. Si hay un once mejor para la jornada, dice cuál y qué cambios hacer.
- **Inicio**: en cada traspaso del feed, el valor de mercado del jugador (el del día antes en los fichajes y el del mismo día en las ventas). En las ventas, además, el beneficio, y en los fichajes y los clausulazos, cuánto se ha pagado de más.
- **Ofertas recibidas**: en cada una, qué parte de su valor te ofrecen y si conviene aceptarla o esperar. Al tocarlo sale el porqué, y lo que recuperas si antes bajas su cláusula.
- **Clasificación**: saldo, puja máxima y valor total (VT) de cada mánager. En «Evolución de la clasificación», la posición de cada uno por jornada.
- **Panel**
  - *Resumen*: saldo; novedades desde la última vez que lo miraste (clausulazos, pujas ganadas y perdidas, lesiones, fichajes, cláusulas cambiadas, ventas y todo lo que les pase a tus favoritos); avisos, también si una puja tuya se queda corta y cuánto haría falta; cuánto ha subido o bajado cada jugador tuyo hoy, en 3, en 7 o en 30 días, ordenados, y lo mismo con la plantilla de cada mánager; mejor once; lo mejor del mercado de hoy; a quién proteger subiendo su cláusula, y saldos de los rivales. Si hay novedades sin ver, el botón redondo lleva un punto rojo.
  - *Planificador*: los mejores planes de hoy, con hasta tres fichajes a la vez y paso a paso: qué puja retirar, a quién fichar y por cuánto, a quién vender y antes de cuándo, cómo quedan tu once y el valor de tu club, y los puestos en los que te quedas sin recambio. Para un jugador en concreto, cuánto pujar y lo que suele pagar de más cada rival, si te llega, a quién vender si no, cuánto recuperas bajando cláusulas, cómo quedan el saldo y tu once, y si su dueño podría contraatacar.
  - *Mercado*: a quién fichar y a quién vender, para puntuar más o para ganar dinero; quién sube y quién baja hoy, y tus favoritos de Mister (★): si están en venta, si te llega para su cláusula y si están lesionados o blindados.
  - *Historial*: ventas y clausulazos de cada mánager.
  - *Ajustes*: tema, margen de deuda, indicadores y copias de datos.

## De dónde salen los números

| Dato | Cómo se calcula |
|---|---|
| Puja máxima | La que da Mister. Si no se conoce: saldo + margen de la liga × valor del equipo (sale como «est.») |
| VT | Valor total del club: lo que vale el equipo más el saldo o, si está en negativo, menos lo que debe |
| Cláusula mínima | 1,5 × el mayor entre valor, precio de compra y 666.667 € |
| Bajar una cláusula | Devuelve el 20 % de lo que se reduce |
| Subirla un tramo | Cuesta el 20 % de la base y suma media base |
| Oferta de Mister | Entre el 95 % y el 105 % del valor |
| Aceptar o esperar | Compara la oferta con lo que Mister ofrecería de media la próxima vez (lo que valga entonces) y con lo que se espera que valga en 7 días. Aconseja esperar si se gana más de un 0,5 % de su valor. Solo mira el dinero |
| Lesión, duda y sanción | Mister, al leer la ficha o la lista; lo que falte, FutbolFantasy |
| Blindaje | La búsqueda de Mister sabe a quién se le puede pagar la cláusula. De los demás se lee la ficha, que dice hasta cuándo están blindados |
| Favoritos | Los que has marcado con la estrella de su ficha de Mister. MisterTools los lee, pero no los pone ni los quita |
| Próximo rival | Mister, al pulsar «Actualizar datos»; si no, FutbolFantasy |
| Titularidad | FutbolFantasy, una vez al día |
| Cuánto pujar | Lo que se pagó en tu liga por los 30 fichajes más parecidos en precio de salida y en lo que había subido el jugador en tres días. La puja justa habría ganado la mitad; la equilibrada, tres de cada cuatro; la fuerte, nueve de cada diez |
| Puntos esperados | Media × titularidad. La media se acerca a la de su puesto como si hubiera jugado 10 partidos normales más: con pocos partidos engaña. Contra los tres primeros se resta, mucho más a defensas y porteros que a delanteros; en casa se suma algo |
| Riesgo de una cláusula | Probabilidad de que te lo quiten en un mes: a cuántos de valor y evolución parecidos se han llevado tus rivales, entre los que hay, si pueden pagarlo |
| Puntos por jornada | Los esperados, de media, en las cinco próximas: con los rivales que le tocan a cada uno y sin contar la baja de esta semana. Los usan «Puntos menos sin él», «Fichar por puntos» y los planes; el mejor once, solo la próxima |
| Puntos menos sin él | Lo que bajaría tu mejor once |
| Fichar por puntos | Lo que ganaría tu mejor once, contando a quién tendrías que vender (al 95 % de su valor) para no empezarla en negativo: los que menos se notan y, a igualdad, por lo justo. Se miran los que están en el mercado y todas las cláusulas, si están abiertas; no salen lesionados ni blindados |
| Plan de fichajes | Entre todas las combinaciones de hasta tres de esos jugadores y las ventas que hacen falta para no empezar la jornada en negativo, la que más puntos suma. Los siguientes de la lista le cuestan a tu club al menos un 30 % menos cada uno. Tus pujas entran como un fichaje más: si no caben, el primer paso es retirarlas |
| Puja corta | La que está por debajo de la justa. «Tu puja gana 23 %»: de cada 100 pujas parecidas de tu liga, habría ganado 23 |
| Previsión de valor | Lo que hicieron después los que un día cambiaron como hoy él: 301 jugadores de Mister, 27.501 casos de septiembre a diciembre de 2026. En fechas que no se usaron para calcularla, a 7 días acertó si subía o bajaba 86 de cada 100 veces, con un error mediano del 3,6 %; a 14 días, 78 y 9,9 %. Solo para los que valen más de 300.000 €: en los más baratos el cambio de hoy no dice nada |
| Fichar por dinero | Lo que se espera que valga en 7 días menos lo que cuesta hoy. De 245 fichajes a Mister de una liga real, los que salían con ganancia valían más de lo pagado una semana después 3 de cada 4 veces; los demás, 1 de cada 5 |
| Novedades | Se comparan dos lecturas completas de la liga: la última y la que había cuando viste las anteriores. Empiezan con la segunda lectura. En el resto de la liga: lo pagado de más se cuenta sobre el valor del día antes; el beneficio de una venta, sobre la última compra de ese mánager, y el coste de subir una cláusula, un 20 % de la base por cada tramo de ×0,5 (al bajarla se recupera el 20 % de lo que baja). De tus favoritos se dice, además, si han salido al mercado, si ya te llega para su cláusula y si se lesionan o vuelven |
| Saldo con pujas | Lo que te queda si ganas las pujas que ya has hecho. Es el que usa el planificador |
| Compra | En tu plantilla, lo que pagaste por él la última vez y cuánto ha cambiado su valor desde entonces. «Inicial»: te tocó al empezar la liga |
| Rec. | (cláusula − valor) ÷ subida media diaria de la última semana |

Las reglas están en `src/config.js`. El orden de las ventas que propone el planificador es una guía, no una predicción.

Las pujas y el riesgo salen de lo que ha pasado en tu liga. Mientras no hay bastantes casos (15 fichajes o 10 clausulazos), se usan los de una liga real de 8 mánagers: 229 fichajes y 82 clausulazos de 2026.

## Desarrollo

Hace falta Node 22 o superior.

```
npm install
npm test          # reglas, lectura de datos y scraper
npm run demo      # réplica de Mister en http://localhost:4173, con una liga inventada
npm run build     # genera mistertools.min.js
```

`mistertools.min.js` se genera: los cambios van en `src/` y después `npm run build`. Al subirlo a `main`, GitHub Pages lo publica y el marcador carga la versión nueva.

- `src/dominio/` – reglas del juego y cálculos, sin navegador
- `src/nucleo/` – estado, lectura de respuestas de Mister y guardado
- `src/ui/` – lo que se ve
- `scraper/` – lee FutbolFantasy cada día (`.github/workflows/scraper.yml`) y genera `externo.json`, `clasificacion.json` e `historico.json`

Si FutbolFantasy cambia su web, el scraper conserva los últimos datos buenos y la ejecución sale en rojo en Actions. Para probarlo con páginas guardadas: `node scraper/scrape.js --desde carpeta --salida otra`.

## Privacidad

Los datos se guardan en el navegador, por separado para cada liga en la que juegues. Si subes una copia desde *Ajustes → Compartir entre dispositivos*, `datos.json` queda **público** en este repositorio, con los nombres, saldos y movimientos de tu liga. No lleva tus pujas ni tus favoritos: eso se queda en tu navegador. El token de GitHub se guarda en el navegador, al alcance de la web de Mister: usa uno que solo pueda escribir en este repositorio y que caduque.
