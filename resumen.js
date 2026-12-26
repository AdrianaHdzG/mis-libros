/*
 * resumen.js: busca de qué trata un libro en bases de datos de libros gratuitas (sin clave).
 * Orden con la app en español: Google Books en español, después Open Library, después Google Books
 * en cualquier idioma. Con la app en inglés: Open Library, después Google Books en cualquier idioma.
 * Solo acepta un resultado si el título coincide y, si hay autor, también el apellido,
 * para no mostrar el resumen de otro libro.
 * buscarResumenBD() devuelve { texto, fuente }, o null si no se encontró nada,
 * o lanza un Error con codigo 'sin_internet' / 'sin_respuesta' si no se pudo buscar.
 * Usa normalizar() de app.js.
 */

const TIEMPO_MAXIMO_BD_MS = 20000;
const LARGO_MINIMO_RESUMEN = 40;

// Pide un JSON con límite de tiempo. Devuelve null si la fuente respondió con error.
async function pedirJSON(url) {
  const cancelar = new AbortController();
  const temporizador = setTimeout(() => cancelar.abort(), TIEMPO_MAXIMO_BD_MS);
  try {
    const respuesta = await fetch(url, { signal: cancelar.signal });
    return respuesta.ok ? await respuesta.json() : null;
  } catch (error) {
    return null;
  } finally {
    clearTimeout(temporizador);
  }
}

// ¿El resultado es el mismo libro? El título de uno debe contener al otro como palabras completas,
// y si conocemos el autor, su apellido debe aparecer entre los autores encontrados.
function esElMismoLibro(titulo, autor, tituloEncontrado, autoresEncontrados) {
  const a = ' ' + normalizar(titulo) + ' ';
  const b = ' ' + normalizar(tituloEncontrado) + ' ';
  if (a.trim() === '' || b.trim() === '') return false;
  if (!b.includes(a) && !a.includes(b)) return false;
  const apellido = normalizar(autor).split(' ').pop();
  if (!apellido) return true;
  return (autoresEncontrados || []).some(nombre => (' ' + normalizar(nombre) + ' ').includes(' ' + apellido + ' '));
}

// Deja el texto limpio: sin HTML, sin enlaces de Markdown, sin la parte de "ver también" de Open Library.
function limpiarResumen(texto) {
  let limpio = String(texto || '')
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .split(/\n-{3,}/)[0]                         // Open Library: lo de después de "----" son notas y enlaces
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')     // [texto](enlace) -> texto
    .replace(/^\s*\[\d+\]:.*$/gm, '');           // [1]: enlace
  limpio = new DOMParser().parseFromString(limpio, 'text/html').body.textContent || '';
  return limpio.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

async function buscarEnGoogleBooks(titulo, autor, soloEspanol, descartados) {
  const apellido = autor ? autor.trim().split(/\s+/).pop() : '';
  const consulta = 'intitle:' + titulo + (apellido ? ' inauthor:' + apellido : '');
  const url = 'https://www.googleapis.com/books/v1/volumes?maxResults=10&printType=books'
    + (soloEspanol ? '&langRestrict=es' : '')
    + '&q=' + encodeURIComponent(consulta);
  const datos = await pedirJSON(url);
  if (!datos) return undefined; // no respondió
  for (const item of datos.items || []) {
    const info = item.volumeInfo || {};
    if (!esElMismoLibro(titulo, autor, info.title, info.authors)) continue;
    const texto = limpiarResumen(info.description);
    if (texto.length >= LARGO_MINIMO_RESUMEN && !descartados.includes(texto.slice(0, 80))) return { texto, fuente: 'Google Books' };
  }
  return null;
}

async function buscarEnOpenLibrary(titulo, autor, descartados) {
  const url = 'https://openlibrary.org/search.json?limit=5&fields=key,title,author_name'
    + '&title=' + encodeURIComponent(titulo)
    + (autor ? '&author=' + encodeURIComponent(autor) : '');
  const datos = await pedirJSON(url);
  if (!datos) return undefined;
  for (const doc of datos.docs || []) {
    if (!esElMismoLibro(titulo, autor, doc.title, doc.author_name)) continue;
    const obra = await pedirJSON('https://openlibrary.org' + doc.key + '.json');
    if (!obra || !obra.description) continue;
    // La descripción puede venir como texto o como { type, value }.
    const texto = limpiarResumen(typeof obra.description === 'string' ? obra.description : obra.description.value);
    if (texto.length >= LARGO_MINIMO_RESUMEN && !descartados.includes(texto.slice(0, 80))) return { texto, fuente: 'Open Library' };
  }
  return null;
}

// descartados: inicios de resúmenes que el usuario marcó como "No es este libro".
// "idioma" es el de la app: en español primero se busca en Google Books solo en español;
// en inglés no se prefiere ningún idioma (Open Library y luego Google Books).
async function buscarResumenBD(titulo, autor, descartados = [], idioma = 'es') {
  if (!navigator.onLine) throw Object.assign(new Error('sin internet'), { codigo: 'sin_internet' });
  const busquedas = idioma === 'es' ? [
    () => buscarEnGoogleBooks(titulo, autor, true, descartados),
    () => buscarEnOpenLibrary(titulo, autor, descartados),
    () => buscarEnGoogleBooks(titulo, autor, false, descartados)
  ] : [
    () => buscarEnOpenLibrary(titulo, autor, descartados),
    () => buscarEnGoogleBooks(titulo, autor, false, descartados)
  ];
  let algunaRespondio = false;
  for (const buscar of busquedas) {
    const resultado = await buscar();
    if (resultado !== undefined) algunaRespondio = true;
    if (resultado) return resultado;
  }
  if (!algunaRespondio) throw Object.assign(new Error('sin respuesta'), { codigo: 'sin_respuesta' });
  return null;
}
