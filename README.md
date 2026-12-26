# MisterTools

Ayudante para [Mister Fantasy](https://mister.mundodeportivo.com). Se carga desde un marcador y añade información a las pantallas de Mister: titularidades, rivales, cláusulas, evolución de valores y un planificador de fichajes.

**Solo lee.** No puja, no vende y no toca cláusulas: el código solo puede pedir cuatro consultas de lectura (`PERMITIDAS` en `src/nucleo/red.js`).

## Instalación

Crea un marcador con esta dirección y púlsalo con Mister abierto:

```
javascript:(()=>{const s=document.createElement('script');s.src='https://eduardmister.github.io/mtools2/mistertools.min.js';document.body.append(s)})()
```

Aparece un botón redondo arriba, en el centro. Al recargar la página hay que volver a pulsar el marcador.

## Qué hace

- **Filas de jugadores**: cambio de valor de hoy, cláusula, titularidad, próximo rival y dificultad, y días para recuperar lo que se paga de más. El botón «i» abre el detalle con la curva de valor.
- **Alineación**: titularidad, puntos, mercado o riesgo sobre cada jugador, resumen del once y avisos.
- **Inicio**: beneficio de cada venta que aparece en el feed.
- **Clasificación**: saldo y puja máxima de cada mánager. En «Evolución de la clasificación», la posición de cada uno por jornada.
- **Panel**
  - *Resumen*: saldo, avisos, jugadores que te pueden quitar y saldos de los rivales.
  - *Planificador*: si te llega para un jugador, a quién vender si no, cuánto recuperas bajando cláusulas, cómo queda el saldo y si su dueño podría contraatacar.
  - *Mercado*: quién sube, quién baja y a quién conviene vender.
  - *Historial*: ventas y clausulazos de cada mánager.
  - *Ajustes*: tema, margen de deuda, indicadores y copias de datos.

## De dónde salen los números

| Dato | Cómo se calcula |
|---|---|
| Puja máxima | La que da Mister. Si no se conoce: saldo + margen de la liga × valor del equipo (sale como «est.») |
| Cláusula mínima | 1,5 × el mayor entre valor, precio de compra y 666.667 € |
| Bajar una cláusula | Devuelve el 20 % de lo que se reduce |
| Subirla un tramo | Cuesta el 20 % de la base y suma media base |
| Oferta de Mister | Entre el 95 % y el 105 % del valor |
| Lesión, duda, sanción y blindaje | Mister, al leer la ficha o la lista; lo que falte, FutbolFantasy |
| Próximo rival | Mister, al pulsar «Actualizar datos»; si no, FutbolFantasy |
| Titularidad | FutbolFantasy, una vez al día |
| Saldo con pujas | Lo que te queda si ganas las pujas que ya has hecho. Es el que usa el planificador |
| Rec. | (cláusula − valor) ÷ subida media diaria de la última semana |

Las reglas están en `src/config.js`. El orden de «A quién vender» es una guía, no una predicción.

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
