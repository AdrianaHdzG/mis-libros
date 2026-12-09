<!-- README.md: presentación del proyecto en GitHub. -->

# Mis Libros

App web sencilla y sin conexión para catalogar una biblioteca en casa por librero: escanea con una foto, busca tus libros, marca lo que has leído y guarda notas.

## Usarla en iPhone

1. Abre https://adrianahdzg.github.io/mis-libros/ en Safari.
2. Toca **Compartir** y luego **Agregar a inicio**.
3. Abre **Mis Libros** desde la pantalla de inicio. Funciona sin internet.

Tus libros se guardan solo en tu teléfono. No hay cuentas ni servidor.

## Para desarrollar

Es HTML, CSS y JavaScript sin dependencias ni paso de compilación. Para probarla en la computadora, sirve la carpeta con cualquier servidor local, por ejemplo:

```bash
python3 -m http.server 8000
```

y abre http://localhost:8000. La especificación y las decisiones están en [CLAUDE.md](CLAUDE.md).
