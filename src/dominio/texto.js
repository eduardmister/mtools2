/* Formato y lectura de textos. Sin DOM. */

const MINUS = '\u2212';
const miles = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
const vacio = (n) => n == null || Number.isNaN(n);

/** 12345678 -> "12.345.678 €" */
export const euros = (n) => {
  if (vacio(n)) return '—';
  if (!Number.isFinite(n)) return 'Sin límite';
  return (n < 0 ? MINUS : '') + miles.format(Math.abs(Math.round(n))) + ' €';
};

/** 12345678 -> "12,3 M" · 91000 -> "91 K" */
export const corto = (n) => {
  if (vacio(n)) return '—';
  if (!Number.isFinite(n)) return 'Sin límite';
  const a = Math.abs(n);
  const s = n < 0 ? MINUS : '';
  // 999.600 no debe salir como "1000 K"
  if (a >= 999_500) return s + decimal(a / 1e6) + ' M';
  if (a >= 1e3) return s + Math.round(a / 1e3) + ' K';
  return s + Math.round(a) + (a ? ' €' : ''); // "Saldo 13" parecerían 13 millones
};

const signo = (n) => (n > 0 ? '+' : '');
export const conSigno = (n, formato = euros) => (vacio(n) ? '—' : signo(n) + formato(n));
export const decimal = (n, d = 1) => (vacio(n) ? '—' : Number(n).toFixed(d).replace('.', ',').replace('-', MINUS));
export const porcentaje = (n, d = 1) => (vacio(n) ? '—' : signo(n) + decimal(n, d) + ' %');
/**
 * Qué cifras cambian entre dos importes escritos, alineados por la derecha:
 * ("1.200 €", "1.350 €") -> { sube: true, partes: [{ texto: '1.' }, { texto: '3', antes: '2' }, { texto: '5', antes: '0' }, { texto: '0 €' }] }
 * Si alguno no es un número ("—", "Sin límite"), no hay partes.
 */
export function cifrasDistintas(de, a) {
  const numero = (t) => (/\d/.test(t) ? Number(t.replace(/\D/g, '')) * (t.startsWith(MINUS) ? -1 : 1) : null);
  const [n0, n1] = [numero(de), numero(a)];
  if (n0 == null || n1 == null) return { sube: false, partes: null };
  const partes = [];
  [...a].forEach((c, i) => {
    const antes = de[de.length - a.length + i] ?? '';
    const ultima = partes[partes.length - 1];
    if (antes !== c) partes.push({ texto: c, antes });
    else if (ultima && ultima.antes == null) ultima.texto += c;
    else partes.push({ texto: c });
  });
  return { sube: n1 >= n0, partes };
}
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
/** ["Ana", "Leo", "Iker"] -> "Ana, Leo e Iker" */
export function enumerar(l) {
  const ultimo = l[l.length - 1] ?? '';
  return l.length < 2 ? ultimo : `${l.slice(0, -1).join(', ')} ${/^h?i(?![aeiou])/.test(normalizar(ultimo)) ? 'e' : 'y'} ${ultimo}`;
}

/** Letras "small caps" que algunos mánagers usan en el nombre -> letra normal. */
const VERSALITAS = Object.fromEntries(
  [...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ'].map((c, i) => [c, 'abcdefghijklmnopqrstuvwyz'[i]]),
);

/** Minúsculas, sin acentos ni símbolos. Sirve para comparar nombres. */
export function normalizar(texto) {
  return String(texto ?? '')
    .replace(/[\u01eb\u0250-\u02af\u1d00-\u1d7f\ua730\ua731]/g, (c) => VERSALITAS[c] || '')
    // letras que no se descomponen en letra + acento
    .replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').replace(/[đĐ]/g, 'd').replace(/ß/g, 'ss').replace(/[æÆ]/g, 'ae').replace(/ı/g, 'i')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[-_]/g, ' ').replace(/[^a-z0-9\s]/g, '')
    .trim().replace(/\s+/g, ' ');
}

/** Primer importe en euros de un texto de Mister ("€ 161.820.000 · 558.000 ↑"). */
export function leerEuros(texto) {
  const t = String(texto ?? '').replace(/\u00a0/g, ' ');
  const m = t.match(/\d{1,3}(?:\.\d{3})+/) || t.match(/€\s*(\d+)/) || t.match(/(\d+)\s*€/);
  return m ? parseInt((m[1] || m[0]).replace(/\./g, ''), 10) : null;
}

/**
 * Valor del equipo en una fila de la clasificación ("18 jugadores · € 150.000.000").
 * En "Jornada" pone "6 / 11 jugadores" y lo que vale ese once, que no es lo mismo.
 */
export const leerValorDeEquipo = (texto) => (/\d\s*\/\s*\d/.test(texto ?? '') ? null : leerEuros(texto));

/** Fecha local "AAAA-MM-DD". (toISOString da la de Londres: de madrugada, la de ayer.) */
export function fechaLocal(ms = Date.now()) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Días de "AAAA-MM-DD" a "AAAA-MM-DD". */
export const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export const fechaCorta = (ms) =>
  (ms ? new Date(ms).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—');
/** "20 dic" */
export const diaMes = (ms) => new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
export const fechaHora = (ms) =>
  new Date(ms).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** "3 ago 2026" -> "2026-08-03" */
export function fechaDeTexto(texto) {
  const m = String(texto ?? '').toLowerCase().match(/(\d{1,2})\s+([a-zñ]{3})[a-zñ]*\.?\s+(\d{4})/);
  const mes = m ? MESES.indexOf(m[2]) : -1;
  if (mes < 0) return null;
  return `${m[3]}-${String(mes + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** Milisegundos -> "2 d 5 h", "3 h 10 min", "12 min". */
export function duracion(ms) {
  if (ms <= 0) return 'cerrado';
  const h = Math.floor(ms / 36e5);
  if (h >= 24) return `${Math.floor(h / 24)} d ${h % 24} h`;
  const min = Math.floor((ms % 36e5) / 6e4);
  return h ? `${h} h ${min} min` : `${min} min`;
}
export function haceCuanto(ms, ahora = Date.now()) {
  if (!ms) return 'nunca';
  const min = Math.floor((ahora - ms) / 6e4);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  if (min < 1440) return `hace ${Math.floor(min / 60)} h`;
  return `hace ${plural(Math.floor(min / 1440), 'día', 'días')}`;
}

/**
 * Antigüedad de una tarjeta del feed ("10 m", "3 h", "5 d", "2 sem", "1 mes",
 * "19 dic") -> instante aproximado. Mister redondea hacia abajo, así que el
 * instante real es ese o algo anterior.
 */
export function instanteDelFeed(texto, ahora = Date.now()) {
  const t = String(texto ?? '').trim();
  const m = t.match(/(\d+)\s*([a-zñ]+)/i);
  if (!m) return ahora;
  const n = parseInt(m[1], 10);
  const u = m[2];
  const mes = MESES.indexOf(u.toLowerCase().slice(0, 3));
  if (mes >= 0 && u.length >= 3) {
    const d = new Date(ahora);
    d.setMonth(mes, n);
    if (d.getTime() > ahora + 864e5) d.setFullYear(d.getFullYear() - 1);
    return d.getTime();
  }
  const DIA = 864e5;
  const unidad =
    u === 'M' || /^mes/i.test(u) ? 30 * DIA
    : /^a/i.test(u) ? 365 * DIA
    : /^(sem|w)/i.test(u) ? 7 * DIA
    : /^s/i.test(u) ? 1e3
    : /^m/i.test(u) ? 6e4
    : /^h/i.test(u) ? 36e5
    : DIA;
  return ahora - n * unidad;
}
