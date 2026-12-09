/*
 * textos.js: todos los textos que se ven en la app, en un solo lugar.
 * Cada idioma es un diccionario dentro de TEXTOS (por ahora solo "es", español de México).
 * Para agregar otro idioma: copiar el bloque "es" con otra clave (por ejemplo "en") y traducirlo.
 * Las partes entre llaves, como {n} o {nombre}, se cambian por su valor al mostrarse.
 */

const TEXTOS = {
  es: {
    // General
    nombreApp: 'Mis Libros',
    volver: 'Atrás',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    editar: 'Editar',
    eliminar: 'Eliminar',
    guardado: 'Guardado',
    unLibro: '1 libro',
    variosLibros: '{n} libros',
    unLibrero: '1 librero',
    variosLibreros: '{n} libreros',
    enLibrero: 'Librero {nombre}',
    sinLibrero: 'Sin librero',
    errorTitulo: 'Algo salió mal',
    errorTexto: 'Cierra la app y vuelve a abrirla. Tus libros siguen guardados.',
    sinIndexedDB: 'Este navegador no permite guardar datos. Abre la app en Safari.',

    // Pestañas
    pestanaBuscar: 'Buscar',
    pestanaLibreros: 'Libreros',
    pestanaEscanear: 'Escanear',
    pestanaAjustes: 'Ajustes',

    // Buscar
    buscarTitulo: 'Buscar',
    buscarAyudaCaja: 'Título o autor',
    buscarAyuda: 'Tienes {libros}. Escribe parte del título o del autor.',
    unResultado: '1 resultado',
    variosResultados: '{n} resultados',
    noLoTienes: 'No lo tienes',
    noLoTienesTexto: 'No encontré «{busqueda}» en tus libros.',
    agregarAMano: 'Agregar a mano',
    bibliotecaVaciaTitulo: 'Aún no tienes libros',
    bibliotecaVaciaTexto: 'Empieza creando un librero y agregando tus libros.',

    // Libreros
    librerosTitulo: 'Libreros',
    librerosVacio: 'Aún no tienes libreros. Crea el primero, por ejemplo «Estudio» o «Sala».',
    todos: 'Todos',
    nuevoLibrero: 'Nuevo librero',
    agregarLibroAMano: 'Agregar libro a mano',
    libreroVacio: 'Este librero está vacío.',
    cambiarNombre: 'Cambiar nombre',
    eliminarLibrero: 'Eliminar librero',
    confirmarEliminarLibreroVacio: '¿Eliminar el librero «{nombre}»?',
    libreroNoExiste: 'Este librero ya no existe.',
    nombreLibrero: 'Nombre del librero',
    nombreLibreroEjemplo: 'Por ejemplo: Estudio',
    errorNombreVacio: 'Escribe un nombre.',
    errorNombreRepetido: 'Ya tienes un librero con ese nombre.',

    // Eliminar un librero con libros
    eliminarLibreroTitulo: 'Eliminar «{nombre}»',
    eliminarLibreroPregunta: 'Este librero tiene {libros}. ¿Qué quieres hacer con ellos?',
    moverLibrosTitulo: 'Mover los libros a otro librero',
    moverA: 'Mover a:',
    moverYEliminar: 'Mover libros y eliminar librero',
    sinOtroLibrero: 'No tienes otro librero. Si quieres conservar los libros, primero crea otro librero.',
    eliminarTodoTitulo: 'Eliminar también los libros',
    eliminarLibreroYLibros: 'Eliminar librero y {libros}',
    confirmarEliminarLibreroYLibros: '¿Eliminar el librero «{nombre}» y sus {libros}? No se puede deshacer.',

    // Libro
    libroNoExiste: 'Este libro ya no existe.',
    autorDesconocido: 'Autor desconocido',
    estaEn: 'Está en:',
    revisar: 'Revisar',
    revisarTituloAutor: 'Revisar título/autor',
    revisarExplicacion: 'No se pudo leer bien este libro. Revisa que el título y el autor estén correctos.',
    estaBien: 'Está bien',
    lecturaTitulo: '¿Lo leíste?',
    lectura_no_leido: 'No leído',
    lectura_leido_recuerdo: 'Leído y lo recuerdo',
    lectura_leido_no_recuerdo: 'Leído pero no lo recuerdo',
    lecturaCorta_no_leido: 'No leído',
    lecturaCorta_leido_recuerdo: 'Leído',
    lecturaCorta_leido_no_recuerdo: 'Leído, no lo recuerdo',
    misNotas: 'Mis notas',
    notasAyuda: 'Escribe aquí lo que quieras recordar de este libro.',
    confirmarEliminarLibro: '¿Eliminar «{titulo}»? No se puede deshacer.',

    // Formulario de libro
    agregarLibro: 'Agregar libro',
    editarLibro: 'Editar libro',
    titulo: 'Título',
    autor: 'Autor (opcional)',
    librero: 'Librero',
    crearOtroLibrero: 'Crear un librero nuevo',
    primeroCreaLibrero: 'Para agregar un libro, primero crea un librero.',
    errorTituloVacio: 'Escribe el título.',
    confirmarRepetido: 'Ya tienes este libro (en Librero {nombre}). ¿Agregarlo de todas formas?',

    // Escanear
    escanearTitulo: 'Escanear',
    escanearProximamente: 'Pronto podrás tomar una foto de un librero y la app leerá los libros. Por ahora puedes agregarlos a mano.',

    // Ajustes
    ajustesTitulo: 'Ajustes',
    tusDatos: 'Tus datos',
    resumenDatos: 'Tienes {libros} en {libreros}.',
    datosEnTelefono: 'Tus libros se guardan solo en este teléfono.',
    ajustesProximamente: 'Pronto aquí podrás poner la clave para leer fotos y hacer un respaldo de tus libros.',
    version: 'Versión {version}'
  }
};
