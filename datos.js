/*
 * datos.js: guarda y lee los datos en el teléfono con IndexedDB.
 * Hay tres "almacenes": libreros, libros y ajustes (la clave de IA, desde la ronda 2).
 * Todas las funciones devuelven promesas, por eso en app.js se usan con "await".
 * reemplazarTodo() se usa al importar un respaldo con "Reemplazar todo".
 */

const BD_NOMBRE = 'mis-libros';
const BD_VERSION = 1;
let promesaBD = null;

// Abre la base de datos (una sola vez) y crea los almacenes la primera vez.
function abrirBD() {
  if (!promesaBD) {
    promesaBD = new Promise((resolver, rechazar) => {
      const peticion = indexedDB.open(BD_NOMBRE, BD_VERSION);
      peticion.onupgradeneeded = () => {
        const bd = peticion.result;
        if (!bd.objectStoreNames.contains('libreros')) bd.createObjectStore('libreros', { keyPath: 'id' });
        if (!bd.objectStoreNames.contains('libros')) {
          bd.createObjectStore('libros', { keyPath: 'id' }).createIndex('libreroId', 'libreroId');
        }
        if (!bd.objectStoreNames.contains('ajustes')) bd.createObjectStore('ajustes', { keyPath: 'clave' });
      };
      peticion.onsuccess = () => {
        const bd = peticion.result;
        // iPhone a veces cierra la conexión cuando la app pasa a segundo plano: la volvemos a abrir.
        bd.onclose = () => { promesaBD = null; };
        resolver(bd);
      };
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

// Borra todos los libreros y libros y guarda los nuevos, todo junto: si algo falla, no cambia nada.
async function reemplazarTodo(libreros, libros) {
  const bd = await abrirBD();
  return new Promise((resolver, rechazar) => {
    const transaccion = bd.transaction(['libreros', 'libros'], 'readwrite');
    const almacenLibreros = transaccion.objectStore('libreros');
    const almacenLibros = transaccion.objectStore('libros');
    almacenLibreros.clear();
    almacenLibros.clear();
    libreros.forEach(l => almacenLibreros.put(l));
    libros.forEach(l => almacenLibros.put(l));
    transaccion.oncomplete = () => resolver();
    transaccion.onerror = () => rechazar(transaccion.error);
    transaccion.onabort = () => rechazar(transaccion.error);
  });
}
