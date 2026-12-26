# MisterTools

Ayudante para [Mister Fantasy](https://mister.mundodeportivo.com). Se carga desde un marcador y añade información a las pantallas de Mister: titularidades, rivales, cláusulas, evolución de valores, el mejor once para la jornada, a quién fichar y a quién vender, cuánto pujar, a quién conviene proteger y qué ha cambiado en la liga desde la última vez.

**Solo lee.** No puja, no vende y no toca cláusulas: el código solo puede pedir cuatro consultas de lectura (`PERMITIDAS` en `src/nucleo/red.js`) y la pantalla «Mercado».

## Instalación

Crea un marcador con esta dirección y púlsalo con Mister abierto:

```
javascript:(()=>{const s=document.createElement('script');s.src='https://eduardmister.github.io/mtools2/mistertools.min.js';document.body.append(s)})()
```

Aparece un botón redondo arriba, en el centro. Al recargar la página hay que volver a pulsar el marcador.

La primera vez tarda menos de un minuto en leer tu liga. Después se pone al día sola cuando la usas, si los datos tienen más de 6 horas o ha cambiado el mercado. En cada lectura completa el historial de 30 jugadores más, hasta tener el de toda la liga. Se puede apagar en *Ajustes* y leer solo con «Actualizar datos».

## Qué hace

- **Filas de jugadores**: cambio de valor de hoy, lo que sumaría a tu once, cláusula, titularidad, próximo rival y dificultad, días para recuperar lo que se paga de más y lo que se espera que cambie su valor en 7 días. El botón «i» abre el detalle, con la curva de valor, la previsión a 7 y 14 días y, si está libre, cuánto pujar.
- **Alineación**: titularidad, puntos, mercado o riesgo sobre cada jugador, resumen del once y avisos. Si hay un once mejor para la jornada, dice cuál y qué cambios hacer.
- **Inicio**: beneficio de cada venta que aparece en el feed.
- **Clasificación**: saldo, puja máxima y valor total (VT) de cada mánager. En «Evolución de la clasificación», la posición de cada uno por jornada.
- **Panel**
  - *Resumen*: saldo; novedades desde la última vez que lo miraste (clausulazos, pujas ganadas y perdidas, lesiones, fichajes, cláusulas cambiadas y ventas); avisos; mejor once; lo mejor del mercado de hoy; a quién proteger subiendo su cláusula, y saldos de los rivales. Si hay novedades sin ver, el botón redondo lleva un punto rojo.
  - *Planificador*: cuánto pujar por un jugador y lo que suele pagar de más cada rival, si te llega, a quién vender si no, cuánto recuperas bajando cláusulas, cómo quedan el saldo y tu once, y si su dueño podría contraatacar.
  - *Mercado*: a quién fichar y a quién vender, para puntuar más o para ganar dinero, y quién sube y quién baja hoy.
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
| Lesión, duda, sanción y blindaje | Mister, al leer la ficha o la lista; lo que falte, FutbolFantasy |
| Próximo rival | Mister, al pulsar «Actualizar datos»; si no, FutbolFantasy |
| Titularidad | FutbolFantasy, una vez al día |
| Cuánto pujar | Lo que se pagó en tu liga por los 30 fichajes más parecidos en precio de salida y en lo que había subido el jugador en tres días. La puja justa habría ganado la mitad; la equilibrada, tres de cada cuatro; la fuerte, nueve de cada diez |
| Puntos esperados | Media × titularidad. La media se acerca a la de su puesto como si hubiera jugado 10 partidos normales más: con pocos partidos engaña. Contra los tres primeros se resta, mucho más a defensas y porteros que a delanteros; en casa se suma algo |
| Riesgo de una cláusula | Probabilidad de que te lo quiten en un mes: a cuántos de valor y evolución parecidos se han llevado tus rivales, entre los que hay, si pueden pagarlo |
| Puntos menos sin él | Lo que bajaría tu mejor once en una jornada normal |
| Fichar por puntos | Lo que ganaría tu mejor once en una jornada normal, contando a quién tendrías que vender (al 95 % de su valor) para no empezarla en negativo: los que menos se notan y, a igualdad, por lo justo. Se miran los que están en el mercado y todas las cláusulas, si están abiertas; no salen lesionados ni blindados |
| Previsión de valor | Lo que hicieron después los que un día cambiaron como hoy él: 301 jugadores de Mister, 27.501 casos de septiembre a diciembre de 2026. En fechas que no se usaron para calcularla, a 7 días acertó si subía o bajaba 86 de cada 100 veces, con un error mediano del 3,6 %; a 14 días, 78 y 9,9 %. Solo para los que valen más de 300.000 €: en los más baratos el cambio de hoy no dice nada |
| Fichar por dinero | Lo que se espera que valga en 7 días menos lo que cuesta hoy. De 245 fichajes a Mister de una liga real, los que salían con ganancia valían más de lo pagado una semana después 3 de cada 4 veces; los demás, 1 de cada 5 |
| Novedades | Se comparan dos lecturas completas de la liga: la última y la que había cuando viste las anteriores. Empiezan con la segunda lectura |
| Saldo con pujas | Lo que te queda si ganas las pujas que ya has hecho. Es el que usa el planificador |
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

Los datos se guardan en el navegador, por separado para cada liga en la que juegues. Si subes una copia desde *Ajustes → Compartir entre dispositivos*, `datos.json` queda **público** en este repositorio, con los nombres, saldos y movimientos de tu liga. El token de GitHub se guarda en el navegador, al alcance de la web de Mister: usa uno que solo pueda escribir en este repositorio y que caduque.
