/*
 * app.js: lógica principal de Mis Libros.
 * Cada pantalla tiene su dirección después de "#" (por ejemplo #/libro/abc).
 * Cuando la dirección cambia, mostrar() dibuja la pantalla que toca.
 * Los datos se leen y guardan con las funciones de datos.js.
 * Todos los textos visibles vienen de textos.js (aquí no se escribe texto para el usuario).
 */

const T = TEXTOS.es;
const pantalla = document.getElementById('pantalla');

let ultimaBusqueda = '';      // se conserva al volver a Buscar
let huboNavegacion = false;   // true después del primer cambio de pantalla dentro de la app
let guardadoPendiente = null; // función que guarda notas que aún no se han guardado

// ---------------------------------------------------------------- Utilidades

// Devuelve un texto de textos.js, cambiando {n}, {nombre}, etc. por sus valores.
function t(clave, valores = {}) {
  let texto = T[clave];
  if (texto === undefined) {
    console.warn('Falta el texto:', clave);
    return clave;
  }
  for (const nombre in valores) texto = texto.split('{' + nombre + '}').join(valores[nombre]);
  return texto;
}

// Evita que lo que escribe el usuario se interprete como HTML.
function esc(valor) {
  const cambios = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(valor ?? '').replace(/[&<>"']/g, c => cambios[c]);
}

// Deja un texto listo para comparar: sin acentos, en minúsculas, sin signos y con espacios simples.
// Así "pedro  PARAMO" y "Pedro Páramo" quedan iguales.
function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Quita espacios de más que el usuario haya escrito.
function limpiar(texto) {
  return texto.trim().replace(/\s+/g, ' ');
}

function cuantosLibros(n) {
  return n === 1 ? t('unLibro') : t('variosLibros', { n });
}

function nuevoId() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Ordena alfabéticamente sin importar acentos ni mayúsculas ("Ágata" junto a "agua").
function ordenarPor(lista, campo) {
  return lista.sort((a, b) => a[campo].localeCompare(b[campo], 'es', { sensitivity: 'base', numeric: true }));
}

// ---------------------------------------------------------------- Navegación

function ir(direccion) {
  location.hash = direccion;
}

// Cambia de pantalla sin dejar la actual en el historial (por ejemplo, después de guardar un formulario).
function irSinVolver(direccion) {
  location.replace('#' + direccion);
}

// Regresa a la pantalla anterior. Si la app se abrió directo aquí, va a "porDefecto".
function volver(porDefecto) {
  if (huboNavegacion) history.back();
  else irSinVolver(porDefecto);
}

function botonVolver(porDefecto) {
  return `<button type="button" class="boton-volver" data-volver="${porDefecto}">‹ ${t('volver')}</button>`;
}

function pantallaNoExiste(clave, porDefecto) {
  pantalla.innerHTML = `
    <div class="vacio">
      <p class="vacio-titulo">${t(clave)}</p>
      <button type="button" class="boton" data-volver="${porDefecto}">${t('volver')}</button>
    </div>`;
}

// Dibuja la pantalla que corresponde a la dirección actual.
async function mostrar() {
  if (guardadoPendiente) await guardadoPendiente();

  const [ruta, consulta] = location.hash.replace(/^#/, '').split('?');
  const [seccion, id, accion] = ruta.split('/').filter(Boolean);
  const params = new URLSearchParams(consulta || '');

  // Resalta la pestaña de abajo. Las pantallas de libro dejan la pestaña que ya estaba.
  let pestana = null;
  if (!seccion || seccion === 'buscar') pestana = 'buscar';
  else if (seccion === 'libreros' || seccion === 'librero') pestana = 'libreros';
  else if (seccion === 'escanear' || seccion === 'ajustes') pestana = seccion;
  if (pestana) {
    document.querySelectorAll('[data-pestana]').forEach(enlace => {
      if (enlace.dataset.pestana === pestana) enlace.setAttribute('aria-current', 'page');
      else enlace.removeAttribute('aria-current');
    });
  }

  window.scrollTo(0, 0);
  try {
    if (seccion === 'libreros') await pantallaLibreros();
    else if (seccion === 'librero' && id === 'nuevo') await pantallaFormLibrero(null, params);
    else if (seccion === 'librero' && accion === 'renombrar') await pantallaFormLibrero(id, params);
    else if (seccion === 'librero' && accion === 'eliminar') await pantallaEliminarLibrero(id);
    else if (seccion === 'librero' && id) await pantallaLibrero(id);
    else if (seccion === 'libro' && id === 'nuevo') await pantallaFormLibro(null, params);
    else if (seccion === 'libro' && accion === 'editar') await pantallaFormLibro(id, params);
    else if (seccion === 'libro' && id) await pantallaLibro(id);
    else if (seccion === 'escanear') await pantallaEscanear();
    else if (seccion === 'ajustes') await pantallaAjustes();
    else await pantallaBuscar();
  } catch (error) {
    console.error(error);
    pantalla.innerHTML = `
      <div class="vacio">
        <p class="vacio-titulo">${t('errorTitulo')}</p>
        <p>${t('errorTexto')}</p>
      </div>`;
  }
}

// Una fila de libro, igual en Buscar y en los libreros.
function filaLibro(libro, nombreLibrero, mostrarLibrero = true) {
  return `
    <li><a class="fila" href="#/libro/${libro.id}">
      <span class="fila-titulo">${esc(libro.titulo)}</span>
      ${libro.autor ? `<span class="fila-autor">${esc(libro.autor)}</span>` : ''}
      <span class="fila-pie">
        ${mostrarLibrero ? `<span>${nombreLibrero ? t('enLibrero', { nombre: esc(nombreLibrero) }) : t('sinLibrero')}</span>` : ''}
        <span class="insignia insignia-${libro.lectura}">${t('lecturaCorta_' + libro.lectura)}</span>
        ${libro.porRevisar ? `<span class="insignia insignia-revisar">${t('revisar')}</span>` : ''}
      </span>
    </a></li>`;
}

// ---------------------------------------------------------------- Buscar (inicio)

async function pantallaBuscar() {
  const [libros, libreros] = await Promise.all([leerTodos('libros'), leerTodos('libreros')]);
  const nombreLibrero = {};
  libreros.forEach(l => { nombreLibrero[l.id] = l.nombre; });
  libros.forEach(l => { l.textoBuscable = normalizar(l.titulo + ' ' + l.autor); });
  ordenarPor(libros, 'titulo');

  pantalla.innerHTML = `
    <h1>${t('buscarTitulo')}</h1>
    <input id="caja-busqueda" class="caja-busqueda" type="search" placeholder="${t('buscarAyudaCaja')}"
      aria-label="${t('buscarTitulo')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
    <div id="resultados" aria-live="polite"></div>`;

  const caja = document.getElementById('caja-busqueda');
  const resultados = document.getElementById('resultados');

  function dibujarResultados() {
    ultimaBusqueda = caja.value;
    const palabras = normalizar(caja.value).split(' ').filter(Boolean);

    if (libros.length === 0) {
      resultados.innerHTML = `
        <div class="vacio">
          <p class="vacio-titulo">${t('bibliotecaVaciaTitulo')}</p>
          <p>${t('bibliotecaVaciaTexto')}</p>
          <a class="boton boton-principal" href="${libreros.length ? '#/libro/nuevo' : '#/librero/nuevo'}">
            ${libreros.length ? t('agregarLibroAMano') : t('nuevoLibrero')}</a>
        </div>`;
      return;
    }
    if (palabras.length === 0) {
      resultados.innerHTML = `<p class="ayuda">${t('buscarAyuda', { libros: cuantosLibros(libros.length) })}</p>`;
      return;
    }

    // Cada palabra escrita debe aparecer en el título o el autor, en cualquier orden.
    const encontrados = libros.filter(l => palabras.every(p => l.textoBuscable.includes(p)));
    if (encontrados.length === 0) {
      resultados.innerHTML = `
        <div class="vacio">
          <p class="vacio-titulo">${t('noLoTienes')}</p>
          <p>${t('noLoTienesTexto', { busqueda: esc(limpiar(caja.value)) })}</p>
          <a class="boton boton-principal" href="#/libro/nuevo?titulo=${encodeURIComponent(limpiar(caja.value))}">${t('agregarAMano')}</a>
        </div>`;
      return;
    }
    resultados.innerHTML = `
      <p class="cuenta">${encontrados.length === 1 ? t('unResultado') : t('variosResultados', { n: encontrados.length })}</p>
      <ul class="lista">${encontrados.map(l => filaLibro(l, nombreLibrero[l.libreroId])).join('')}</ul>`;
  }

  caja.value = ultimaBusqueda;
  caja.addEventListener('input', dibujarResultados);
  // Al tocar "Buscar" en el teclado, se esconde el teclado para ver los resultados.
  caja.addEventListener('keydown', e => { if (e.key === 'Enter') caja.blur(); });
  dibujarResultados();
  caja.focus();
}

// ---------------------------------------------------------------- Libreros

async function pantallaLibreros() {
  const [libros, libreros] = await Promise.all([leerTodos('libros'), leerTodos('libreros')]);
  const cuenta = {};
  libros.forEach(l => { cuenta[l.libreroId] = (cuenta[l.libreroId] || 0) + 1; });
  ordenarPor(libreros, 'nombre');

  pantalla.innerHTML = `
    <h1>${t('librerosTitulo')}</h1>
    ${libreros.length === 0 ? `<p class="ayuda">${t('librerosVacio')}</p>` : `
      <ul class="lista">
        <li><a class="fila fila-librero" href="#/librero/todos">
          <span class="fila-titulo">${t('todos')}</span>
          <span class="fila-cuenta">${cuantosLibros(libros.length)}</span>
        </a></li>
        ${libreros.map(l => `
          <li><a class="fila fila-librero" href="#/librero/${l.id}">
            <span class="fila-titulo">${esc(l.nombre)}</span>
            <span class="fila-cuenta">${cuantosLibros(cuenta[l.id] || 0)}</span>
          </a></li>`).join('')}
      </ul>`}
    <div class="botones">
      <a class="boton boton-principal" href="#/librero/nuevo">${t('nuevoLibrero')}</a>
      <a class="boton" href="#/libro/nuevo">${t('agregarLibroAMano')}</a>
    </div>`;
}

// Un librero con sus libros. id "todos" muestra todos los libros.
async function pantallaLibrero(id) {
  const esTodos = id === 'todos';
  const [libros, libreros] = await Promise.all([leerTodos('libros'), leerTodos('libreros')]);
  const librero = libreros.find(l => l.id === id);
  if (!esTodos && !librero) return pantallaNoExiste('libreroNoExiste', '/libreros');

  const nombreLibrero = {};
  libreros.forEach(l => { nombreLibrero[l.id] = l.nombre; });
  const suyos = ordenarPor(esTodos ? libros : libros.filter(l => l.libreroId === id), 'titulo');

  pantalla.innerHTML = `
    ${botonVolver('/libreros')}
    <h1>${esTodos ? t('todos') : esc(librero.nombre)}</h1>
    <p class="cuenta">${cuantosLibros(suyos.length)}</p>
    ${suyos.length
      ? `<ul class="lista">${suyos.map(l => filaLibro(l, nombreLibrero[l.libreroId], esTodos)).join('')}</ul>`
      : `<p class="ayuda">${esTodos ? t('bibliotecaVaciaTexto') : t('libreroVacio')}</p>`}
    <div class="botones">
      <a class="boton boton-principal" href="#/libro/nuevo${esTodos ? '' : '?librero=' + id}">${t('agregarLibroAMano')}</a>
      ${esTodos ? '' : `
        <a class="boton" href="#/librero/${id}/renombrar">${t('cambiarNombre')}</a>
        <button type="button" class="boton boton-peligro" id="eliminar-librero">${t('eliminarLibrero')}</button>`}
    </div>`;

  if (esTodos) return;
  document.getElementById('eliminar-librero').addEventListener('click', async () => {
    // Si tiene libros, hay que decidir qué hacer con ellos en otra pantalla.
    if (suyos.length > 0) return ir('/librero/' + id + '/eliminar');
    if (!confirm(t('confirmarEliminarLibreroVacio', { nombre: librero.nombre }))) return;
    await borrar('libreros', id);
    if (localStorage.getItem('ultimoLibrero') === id) localStorage.removeItem('ultimoLibrero');
    irSinVolver('/libreros');
  });
}

// Formulario para crear un librero (id null) o cambiarle el nombre.
// Con ?despues=libro, al guardar regresa al formulario de libro con el librero nuevo elegido.
async function pantallaFormLibrero(id, params) {
  const libreros = await leerTodos('libreros');
  const librero = id ? libreros.find(l => l.id === id) : null;
  if (id && !librero) return pantallaNoExiste('libreroNoExiste', '/libreros');
  const anterior = id ? '/librero/' + id : '/libreros';

  pantalla.innerHTML = `
    ${botonVolver(anterior)}
    <h1>${id ? t('cambiarNombre') : t('nuevoLibrero')}</h1>
    <form id="formulario" novalidate>
      <label for="nombre">${t('nombreLibrero')}</label>
      <input id="nombre" type="text" value="${esc(librero ? librero.nombre : '')}"
        placeholder="${t('nombreLibreroEjemplo')}" autocomplete="off" enterkeyhint="done">
      <p id="error" class="error" role="alert"></p>
      <div class="botones">
        <button type="submit" class="boton boton-principal">${t('guardar')}</button>
        <button type="button" class="boton" data-volver="${anterior}">${t('cancelar')}</button>
      </div>
    </form>`;

  const campo = document.getElementById('nombre');
  campo.focus();

  document.getElementById('formulario').addEventListener('submit', async evento => {
    evento.preventDefault();
    const nombre = limpiar(campo.value);
    const error = document.getElementById('error');
    if (!nombre) return (error.textContent = t('errorNombreVacio'));
    if (libreros.some(l => l.id !== id && normalizar(l.nombre) === normalizar(nombre))) {
      return (error.textContent = t('errorNombreRepetido'));
    }

    if (librero) {
      await guardar('libreros', { ...librero, nombre });
      return volver(anterior);
    }
    const nuevo = { id: nuevoId(), nombre, fechaCreacion: new Date().toISOString() };
    await guardar('libreros', nuevo);
    if (params.get('despues') === 'libro') {
      params.delete('despues');
      params.set('librero', nuevo.id);
      irSinVolver('/libro/nuevo?' + params.toString());
    } else {
      irSinVolver('/librero/' + nuevo.id);
    }
  });
}

// Eliminar un librero que tiene libros: moverlos a otro librero o eliminarlos también.
async function pantallaEliminarLibrero(id) {
  const [libros, libreros] = await Promise.all([leerTodos('libros'), leerTodos('libreros')]);
  const librero = libreros.find(l => l.id === id);
  if (!librero) return pantallaNoExiste('libreroNoExiste', '/libreros');
  const suyos = libros.filter(l => l.libreroId === id);
  if (suyos.length === 0) return irSinVolver('/librero/' + id);
  const otros = ordenarPor(libreros.filter(l => l.id !== id), 'nombre');

  pantalla.innerHTML = `
    ${botonVolver('/librero/' + id)}
    <h1>${t('eliminarLibreroTitulo', { nombre: esc(librero.nombre) })}</h1>
    <p>${t('eliminarLibreroPregunta', { libros: cuantosLibros(suyos.length) })}</p>
    <section class="tarjeta">
      <h2>${t('moverLibrosTitulo')}</h2>
      ${otros.length ? `
        <label for="destino">${t('moverA')}</label>
        <select id="destino">${otros.map(l => `<option value="${l.id}">${esc(l.nombre)}</option>`).join('')}</select>
        <button type="button" class="boton boton-principal" id="mover">${t('moverYEliminar')}</button>`
      : `<p class="ayuda">${t('sinOtroLibrero')}</p>`}
    </section>
    <section class="tarjeta">
      <h2>${t('eliminarTodoTitulo')}</h2>
      <button type="button" class="boton boton-peligro" id="eliminar-todo">
        ${t('eliminarLibreroYLibros', { libros: cuantosLibros(suyos.length) })}</button>
    </section>
    <div class="botones">
      <button type="button" class="boton" data-volver="/librero/${id}">${t('cancelar')}</button>
    </div>`;

  function olvidarUltimoLibrero() {
    if (localStorage.getItem('ultimoLibrero') === id) localStorage.removeItem('ultimoLibrero');
  }

  if (otros.length) {
    document.getElementById('mover').addEventListener('click', async () => {
      const destino = document.getElementById('destino').value;
      const ahora = new Date().toISOString();
      await guardarVarios('libros', suyos.map(l => ({ ...l, libreroId: destino, fechaModificacion: ahora })));
      await borrar('libreros', id);
      olvidarUltimoLibrero();
      irSinVolver('/librero/' + destino);
    });
  }

  document.getElementById('eliminar-todo').addEventListener('click', async () => {
    const pregunta = t('confirmarEliminarLibreroYLibros', { nombre: librero.nombre, libros: cuantosLibros(suyos.length) });
    if (!confirm(pregunta)) return;
    await borrarVarios('libros', suyos.map(l => l.id));
    await borrar('libreros', id);
    olvidarUltimoLibrero();
    irSinVolver('/libreros');
  });
}

// ---------------------------------------------------------------- Libro

async function pantallaLibro(id) {
  const libro = await leerUno('libros', id);
  if (!libro) return pantallaNoExiste('libroNoExiste', '/buscar');
  const librero = await leerUno('libreros', libro.libreroId);

  pantalla.innerHTML = `
    ${botonVolver('/buscar')}
    <h1 class="libro-titulo">${esc(libro.titulo)}</h1>
    <p class="libro-autor">${libro.autor ? esc(libro.autor) : `<span class="suave">${t('autorDesconocido')}</span>`}</p>
    <p class="libro-lugar">${t('estaEn')}
      ${librero ? `<a href="#/librero/${librero.id}">${t('enLibrero', { nombre: esc(librero.nombre) })}</a>` : t('sinLibrero')}</p>

    ${libro.porRevisar ? `
      <div class="aviso" id="aviso-revisar">
        <p><strong>${t('revisarTituloAutor')}</strong></p>
        <p>${t('revisarExplicacion')}</p>
        <div class="botones-fila">
          <button type="button" class="boton" id="confirmar-revisar">${t('estaBien')}</button>
          <a class="boton" href="#/libro/${id}/editar">${t('editar')}</a>
        </div>
      </div>` : ''}

    <h2 id="titulo-lectura">${t('lecturaTitulo')}</h2>
    <div class="opciones-lectura" role="group" aria-labelledby="titulo-lectura">
      ${['no_leido', 'leido_recuerdo', 'leido_no_recuerdo'].map(valor => `
        <button type="button" class="opcion-lectura" data-lectura="${valor}" aria-pressed="${libro.lectura === valor}">
          ${t('lectura_' + valor)}</button>`).join('')}
    </div>

    <h2>${t('deQueTrata')}</h2>
    <div id="resumen-bd"></div>
    <div id="resumen-ia"></div>

    <h2 id="titulo-notas">${t('misNotas')}</h2>
    <textarea id="notas" rows="6" aria-labelledby="titulo-notas" placeholder="${t('notasAyuda')}">${esc(libro.notas)}</textarea>
    <div class="notas-pie">
      <p class="estado-guardado" id="estado-notas" aria-live="polite"></p>
      <button type="button" class="boton boton-chico" id="guardar-notas">${t('guardar')}</button>
    </div>

    <div class="botones">
      <a class="boton" href="#/libro/${id}/editar">${t('editar')}</a>
      <button type="button" class="boton boton-peligro" id="eliminar-libro">${t('eliminar')}</button>
    </div>`;

  // Lee el libro otra vez antes de guardar, para no pisar otros cambios.
  async function actualizar(cambios) {
    const actual = await leerUno('libros', id);
    if (actual) await guardar('libros', { ...actual, ...cambios, fechaModificacion: new Date().toISOString() });
  }

  // Estado de lectura: se guarda en cuanto se toca.
  document.querySelectorAll('[data-lectura]').forEach(boton => {
    boton.addEventListener('click', async () => {
      document.querySelectorAll('[data-lectura]').forEach(b => b.setAttribute('aria-pressed', String(b === boton)));
      await actualizar({ lectura: boton.dataset.lectura });
    });
  });

  if (libro.porRevisar) {
    document.getElementById('confirmar-revisar').addEventListener('click', async () => {
      await actualizar({ porRevisar: false });
      document.getElementById('aviso-revisar').remove();
    });
  }

  // De qué trata: resumen de la base de datos y resumen con IA. Solo se buscan al tocar el botón.
  // estadoBD / estadoIA: '' normal, 'cargando', o el texto de un aviso para mostrar.
  let estadoBD = '';
  let estadoIA = '';

  function parrafos(texto) {
    return texto.split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
  }

  function dibujarResumenes() {
    const cajaBD = document.getElementById('resumen-bd');
    const cajaIA = document.getElementById('resumen-ia');
    if (!cajaBD) return; // ya se salió de la pantalla

    if (estadoBD === 'cargando') {
      cajaBD.innerHTML = `<p class="ayuda" role="status">${t('buscandoResumen')}</p>`;
    } else if (libro.resumenBD) {
      cajaBD.innerHTML = `
        <div class="resumen">
          ${parrafos(libro.resumenBD)}
          <p class="fuente">${t('fuenteResumen', { fuente: esc(libro.resumenBDFuente) })}</p>
          <button type="button" class="enlace" id="no-es-este">${t('noEsEsteLibro')}</button>
        </div>`;
    } else {
      const noEncontrado = libro.resumenBDFuente === 'no_encontrado';
      cajaBD.innerHTML = `
        ${estadoBD ? `<p class="aviso-corto" role="alert">${estadoBD}</p>` : ''}
        ${noEncontrado ? `<p class="ayuda">${t('noSeEncontroResumen')}</p>
          <button type="button" class="enlace" id="buscar-resumen">${t('buscarDeNuevo')}</button>`
        : `<button type="button" class="boton" id="buscar-resumen">${t('buscarResumen')}</button>`}`;
    }

    if (estadoIA === 'cargando') {
      cajaIA.innerHTML = `<p class="ayuda" role="status">${t('pidiendoResumen')}</p>`;
    } else if (libro.resumenIA) {
      cajaIA.innerHTML = `
        <div class="resumen resumen-ia">
          <p class="etiqueta-ia">${t('etiquetaResumenIA')}</p>
          ${parrafos(libro.resumenIA)}
        </div>`;
    } else {
      cajaIA.innerHTML = `
        ${estadoIA ? `<p class="aviso-corto" role="alert">${estadoIA}</p>` : ''}
        <button type="button" class="boton" id="resumen-con-ia">${t('resumenConIA')}</button>`;
    }

    const botonBuscar = document.getElementById('buscar-resumen');
    if (botonBuscar) botonBuscar.addEventListener('click', buscarResumen);
    const botonNoEs = document.getElementById('no-es-este');
    if (botonNoEs) botonNoEs.addEventListener('click', noEsEsteLibro);
    const botonIA = document.getElementById('resumen-con-ia');
    if (botonIA) botonIA.addEventListener('click', pedirResumenIA);
  }

  async function guardarEnLibro(cambios) {
    Object.assign(libro, cambios);
    await actualizar(cambios);
  }

  async function buscarResumen() {
    estadoBD = 'cargando';
    dibujarResumenes();
    try {
      const encontrado = await buscarResumenBD(libro.titulo, libro.autor, libro.resumenBDDescartados || []);
      estadoBD = '';
      await guardarEnLibro(encontrado
        ? { resumenBD: encontrado.texto, resumenBDFuente: encontrado.fuente }
        : { resumenBD: '', resumenBDFuente: 'no_encontrado' });
    } catch (error) {
      estadoBD = t('errorBD_' + (error.codigo || 'sin_respuesta'));
    }
    dibujarResumenes();
  }

  async function noEsEsteLibro() {
    if (!confirm(t('confirmarNoEsEsteLibro'))) return;
    const descartados = (libro.resumenBDDescartados || []).concat(libro.resumenBD.slice(0, 80));
    await guardarEnLibro({ resumenBD: '', resumenBDFuente: '', resumenBDDescartados: descartados });
    dibujarResumenes();
  }

  async function pedirResumenIA() {
    const clave = await leerClaveIA();
    if (!clave) {
      estadoIA = `${t('resumenSinClave')} <a href="#/ajustes">${t('irAAjustes')}</a>`;
      return dibujarResumenes();
    }
    if (!navigator.onLine) {
      estadoIA = t('errorIA_sin_internet');
      return dibujarResumenes();
    }
    if (!confirm(t('confirmarResumenIA'))) return;
    estadoIA = 'cargando';
    dibujarResumenes();
    try {
      const texto = await resumirConIA(clave, libro.titulo, libro.autor);
      estadoIA = texto ? '' : t('iaNoConoce');
      if (texto) await guardarEnLibro({ resumenIA: texto });
    } catch (error) {
      console.error(error);
      estadoIA = t('errorIA_' + (error.codigo || 'respuesta'));
    }
    dibujarResumenes();
  }

  dibujarResumenes();

  // Notas: se guardan solas un momento después de dejar de escribir, y al salir de la caja o de la pantalla.
  // El botón Guardar está para dar tranquilidad: guarda en ese momento, cierra el teclado y lo confirma.
  const notas = document.getElementById('notas');
  const estado = document.getElementById('estado-notas');
  let temporizador = null;
  async function guardarNotas(mensaje = 'guardado') {
    clearTimeout(temporizador);
    guardadoPendiente = null;
    await actualizar({ notas: notas.value });
    estado.className = 'estado-guardado';
    estado.textContent = t(mensaje);
  }
  notas.addEventListener('input', () => {
    estado.className = 'estado-guardado sin-guardar';
    estado.textContent = t('sinGuardar');
    guardadoPendiente = guardarNotas;
    clearTimeout(temporizador);
    temporizador = setTimeout(guardarNotas, 800);
  });
  notas.addEventListener('blur', () => { if (guardadoPendiente) guardarNotas(); });
  document.getElementById('guardar-notas').addEventListener('click', async () => {
    notas.blur();
    await guardarNotas('notasGuardadas');
  });

  document.getElementById('eliminar-libro').addEventListener('click', async () => {
    if (!confirm(t('confirmarEliminarLibro', { titulo: libro.titulo }))) return;
    guardadoPendiente = null;
    clearTimeout(temporizador);
    await borrar('libros', id);
    volver('/buscar');
  });
}

// Formulario para agregar un libro a mano (id null) o editarlo.
// Puede llegar con ?titulo=, ?autor= y ?librero= para dejar campos ya llenos.
async function pantallaFormLibro(id, params) {
  const [libros, libreros] = await Promise.all([leerTodos('libros'), leerTodos('libreros')]);
  const libro = id ? libros.find(l => l.id === id) : null;
  if (id && !libro) return pantallaNoExiste('libroNoExiste', '/buscar');
  ordenarPor(libreros, 'nombre');
  const anterior = id ? '/libro/' + id : '/buscar';

  // Para crear un librero desde aquí sin perder lo escrito.
  function irANuevoLibrero(titulo, autor) {
    irSinVolver('/librero/nuevo?' + new URLSearchParams({ despues: 'libro', titulo, autor }).toString());
  }

  if (libreros.length === 0) {
    pantalla.innerHTML = `
      ${botonVolver(anterior)}
      <h1>${t('agregarLibro')}</h1>
      <div class="vacio">
        <p>${t('primeroCreaLibrero')}</p>
        <button type="button" class="boton boton-principal" id="crear-librero">${t('nuevoLibrero')}</button>
      </div>`;
    document.getElementById('crear-librero').addEventListener('click', () => {
      irANuevoLibrero(params.get('titulo') || '', params.get('autor') || '');
    });
    return;
  }

  // Librero elegido: el del libro, el que viene en la dirección, el último usado, o el primero.
  const preferido = libro ? libro.libreroId : (params.get('librero') || localStorage.getItem('ultimoLibrero'));
  const elegido = libreros.some(l => l.id === preferido) ? preferido : libreros[0].id;
  const tituloInicial = libro ? libro.titulo : (params.get('titulo') || '');
  const autorInicial = libro ? libro.autor : (params.get('autor') || '');

  pantalla.innerHTML = `
    ${botonVolver(anterior)}
    <h1>${id ? t('editarLibro') : t('agregarLibro')}</h1>
    <form id="formulario" novalidate>
      <label for="titulo">${t('titulo')}</label>
      <input id="titulo" type="text" value="${esc(tituloInicial)}" autocomplete="off" enterkeyhint="next">
      <label for="autor">${t('autor')}</label>
      <input id="autor" type="text" value="${esc(autorInicial)}" autocomplete="off" enterkeyhint="next">
      <label for="librero">${t('librero')}</label>
      <select id="librero">
        ${libreros.map(l => `<option value="${l.id}" ${l.id === elegido ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}
      </select>
      ${id ? '' : `<button type="button" class="enlace" id="otro-librero">${t('crearOtroLibrero')}</button>`}
      <p id="error" class="error" role="alert"></p>
      <div class="botones">
        <button type="submit" class="boton boton-principal">${t('guardar')}</button>
        <button type="button" class="boton" data-volver="${anterior}">${t('cancelar')}</button>
      </div>
    </form>`;

  const campoTitulo = document.getElementById('titulo');
  const campoAutor = document.getElementById('autor');
  if (!tituloInicial) campoTitulo.focus();

  if (!id) {
    document.getElementById('otro-librero').addEventListener('click', () => {
      irANuevoLibrero(campoTitulo.value, campoAutor.value);
    });
  }

  document.getElementById('formulario').addEventListener('submit', async evento => {
    evento.preventDefault();
    const titulo = limpiar(campoTitulo.value);
    const autor = limpiar(campoAutor.value);
    const libreroId = document.getElementById('librero').value;
    if (!titulo) {
      document.getElementById('error').textContent = t('errorTituloVacio');
      return campoTitulo.focus();
    }
    const ahora = new Date().toISOString();

    if (libro) {
      // Al editar, se da por revisado. Si cambió el título o el autor, los resúmenes viejos ya no sirven.
      const cambioLibro = normalizar(titulo) !== normalizar(libro.titulo) || normalizar(autor) !== normalizar(libro.autor);
      const sinResumenes = cambioLibro ? { resumenBD: '', resumenBDFuente: '', resumenIA: '', resumenBDDescartados: [] } : {};
      await guardar('libros', { ...libro, titulo, autor, libreroId, porRevisar: false, ...sinResumenes, fechaModificacion: ahora });
      return volver(anterior);
    }

    // Aviso si ya existe un libro con el mismo título y autor.
    const repetido = libros.find(l => normalizar(l.titulo) === normalizar(titulo) && normalizar(l.autor) === normalizar(autor));
    if (repetido) {
      const lugar = libreros.find(l => l.id === repetido.libreroId);
      if (!confirm(t('confirmarRepetido', { nombre: lugar ? lugar.nombre : '' }))) return;
    }

    const nuevo = {
      id: nuevoId(),
      titulo,
      autor,
      libreroId,
      lectura: 'no_leido',
      notas: '',
      porRevisar: false,
      resumenBD: '',
      resumenBDFuente: '',
      resumenIA: '',
      fechaAlta: ahora,
      fechaModificacion: ahora
    };
    await guardar('libros', nuevo);
    localStorage.setItem('ultimoLibrero', libreroId);
    irSinVolver('/libro/' + nuevo.id);
  });
}

// ---------------------------------------------------------------- Escanear

// Lo que está pasando con la foto actual. Se guarda aquí para no perder la lista
// si el usuario cambia de pestaña mientras la revisa.
//   null                           -> pantalla inicial
//   { estado: 'leyendo', ... }     -> esperando a la IA
//   { estado: 'revision', filas }  -> lista para revisar y guardar
//   { estado: 'guardado', ... }    -> ya se guardaron los libros
let escaneo = null;
let errorEscaneo = '';   // aviso que se muestra una vez en la pantalla inicial

async function leerClaveIA() {
  const ajuste = await leerUno('ajustes', 'claveIA');
  return ajuste ? ajuste.valor : '';
}

async function pantallaEscanear() {
  if (escaneo && escaneo.estado === 'leyendo') {
    pantalla.innerHTML = `
      <h1>${t('escanearTitulo')}</h1>
      <div class="vacio">
        <div class="cargando" aria-hidden="true"></div>
        <p class="vacio-titulo" role="status">${t('leyendoLibros')}</p>
        <p class="ayuda">${t('leyendoAyuda')}</p>
      </div>
      <img class="foto-escaneo" src="${escaneo.fotoUrl}" alt="">`;
    return;
  }
  if (escaneo && escaneo.estado === 'revision') return pantallaRevision();
  if (escaneo && escaneo.estado === 'guardado') {
    pantalla.innerHTML = `
      <h1>${t('escanearTitulo')}</h1>
      <div class="vacio">
        <p class="vacio-titulo">${t('guardeLibros', { libros: cuantosLibros(escaneo.cuantos), nombre: esc(escaneo.nombreLibrero) })}</p>
        <button type="button" class="boton boton-principal" id="escanear-otra">${t('escanearOtra')}</button>
        <a class="boton" href="#/librero/${escaneo.libreroId}">${t('verLibrero')}</a>
      </div>`;
    document.getElementById('escanear-otra').addEventListener('click', () => { escaneo = null; mostrar(); });
    return;
  }

  // Pantalla inicial
  const [libreros, clave] = await Promise.all([leerTodos('libreros'), leerClaveIA()]);
  if (libreros.length === 0) {
    pantalla.innerHTML = `
      <h1>${t('escanearTitulo')}</h1>
      <div class="vacio">
        <p>${t('escanearSinLibreros')}</p>
        <a class="boton boton-principal" href="#/librero/nuevo">${t('nuevoLibrero')}</a>
      </div>`;
    return;
  }
  if (!clave) {
    pantalla.innerHTML = `
      <h1>${t('escanearTitulo')}</h1>
      <div class="vacio">
        <p>${t('escanearSinClave')}</p>
        <a class="boton boton-principal" href="#/ajustes">${t('irAAjustes')}</a>
        <a class="boton" href="#/libro/nuevo">${t('agregarAMano')}</a>
      </div>`;
    return;
  }

  ordenarPor(libreros, 'nombre');
  const preferido = localStorage.getItem('ultimoLibrero');
  const elegido = libreros.some(l => l.id === preferido) ? preferido : libreros[0].id;
  const aviso = errorEscaneo;
  errorEscaneo = '';

  pantalla.innerHTML = `
    <h1>${t('escanearTitulo')}</h1>
    ${aviso ? `<div class="aviso" role="alert"><p>${aviso}</p></div>` : ''}
    <label for="librero">${t('escanearLibrero')}</label>
    <select id="librero">
      ${libreros.map(l => `<option value="${l.id}" ${l.id === elegido ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}
    </select>
    <p class="ayuda espacio-arriba">${t('escanearAyuda')}</p>
    <div class="botones">
      <label class="boton boton-principal">${t('tomarFoto')}
        <input type="file" accept="image/*" capture="environment" class="oculto" data-foto></label>
      <label class="boton">${t('elegirFoto')}
        <input type="file" accept="image/*" class="oculto" data-foto></label>
      ${aviso ? `<a class="boton" href="#/libro/nuevo">${t('agregarAMano')}</a>` : ''}
    </div>`;

  document.querySelectorAll('[data-foto]').forEach(campo => {
    campo.addEventListener('change', () => {
      const archivo = campo.files[0];
      if (archivo) leerFoto(archivo, document.getElementById('librero').value, clave, libreros);
    });
  });
}

// Envía la foto a la IA y prepara la lista para revisar.
async function leerFoto(archivo, libreroId, clave, libreros) {
  localStorage.setItem('ultimoLibrero', libreroId);
  if (!navigator.onLine) {
    errorEscaneo = t('errorIA_sin_internet');
    return mostrar();
  }
  escaneo = { estado: 'leyendo', libreroId, fotoUrl: URL.createObjectURL(archivo) };
  mostrar();

  try {
    const [fotoBase64, libros] = await Promise.all([reducirFoto(archivo), leerTodos('libros')]);
    const encontrados = await leerLibrosDeFoto(clave, fotoBase64);

    // Marcar los que ya están en la biblioteca (mismo título y autor, sin importar acentos ni mayúsculas).
    const existentes = {};
    libros.forEach(l => { existentes[normalizar(l.titulo) + '|' + normalizar(l.autor)] = l.libreroId; });
    const nombreLibrero = {};
    libreros.forEach(l => { nombreLibrero[l.id] = l.nombre; });

    escaneo.estado = 'revision';
    escaneo.filas = encontrados.map(l => {
      const donde = existentes[normalizar(l.titulo) + '|' + normalizar(l.autor)];
      return {
        titulo: l.titulo,
        autor: l.autor,
        seguro: l.seguro,
        nota: l.nota,
        yaLoTienes: donde !== undefined ? (nombreLibrero[donde] || '') : null,
        marcado: donde === undefined,
        editado: false
      };
    });
  } catch (error) {
    console.error(error);
    URL.revokeObjectURL(escaneo.fotoUrl);
    escaneo = null;
    errorEscaneo = t('errorIA_' + (error.codigo || 'respuesta'));
  }
  // Solo redibujar si el usuario sigue en Escanear.
  if (location.hash.startsWith('#/escanear')) mostrar();
}

// Lista de libros leídos: cada fila con su casilla, título y autor que se pueden corregir.
async function pantallaRevision() {
  const librero = await leerUno('libreros', escaneo.libreroId);
  const filas = escaneo.filas;

  if (filas.length === 0) {
    pantalla.innerHTML = `
      <h1>${t('escanearTitulo')}</h1>
      <div class="vacio">
        <p>${t('noEncontreLibros')}</p>
        <button type="button" class="boton boton-principal" id="otra-foto">${t('otraFoto')}</button>
      </div>
      <img class="foto-escaneo" src="${escaneo.fotoUrl}" alt="">`;
    document.getElementById('otra-foto').addEventListener('click', () => {
      URL.revokeObjectURL(escaneo.fotoUrl);
      escaneo = null;
      mostrar();
    });
    return;
  }

  pantalla.innerHTML = `
    <h1>${t('escanearTitulo')}</h1>
    <p class="libro-lugar">${t('estaEn')} ${librero ? t('enLibrero', { nombre: esc(librero.nombre) }) : t('sinLibrero')}</p>
    <p>${filas.length === 1 ? t('encontreUnLibro') : t('encontreLibros', { n: filas.length })}</p>
    <img class="foto-escaneo" src="${escaneo.fotoUrl}" alt="">
    <ul class="lista">
      ${filas.map((fila, i) => `
        <li class="fila-escaneo ${fila.seguro ? '' : 'fila-revisar'} ${fila.marcado ? '' : 'fila-apagada'}" data-fila="${i}">
          <input type="checkbox" class="casilla" data-marcar="${i}" ${fila.marcado ? 'checked' : ''} aria-label="${t('incluirLibro')}">
          <div class="fila-campos">
            <input type="text" data-campo="titulo" data-i="${i}" value="${esc(fila.titulo)}" aria-label="${t('tituloCorto')}" placeholder="${t('tituloCorto')}">
            <input type="text" data-campo="autor" data-i="${i}" value="${esc(fila.autor)}" aria-label="${t('autorCorto')}" placeholder="${t('autorCorto')}">
            ${!fila.seguro || fila.yaLoTienes !== null ? `<div class="fila-pie">
              ${fila.seguro ? '' : `<span class="insignia insignia-revisar">${t('revisar')}</span>`}
              ${fila.yaLoTienes !== null ? `<span class="insignia insignia-ya">${t('yaLoTienes', { nombre: esc(fila.yaLoTienes) })}</span>` : ''}
            </div>` : ''}
            ${fila.nota && !fila.seguro ? `<p class="nota-ia">${esc(fila.nota)}</p>` : ''}
          </div>
        </li>`).join('')}
    </ul>
    <div class="barra-guardar">
      <button type="button" class="boton boton-principal" id="guardar-escaneo"></button>
      <button type="button" class="boton" id="descartar-escaneo">${t('descartar')}</button>
    </div>`;

  const botonGuardar = document.getElementById('guardar-escaneo');
  function actualizarBoton() {
    const cuantos = filas.filter(f => f.marcado && limpiar(f.titulo)).length;
    botonGuardar.disabled = cuantos === 0;
    botonGuardar.textContent = cuantos === 0 ? t('guardarNinguno') : cuantos === 1 ? t('guardarUnLibro') : t('guardarLibros', { n: cuantos });
  }
  actualizarBoton();

  document.querySelectorAll('[data-marcar]').forEach(casilla => {
    casilla.addEventListener('change', () => {
      const i = Number(casilla.dataset.marcar);
      filas[i].marcado = casilla.checked;
      casilla.closest('li').classList.toggle('fila-apagada', !casilla.checked);
      actualizarBoton();
    });
  });
  document.querySelectorAll('[data-campo]').forEach(campo => {
    campo.addEventListener('input', () => {
      const fila = filas[Number(campo.dataset.i)];
      fila[campo.dataset.campo] = campo.value;
      fila.editado = true;
      actualizarBoton();
    });
  });

  document.getElementById('descartar-escaneo').addEventListener('click', () => {
    if (!confirm(t('confirmarDescartar'))) return;
    URL.revokeObjectURL(escaneo.fotoUrl);
    escaneo = null;
    mostrar();
  });

  botonGuardar.addEventListener('click', async () => {
    botonGuardar.disabled = true;
    const ahora = new Date().toISOString();
    const nuevos = filas.filter(f => f.marcado && limpiar(f.titulo)).map(f => ({
      id: nuevoId(),
      titulo: limpiar(f.titulo),
      autor: limpiar(f.autor),
      libreroId: escaneo.libreroId,
      lectura: 'no_leido',
      notas: '',
      // Si la IA no estaba segura y nadie corrigió la fila, queda para revisar.
      porRevisar: !f.seguro && !f.editado,
      resumenBD: '',
      resumenBDFuente: '',
      resumenIA: '',
      fechaAlta: ahora,
      fechaModificacion: ahora
    }));
    await guardarVarios('libros', nuevos);
    URL.revokeObjectURL(escaneo.fotoUrl);
    escaneo = { estado: 'guardado', cuantos: nuevos.length, libreroId: escaneo.libreroId, nombreLibrero: librero ? librero.nombre : '' };
    mostrar();
  });
}

// ---------------------------------------------------------------- Ajustes

function fechaCorta(fechaISO) {
  return new Date(fechaISO).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
}

async function pantallaAjustes(mensajeRespaldo = '') {
  const [libros, libreros, clave, ajusteRespaldo] = await Promise.all([
    leerTodos('libros'), leerTodos('libreros'), leerClaveIA(), leerUno('ajustes', 'ultimoRespaldo')
  ]);
  const ultimoRespaldo = ajusteRespaldo ? ajusteRespaldo.valor : '';

  // La versión es parte del nombre de la caché que crea sw.js ("mis-libros-0.4.0").
  let version = '-';
  if ('caches' in window) {
    const nuestra = (await caches.keys()).filter(n => n.startsWith('mis-libros-')).pop();
    if (nuestra) version = nuestra.replace('mis-libros-', '');
  }

  pantalla.innerHTML = `
    <h1>${t('ajustesTitulo')}</h1>
    <section class="tarjeta">
      <h2>${t('claveTitulo')}</h2>
      <p class="ayuda">${t('claveExplicacion')}</p>
      <label for="clave">${t('claveEtiqueta')}</label>
      <input id="clave" type="password" value="${esc(clave)}" placeholder="sk-ant-..."
        autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
      <p id="estado-clave" class="estado-clave" role="status"></p>
      <button type="button" class="boton boton-principal" id="guardar-clave">${t('guardar')}</button>
      ${clave ? `<button type="button" class="boton boton-peligro" id="borrar-clave">${t('borrarClave')}</button>` : ''}
    </section>
    <section class="tarjeta">
      <h2>${t('tusDatos')}</h2>
      <p>${t('resumenDatos', {
        libros: cuantosLibros(libros.length),
        libreros: libreros.length === 1 ? t('unLibrero') : t('variosLibreros', { n: libreros.length })
      })}</p>
      <p class="ayuda">${t('datosEnTelefono')}</p>
    </section>
    <section class="tarjeta" id="respaldo">
      <h2>${t('respaldoTitulo')}</h2>
      <p class="ayuda">${t('respaldoExplicacion')}</p>
      <p>${ultimoRespaldo ? t('ultimoRespaldo', { fecha: fechaCorta(ultimoRespaldo) }) : t('sinRespaldo')}</p>
      <div id="respaldo-caja">
        <p id="estado-respaldo" class="estado-clave" role="status"></p>
        <button type="button" class="boton boton-principal" id="exportar">${t('exportar')}</button>
        <label class="boton">${t('importar')}
          <input type="file" accept=".json,application/json" class="oculto" id="importar"></label>
      </div>
    </section>
    <p class="version">${t('version', { version: esc(version) })}</p>`;

  const campo = document.getElementById('clave');
  const estado = document.getElementById('estado-clave');
  const botonGuardar = document.getElementById('guardar-clave');

  botonGuardar.addEventListener('click', async () => {
    const nueva = campo.value.replace(/\s+/g, '');
    if (!nueva) {
      estado.className = 'estado-clave error';
      estado.textContent = t('claveVacia');
      return;
    }
    botonGuardar.disabled = true;
    estado.className = 'estado-clave';
    estado.textContent = t('claveComprobando');
    let mensaje = t('claveGuardada');
    try {
      await comprobarClave(nueva);
    } catch (error) {
      if (error.codigo === 'clave') {
        botonGuardar.disabled = false;
        estado.className = 'estado-clave error';
        estado.textContent = t('claveNoValida');
        return;
      }
      mensaje = t('claveGuardadaSinComprobar'); // sin internet u otro problema: se guarda igual
    }
    await guardar('ajustes', { clave: 'claveIA', valor: nueva });
    await pantallaAjustes();
    const nuevoEstado = document.getElementById('estado-clave');
    nuevoEstado.className = 'estado-clave correcto';
    nuevoEstado.textContent = mensaje;
  });

  if (clave) {
    document.getElementById('borrar-clave').addEventListener('click', async () => {
      if (!confirm(t('confirmarBorrarClave'))) return;
      await borrar('ajustes', 'claveIA');
      await pantallaAjustes();
      const nuevoEstado = document.getElementById('estado-clave');
      nuevoEstado.className = 'estado-clave correcto';
      nuevoEstado.textContent = t('claveBorrada');
    });
  }

  // ---------- Respaldo: exportar ----------
  const estadoRespaldo = document.getElementById('estado-respaldo');
  if (mensajeRespaldo) {
    estadoRespaldo.className = 'estado-clave correcto';
    estadoRespaldo.textContent = mensajeRespaldo;
  }

  // El archivo se prepara ya, porque el iPhone solo abre "Compartir" si se llama en cuanto se toca el botón.
  const ahora = new Date();
  const nombreArchivo = 'mis-libros-respaldo-' + ahora.toISOString().slice(0, 10) + '.json';
  const contenido = JSON.stringify({ app: 'mis-libros', formato: 1, version, fecha: ahora.toISOString(), libreros, libros }, null, 1);
  const archivo = new File([contenido], nombreArchivo, { type: 'application/json' });

  document.getElementById('exportar').addEventListener('click', async () => {
    try {
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
        await navigator.share({ files: [archivo], title: nombreArchivo });
      } else {
        // Computadoras y navegadores sin "Compartir": se descarga el archivo.
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(archivo);
        enlace.download = nombreArchivo;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(enlace.href), 10000);
      }
    } catch (error) {
      if (error.name === 'AbortError') return; // el usuario cerró "Compartir" sin elegir nada
      console.error(error);
      estadoRespaldo.className = 'estado-clave error';
      estadoRespaldo.textContent = t('errorExportar');
      return;
    }
    await guardar('ajustes', { clave: 'ultimoRespaldo', valor: ahora.toISOString() });
    await pantallaAjustes(t('respaldoListo'));
  });

  // ---------- Respaldo: importar ----------
  document.getElementById('importar').addEventListener('change', async evento => {
    const elegido = evento.target.files[0];
    if (!elegido) return;
    let datos;
    try {
      datos = JSON.parse(await elegido.text());
      if (datos.app !== 'mis-libros' || !Array.isArray(datos.libreros) || !Array.isArray(datos.libros)) throw new Error('formato');
    } catch (error) {
      estadoRespaldo.className = 'estado-clave error';
      estadoRespaldo.textContent = t('errorImportarArchivo');
      evento.target.value = '';
      return;
    }

    // Completa cada librero y libro con valores por defecto y descarta los que no sirven.
    const librerosImportados = datos.libreros
      .filter(l => l && l.id && limpiar(String(l.nombre || '')))
      .map(l => ({ id: String(l.id), nombre: limpiar(String(l.nombre)), fechaCreacion: l.fechaCreacion || ahora.toISOString() }));
    const idsLibreros = new Set(librerosImportados.map(l => l.id));
    const lecturas = ['no_leido', 'leido_recuerdo', 'leido_no_recuerdo'];
    const librosImportados = datos.libros
      .filter(l => l && l.id && limpiar(String(l.titulo || '')) && idsLibreros.has(String(l.libreroId)))
      .map(l => ({
        id: String(l.id),
        titulo: limpiar(String(l.titulo)),
        autor: limpiar(String(l.autor || '')),
        libreroId: String(l.libreroId),
        lectura: lecturas.includes(l.lectura) ? l.lectura : 'no_leido',
        notas: String(l.notas || ''),
        porRevisar: l.porRevisar === true,
        resumenBD: String(l.resumenBD || ''),
        resumenBDFuente: String(l.resumenBDFuente || ''),
        resumenBDDescartados: Array.isArray(l.resumenBDDescartados) ? l.resumenBDDescartados.map(String) : [],
        resumenIA: String(l.resumenIA || ''),
        fechaAlta: l.fechaAlta || ahora.toISOString(),
        fechaModificacion: l.fechaModificacion || ahora.toISOString()
      }));

    // Preguntar qué hacer con el respaldo.
    const caja = document.getElementById('respaldo-caja');
    caja.innerHTML = `
      <div class="aviso">
        <p><strong>${t('respaldoElegido', {
          fecha: datos.fecha ? fechaCorta(datos.fecha) : '?',
          libros: cuantosLibros(librosImportados.length),
          libreros: librerosImportados.length === 1 ? t('unLibrero') : t('variosLibreros', { n: librerosImportados.length })
        })}</strong></p>
        <p>${t('queHacerRespaldo')}</p>
      </div>
      <button type="button" class="boton boton-principal" id="importar-agregar">${t('importarAgregar')}</button>
      <p class="ayuda espacio-arriba">${t('importarAgregarAyuda')}</p>
      <button type="button" class="boton boton-peligro" id="importar-reemplazar">${t('importarReemplazar')}</button>
      <p class="ayuda espacio-arriba">${t('importarReemplazarAyuda')}</p>
      <button type="button" class="boton" id="importar-cancelar">${t('cancelar')}</button>`;
    document.getElementById('importar-cancelar').addEventListener('click', () => pantallaAjustes());

    document.getElementById('importar-reemplazar').addEventListener('click', async () => {
      if (!confirm(t('confirmarReemplazar', { libros: cuantosLibros(libros.length) }))) return;
      await reemplazarTodo(librerosImportados, librosImportados);
      localStorage.removeItem('ultimoLibrero');
      await pantallaAjustes(t('importadoReemplazar', {
        libros: cuantosLibros(librosImportados.length),
        libreros: librerosImportados.length === 1 ? t('unLibrero') : t('variosLibreros', { n: librerosImportados.length })
      }));
    });

    document.getElementById('importar-agregar').addEventListener('click', async () => {
      // Libreros: el mismo id o el mismo nombre ya existe -> se usa el del teléfono. Si no, se crea.
      const destino = {};             // id del librero en el archivo -> id del librero en el teléfono
      const librerosNuevos = [];
      librerosImportados.forEach(importado => {
        const existente = libreros.find(l => l.id === importado.id)
          || libreros.find(l => normalizar(l.nombre) === normalizar(importado.nombre))
          || librerosNuevos.find(l => normalizar(l.nombre) === normalizar(importado.nombre));
        if (existente) destino[importado.id] = existente.id;
        else { librerosNuevos.push(importado); destino[importado.id] = importado.id; }
      });

      // Libros: se salta el que ya está (mismo id, o mismo título y autor en ese librero). Nada se cambia.
      const idsExistentes = new Set(libros.map(l => l.id));
      const yaEnLibrero = new Set(libros.map(l => l.libreroId + '|' + normalizar(l.titulo) + '|' + normalizar(l.autor)));
      const librosNuevos = [];
      let saltados = 0;
      librosImportados.forEach(importado => {
        const libro = { ...importado, libreroId: destino[importado.libreroId] };
        const llave = libro.libreroId + '|' + normalizar(libro.titulo) + '|' + normalizar(libro.autor);
        if (idsExistentes.has(libro.id) || yaEnLibrero.has(llave)) { saltados++; return; }
        yaEnLibrero.add(llave);
        idsExistentes.add(libro.id);
        librosNuevos.push(libro);
      });

      await guardarVarios('libreros', librerosNuevos);
      await guardarVarios('libros', librosNuevos);
      let mensaje = t('importadoAgregar', {
        libros: cuantosLibros(librosNuevos.length),
        libreros: librerosNuevos.length === 1 ? t('unLibrero') : t('variosLibreros', { n: librerosNuevos.length })
      });
      if (saltados) mensaje += ' ' + (saltados === 1 ? t('unoYaEstaba') : t('variosYaEstaban', { n: saltados }));
      await pantallaAjustes(mensaje);
    });
  });
}

// ---------------------------------------------------------------- Inicio

function iniciar() {
  document.title = t('nombreApp');
  document.querySelectorAll('[data-texto]').forEach(elemento => { elemento.textContent = t(elemento.dataset.texto); });

  if (!('indexedDB' in window)) {
    pantalla.innerHTML = `<div class="vacio"><p>${t('sinIndexedDB')}</p></div>`;
    return;
  }

  // Pide al teléfono que no borre los datos de la app para liberar espacio.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // El service worker guarda los archivos de la app para que abra sin internet.
  if ('serviceWorker' in navigator) {
    const habiaVersionAnterior = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.register('sw.js').then(registro => {
      // Al volver a la app, revisa si hay una versión nueva.
      document.addEventListener('visibilitychange', () => { if (!document.hidden) registro.update().catch(() => {}); });
    }).catch(error => console.warn('No se pudo registrar el service worker', error));
    // Cuando se instala una versión nueva, recarga para usarla (guardando antes las notas).
    navigator.serviceWorker.addEventListener('controllerchange', async () => {
      if (!habiaVersionAnterior) return;
      if (guardadoPendiente) await guardadoPendiente();
      location.reload();
    });
  }

  // Guarda notas pendientes si la app pasa a segundo plano.
  document.addEventListener('visibilitychange', () => { if (document.hidden && guardadoPendiente) guardadoPendiente(); });

  // Botones "Atrás" y "Cancelar" de todas las pantallas.
  document.addEventListener('click', evento => {
    const boton = evento.target.closest('[data-volver]');
    if (boton) volver(boton.dataset.volver);
  });

  window.addEventListener('hashchange', () => { huboNavegacion = true; mostrar(); });
  mostrar();
}

iniciar();
