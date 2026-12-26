/*
 * ia.js: todo lo que habla con la IA de Anthropic (Claude).
 * - reducirFoto(): achica la foto en el teléfono antes de enviarla (menos costo y menos espera).
 *   app.js también la usa para guardar la foto de referencia de cada librero.
 * - comprobarClave(): revisa que la clave funcione (no cuesta nada).
 * - leerLibrosDeFoto(): envía la foto y recibe la lista de libros que se ven en ella.
 * - resumirConIA(): pide un resumen corto de un libro, en el idioma de la app.
 * Las llamadas van directo del teléfono a Anthropic con la clave del usuario; no hay servidor propio.
 * Si algo falla se lanza un ErrorIA con un "codigo" (sin_internet, tiempo, clave, credito, limite,
 * ocupado, rechazo, respuesta). app.js muestra el texto de cada código desde textos.js.
 */

const MODELO_IA = 'claude-opus-5-5';           // modelo actual de Claude con visión
const URL_API = 'https://api.anthropic.com/v1';
const VERSION_API = '2026-10-21';
const LADO_MAXIMO_FOTO = 2576;                 // píxeles del lado largo (lo máximo que aprovecha el modelo)
const TIEMPO_MAXIMO_MS = 120000;               // 2 minutos

class ErrorIA extends Error {
  constructor(codigo, detalle) {
    super(detalle || codigo);
    this.codigo = codigo;
  }
}

function encabezadosIA(clave) {
  return {
    'content-type': 'application/json',
    'x-api-key': clave,
    'anthropic-version': VERSION_API,
    // Necesario para llamar a la API directo desde el navegador.
    'anthropic-dangerous-direct-browser-access': 'true'
  };
}

// Hace la petición a la API y traduce los problemas a un ErrorIA.
async function peticionIA(ruta, opciones) {
  if (!navigator.onLine) throw new ErrorIA('sin_internet');
  const cancelar = new AbortController();
  const temporizador = setTimeout(() => cancelar.abort(), TIEMPO_MAXIMO_MS);
  let respuesta;
  try {
    respuesta = await fetch(URL_API + ruta, { ...opciones, signal: cancelar.signal });
  } catch (error) {
    throw new ErrorIA(error.name === 'AbortError' ? 'tiempo' : 'sin_internet', error.message);
  } finally {
    clearTimeout(temporizador);
  }

  if (respuesta.ok) return respuesta.json();

  // Leer el mensaje de error de Anthropic para elegir el aviso correcto.
  let mensaje = '';
  try { mensaje = (await respuesta.json()).error.message || ''; } catch (e) { /* sin detalle */ }
  if (respuesta.status === 401 || respuesta.status === 403) throw new ErrorIA('clave', mensaje);
  if (/credit balance/i.test(mensaje)) throw new ErrorIA('credito', mensaje);
  if (/usage limit|spend limit/i.test(mensaje)) throw new ErrorIA('limite', mensaje);
  if (respuesta.status === 429 || respuesta.status >= 500) throw new ErrorIA('ocupado', mensaje);
  throw new ErrorIA('respuesta', respuesta.status + ' ' + mensaje);
}

// Revisa la clave pidiendo la lista de modelos (gratis). Devuelve true o lanza ErrorIA.
async function comprobarClave(clave) {
  await peticionIA('/models?limit=1', { method: 'GET', headers: encabezadosIA(clave) });
  return true;
}

// Achica la foto: lado largo de "lado" píxeles como máximo, en JPEG. Devuelve el texto base64.
// También la usa app.js para la foto de referencia de cada librero (con lado 1600).
async function reducirFoto(archivo, lado = LADO_MAXIMO_FOTO, calidad = 0.85) {
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = url;
    await imagen.decode(); // el navegador ya gira la foto según cómo se tomó
    const escala = Math.min(1, lado / Math.max(imagen.naturalWidth, imagen.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(imagen.naturalWidth * escala);
    lienzo.height = Math.round(imagen.naturalHeight * escala);
    lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const datos = lienzo.toDataURL('image/jpeg', calidad);
    return datos.slice(datos.indexOf(',') + 1);
  } catch (error) {
    throw new ErrorIA('foto', error.message);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const INSTRUCCIONES_FOTO = `Esta foto muestra libros en un librero. Lee el lomo (o la portada, si se ve de frente) de cada libro y devuelve la lista.

Reglas:
- Cada libro físico aparece una sola vez, en orden de izquierda a derecha y de arriba abajo.
- Incluye también los libros acostados encima de otros.
- Escribe el título y el autor tal como están impresos, en el idioma del lomo. No los traduzcas.
- Usa mayúsculas y minúsculas normales aunque el lomo esté todo en mayúsculas (por ejemplo "Pedro Páramo", no "PEDRO PÁRAMO").
- Si no se ve el autor, deja "autor" vacío.
- Si el título no se puede leer pero el autor sí, usa "{ilegible}" como título y seguro = false.
- Si solo se lee una parte, da tu mejor lectura y seguro = false.
- seguro = true solo si leíste el título con claridad.
- No inventes libros a partir de bordes borrosos o cortados que no se pueden leer.
- "nota": vacía, o una explicación muy corta en {idioma} de lo que no estaba claro.
- Si no hay libros que se puedan leer, devuelve la lista vacía.`;

// Forma exacta de la respuesta que pedimos a la IA.
const ESQUEMA_FOTO = {
  type: 'object',
  properties: {
    libros: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          autor: { type: 'string' },
          seguro: { type: 'boolean' },
          nota: { type: 'string' }
        },
        required: ['titulo', 'autor', 'seguro', 'nota'],
        additionalProperties: false
      }
    }
  },
  required: ['libros'],
  additionalProperties: false
};

// Envía la foto (base64 JPEG) y devuelve [{titulo, autor, seguro, nota}, ...].
// "ilegible" es el título que se usa si no se puede leer; "idioma" es el idioma de las notas
// (los dos vienen de textos.js, según el idioma de la app).
async function leerLibrosDeFoto(clave, fotoBase64, ilegible, idioma) {
  const datos = await peticionIA('/messages', {
    method: 'POST',
    headers: {
      ...encabezadosIA(clave),
      // Si el modelo se niega por error, Anthropic reintenta solo con otro modelo adecuado.
      'anthropic-beta': 'server-side-fallback-2026-07-01'
    },
    body: JSON.stringify({
      model: MODELO_IA,
      max_tokens: 16000,
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_FOTO } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: fotoBase64 } },
          { type: 'text', text: INSTRUCCIONES_FOTO.replace('{ilegible}', () => ilegible).replace('{idioma}', () => idioma) }
        ]
      }]
    })
  });

  if (datos.stop_reason === 'refusal') throw new ErrorIA('rechazo');
  if (datos.stop_reason === 'max_tokens') throw new ErrorIA('respuesta', 'max_tokens');
  const bloque = (datos.content || []).find(b => b.type === 'text');
  if (!bloque) throw new ErrorIA('respuesta', 'sin texto');

  // Leer el JSON con cuidado: quitar ``` si viniera, aceptar lista sola u objeto {libros}.
  let resultado;
  try {
    const texto = bloque.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    resultado = JSON.parse(texto);
  } catch (error) {
    throw new ErrorIA('respuesta', 'JSON no válido');
  }
  const lista = Array.isArray(resultado) ? resultado : resultado.libros;
  if (!Array.isArray(lista)) throw new ErrorIA('respuesta', 'sin lista');

  return lista
    .map(l => ({
      titulo: String(l.titulo ?? '').trim(),
      autor: String(l.autor ?? '').trim(),
      seguro: l.seguro === true,
      nota: String(l.nota ?? '').trim()
    }))
    .filter(l => l.titulo || l.autor);
}

const INSTRUCCIONES_RESUMEN = `Libro: «{titulo}», de {autor}.

Escribe en {idioma} un resumen corto, de 3 a 5 oraciones, de qué trata este libro, para alguien que está decidiendo si quiere leerlo. No reveles el final.

Si no conoces este libro con seguridad, no inventes nada: responde conoce = false y deja el resumen vacío. Si hay varios libros con ese título, usa el autor para saber cuál es; si aun así no estás seguro, responde conoce = false.`;

const ESQUEMA_RESUMEN = {
  type: 'object',
  properties: {
    conoce: { type: 'boolean' },
    resumen: { type: 'string' }
  },
  required: ['conoce', 'resumen'],
  additionalProperties: false
};

// Pide a la IA un resumen corto en el idioma de la app ("idioma" viene de textos.js).
// Devuelve el texto, o '' si la IA no conoce el libro.
async function resumirConIA(clave, titulo, autor, idioma) {
  const datos = await peticionIA('/messages', {
    method: 'POST',
    headers: { ...encabezadosIA(clave), 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    body: JSON.stringify({
      model: MODELO_IA,
      max_tokens: 4000,
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: ESQUEMA_RESUMEN } },
      messages: [{
        role: 'user',
        content: INSTRUCCIONES_RESUMEN
          .replace('{titulo}', () => titulo)
          .replace('{autor}', () => autor || 'autor desconocido')
          .replace('{idioma}', () => idioma)
      }]
    })
  });

  if (datos.stop_reason === 'refusal') throw new ErrorIA('rechazo');
  const bloque = (datos.content || []).find(b => b.type === 'text');
  if (!bloque) throw new ErrorIA('respuesta', 'sin texto');
  let resultado;
  try {
    resultado = JSON.parse(bloque.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch (error) {
    throw new ErrorIA('respuesta', 'JSON no válido');
  }
  return resultado.conoce === true ? String(resultado.resumen || '').trim() : '';
}
