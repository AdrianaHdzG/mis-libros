<!-- README.md: presentación del proyecto en GitHub. -->

# Mis Libros

App web sencilla y sin conexión para catalogar una biblioteca en casa por librero: escanea con una foto, busca tus libros, marca lo que has leído y guarda notas.

## Usarla en iPhone

1. Abre https://adrianahdzg.github.io/mis-libros/ en Safari.
2. Toca **Compartir** y luego **Agregar a inicio**.
3. Abre **Mis Libros** desde la pantalla de inicio. Funciona sin internet.

Tus libros se guardan solo en tu teléfono. No hay cuentas ni servidor.

La app está en español y en inglés: el idioma se cambia en **Ajustes**.

## In English

A simple offline web app for cataloguing the books you have at home: which bookcase and shelf each one is on, whether you have read it, your notes, and who you lent it to.

1. Open https://adrianahdzg.github.io/mis-libros/ in Safari on your iPhone.
2. Tap **Share**, then **Add to Home Screen**.
3. Open **Mis Libros** from the home screen. It works without internet.

The app opens in English if your phone is set to English. You can switch between Español and English in **Settings**. Your books are saved only on your phone: no accounts, no server.

## Para desarrollar

Es HTML, CSS y JavaScript sin dependencias ni paso de compilación. Para probarla en la computadora, sirve la carpeta con cualquier servidor local, por ejemplo:

```bash
python3 -m http.server 8000
```

y abre http://localhost:8000. La especificación y las decisiones están en [CLAUDE.md](CLAUDE.md).
