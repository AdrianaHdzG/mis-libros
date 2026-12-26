/*
 * datos.js: guarda y lee los datos en el teléfono con IndexedDB.
 * Hay cuatro "almacenes": libreros, libros, ajustes (la clave de IA) y fotos (la foto de
 * referencia de cada librero, aparte para que las listas no tengan que cargar las fotos).
 * Todas las funciones devuelven promesas, por eso en app.js se usan con "await".
 * reemplazarTodo() se usa al importar un respaldo con "Reemplazar todo".
 *
 * Versiones de la base de datos (BD_VERSION):
 *   1: libreros, libros y ajustes.
 *   2: agrega el almacén fotos; libreros reciben "repisas" y libros "repisa" y "fuera" (vacíos).
 * Al abrir una versión nueva, el teléfono corre la mejora UNA vez, todo junto: si algo falla,
 * la base de datos se queda como estaba. Nunca se borran datos al mejorar.
 */

const BD_NOMBRE = 'mis-libros';
const BD_VERSION = 2;
let promesaBD = null;

// Abre la base de datos (una sola vez) y crea los almacenes la primera vez.
function abrirBD() {
  if (!promesaBD) {
    promesaBD = new Promise((resolver, rechazar) => {
      const peticion = indexedDB.open(BD_NOMBRE, BD_VERSION);
      peticion.onupgradeneeded = evento => {
        const bd = peticion.result;
        const transaccion = peticion.transaction;
        if (!bd.objectStoreNames.contains('libreros')) bd.createObjectStore('libreros', { keyPath: 'id' });
        if (!bd.objectStoreNames.contains('libros')) {
          bd.createObjectStore('libros', { keyPath: 'id' }).createIndex('libreroId', 'libreroId');
        }
        if (!bd.objectStoreNames.contains('ajustes')) bd.createObjectStore('ajustes', { keyPath: 'clave' });
        if (!bd.objectStoreNames.contains('fotos')) bd.createObjectStore('fotos', { keyPath: 'libreroId' });

        // De la versión 1 a la 2: los datos que ya había reciben los campos nuevos, vacíos.
        // Solo se agregan campos; títulos, notas, lectura y resúmenes no se tocan.
        if (evento.oldVersion >= 1 && evento.oldVersion < 2) {
          transaccion.objectStore('libreros').openCursor().onsuccess = e => {
            const cursor = e.target.result;
            if (!cursor) return;
            if (cursor.value.repisas === undefined) cursor.update({ ...cursor.value, repisas: null });
            cursor.continue();
          };
          transaccion.objectStore('libros').openCursor().onsuccess = e => {
            const cursor = e.target.result;
            if (!cursor) return;
            const libro = cursor.value;
            if (libro.repisa === undefined || libro.fuera === undefined) {
              cursor.update({ ...libro, repisa: libro.repisa ?? null, fuera: libro.fuera ?? null });
            }
            cursor.continue();
          };
        }
      };
      peticion.onsuccess = () => {
        const bd = peticion.result;
        // iPhone a veces cierra la conexión cuando la app pasa a segundo plano: la volvemos a abrir.
        bd.onclose = () => { promesaBD = null; };
        // Si otra copia abierta de la app trae una versión nueva de la base de datos, esta copia
        // se cierra y se recarga para no bloquear la mejora.
        bd.onversionchange = () => { bd.close(); promesaBD = null; location.reload(); };
        resolver(bd);
      };
      // Otra copia vieja de la app sigue abierta: la mejora espera a que se cierre.
      peticion.onblocked = () => console.warn('La mejora de la base de datos espera a que se cierre otra copia de la app.');
      peticion.onerror = () => { promesaBD = null; rechazar(peticion.error); };
    });
  }
  return promesaBD;
}

// Hace una operación en un almacén. "accion" recibe el almacén y puede devolver una petición.
// Si la conexión se había cerrado, se abre de nuevo y se intenta una vez más.
async function operacion(almacen, modo, accion, esReintento = false) {
  const bd = await abrirBD();
  let transaccion;
  try {
    transaccion = bd.transaction(almacen, modo);
  } catch (error) {
    if (esReintento) throw error;
    promesaBD = null;
    return operacion(almacen, modo, accion, true);
  }
  return new Promise((resolver, rechazar) => {
    let resultado;
    const peticion = accion(transaccion.objectStore(almacen));
    if (peticion) peticion.onsuccess = () => { resultado = peticion.result; };
    transaccion.oncomplete = () => resolver(resultado);
    transaccion.onerror = () => rechazar(transaccion.error);
    transaccion.onabort = () => rechazar(transaccion.error);
  });
}

function leerTodos(almacen) {
  return operacion(almacen, 'readonly', a => a.getAll());
}

function leerUno(almacen, id) {
  return operacion(almacen, 'readonly', a => a.get(id));
}

function guardar(almacen, objeto) {
  return operacion(almacen, 'readwrite', a => { a.put(objeto); });
}

function guardarVarios(almacen, lista) {
  return operacion(almacen, 'readwrite', a => { lista.forEach(objeto => a.put(objeto)); });
}

function borrar(almacen, id) {
  return operacion(almacen, 'readwrite', a => { a.delete(id); });
}

function borrarVarios(almacen, ids) {
  return operacion(almacen, 'readwrite', a => { ids.forEach(id => a.delete(id)); });
}

// Borra todos los libreros, libros y fotos y guarda los nuevos, todo junto: si algo falla, no cambia nada.
async function reemplazarTodo(libreros, libros, fotos) {
  const bd = await abrirBD();
  return new Promise((resolver, rechazar) => {
    const transaccion = bd.transaction(['libreros', 'libros', 'fotos'], 'readwrite');
    const almacenLibreros = transaccion.objectStore('libreros');
    const almacenLibros = transaccion.objectStore('libros');
    const almacenFotos = transaccion.objectStore('fotos');
    almacenLibreros.clear();
    almacenLibros.clear();
    almacenFotos.clear();
    libreros.forEach(l => almacenLibreros.put(l));
    libros.forEach(l => almacenLibros.put(l));
    fotos.forEach(f => almacenFotos.put(f));
    transaccion.oncomplete = () => resolver();
    transaccion.onerror = () => rechazar(transaccion.error);
    transaccion.onabort = () => rechazar(transaccion.error);
  });
}
