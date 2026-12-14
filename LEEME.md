# Concurso de Miniplatos UFV × 80 Grados

Web estática: no hay nada que compilar.

- Web: https://investingufvx80.github.io (QR en `qr/`) · panel: https://investingufvx80.github.io/admin.html
- Acceso al panel: una sola cuenta, la de Investing UFV. El registro de cuentas nuevas está desactivado en Supabase (Authentication → Sign In / Providers → «Allow new users to sign up»). Para dar acceso a otra persona: actívalo un momento o usa **Add user**, y añade su email a `public.admins`.
- Código: repositorio `investingufvx80/investingufvx80.github.io` de la organización de GitHub `investingufvx80`, publicado con GitHub Pages desde `main`. Al subir cambios a `main`, la web se actualiza sola en uno o dos minutos.

| Archivo | Qué es |
|---|---|
| `index.html`, `styles.css`, `app.js`, `art.js` | Landing (menú, Inicio, Rúbrica de evaluación) y formulario |
| `assets/logo-80.svg` | Logo de 80 Grados que usa toda la web (menú, portada y pie). Para cambiarlo, sustituye este archivo por otro SVG con el mismo nombre. `assets/favicon.svg` es el icono de la pestaña |
| `miniplatos3d.js`, `modelos-miniplatos/`, `vendor/three/` | Miniplatos en 3D de la portada: el programa que los dibuja, los modelos (`.glb`) con su imagen (`.webp`) y la librería Three.js |
| `herramientas-3d/` | Programas para crear los modelos a partir de fotos (no se publican los archivos de trabajo) |
| `copia-seguridad-2026-11-23/` | La portada tal como estaba antes de poner los miniplatos en 3D |
| `admin.html`, `admin.css`, `admin.js` | Panel de organización |
| `bases.html`, `privacidad.html`, `legal.css` | Bases del concurso y política de privacidad (borradores: lo resaltado en amarillo está por confirmar) |
| `config.js` | Conexión con la base de datos |
| `supabase/schema.sql` | Tablas, permisos y almacén de archivos |
| `supabase/functions/enviar-email/` | Envío de emails |
| `apps-script/Codigo.gs` | Programa que envía los correos desde una cuenta de Gmail |
| `dev-server.mjs` | Servidor local: `node dev-server.mjs` → http://localhost:4173 |

Mientras `config.js` esté vacío, todo funciona en **modo demostración**: el formulario no guarda nada y el panel enseña datos de ejemplo.

## Participación en pareja

El formulario pide elegir **Individual** o **En pareja**. En pareja se guardan también nombre, apellidos, email, estudios y curso de la otra persona (las candidaturas antiguas pueden tener «grupo» en lugar de estudios) (columnas `modalidad` y `pareja` de `candidaturas`). Ningún email puede estar en dos candidaturas activas, ni como titular ni como pareja. Los emails de confirmación y los que se envían desde el panel llegan a las dos personas.

## Activar el guardado real

1. Crea un proyecto en [supabase.com](https://supabase.com), en una región de la UE.
2. **SQL Editor** → pega `supabase/schema.sql` entero → **Run**.
3. **Authentication → Users → Add user**: crea un usuario (email y contraseña) por organizador.
4. **SQL Editor** → ejecuta, con esos mismos emails:
   ```sql
   insert into public.admins (email) values ('organizador@ejemplo.com');
   ```
5. **Project Settings → API**: copia la *Project URL* y la clave *anon* en `config.js`.

Desde ese momento el formulario guarda candidaturas y `admin.html` pide email y contraseña.

## Activar los emails

Sin dominio propio y sin coste, desde una cuenta de Gmail (límite de Google: 100 destinatarios al día):

1. Con la cuenta de Gmail que enviará los correos, crea un proyecto en [script.google.com](https://script.google.com) y pega `apps-script/Codigo.gs`.
2. En **Configuración del proyecto → Propiedades de la secuencia de comandos** define `CLAVE` (una clave larga y secreta) y, si quieres, `RESPONDER_A` (la dirección a la que llegarán las respuestas).
3. Ejecuta una vez la función `autorizar` y acepta el permiso de Google.
4. **Implementar → Nueva implementación → Aplicación web**, ejecutar como *Yo*, acceso *Cualquier usuario*. Copia la dirección que te da.
5. En Supabase, **Edge Functions**: crea la función `enviar-email` con el contenido de `supabase/functions/enviar-email/index.ts` y desactiva **Verify JWT**.
6. En **Edge Functions → Secrets** añade `CORREO_URL` (la dirección del paso 4) y `CORREO_CLAVE` (la misma clave del paso 2).

Con dominio propio se puede usar Resend en su lugar: secretos `RESEND_API_KEY` y `EMAIL_FROM`.

Sin este paso las candidaturas se guardan igual; solo falta el email.

## Antes de lanzar

- Borra las candidaturas de prueba: `delete from public.candidaturas;` y vacía el almacén `candidaturas` en **Storage**.
- Fechas y cupo están en la tabla `ajustes` (`abre`, `cierra`, `max_plazas`, `max_finalistas`).
- El plan gratuito de Supabase limita cada archivo a 50 MB. Para vídeos mayores hay que pasar a un plan de pago y subir `file_size_limit` del almacén y `maxVideoMB` de `config.js`.
- Completa los datos resaltados en amarillo de `bases.html` y `privacidad.html` y quita el aviso de borrador.

## Miniplatos en 3D de la portada

Las figuras que flotan en la portada son miniplatos de 80 Grados. Cada uno tiene dos archivos en `modelos-miniplatos/`: el modelo 3D (`.glb`) y una imagen (`.webp`) que se ve mientras el modelo se descarga, si falla, si el visitante tiene activado «reducir movimiento» o ahorro de datos, y siempre en los dos miniplatos desenfocados del fondo. Añadiendo `?sin3d` a la dirección se ve la portada solo con imágenes.

Qué miniplato va en cada sitio, su tamaño y su giro están en la lista `SCENE` de `app.js`.

Los modelos no son miniplatos completos por detrás: son relieves hechos a partir de una sola foto, pensados para verse de frente y girar un poco.

### Añadir o cambiar un miniplato

1. Guarda la foto en `herramientas-3d/trabajo/fotos/` (formato `.jpg`).
2. Añade una línea en `herramientas-3d/miniplatos.py` con el nombre de la foto y un nombre corto sin espacios.
3. Ejecuta `bash herramientas-3d/crear.sh nombre-corto`. Crea `modelos-miniplatos/nombre-corto.glb` y `.webp`, y dice su proporción (`a`).
4. En `app.js`, añade el miniplato a la lista `MINIPLATOS` con esa proporción y ponlo en `SCENE` en el sitio que quieras.
5. Sube el número de `V3D` en `app.js` (y el `?v=` de `index.html`) para que los navegadores descarguen la versión nueva.

Si algún día tienes un modelo `.glb` hecho con otra herramienta, basta con guardarlo en `modelos-miniplatos/` con el mismo nombre: la web lo centra y lo ajusta de tamaño sola.

Las herramientas son gratuitas: rembg (quita el fondo), Depth Anything V2 Small (calcula el relieve), Blender (construye el modelo) y gltf-transform (lo comprime). Necesitan la carpeta `herramientas-3d/trabajo/`, que no se sube a internet.

## Evaluación y finalistas

- En la ficha de cada plato, cada organizador lo puntúa del 1 al 10 en **viabilidad**, **creatividad** y **presentación**. Su nota es la media de los tres; la nota del plato es la media entre todos los que lo han evaluado. Cada uno solo puede cambiar su propia nota, pero ve las de los demás.
- La base de datos marca sola como finalistas los 8 platos con mejor nota (en empate, el que se inscribió antes) y lo recalcula con cada nota nueva.
- Se puede cambiar a mano: **Hacer finalista** (entra sí o sí y sale el peor automático), **Quitar de finalistas** (no entra aunque tenga buena nota) y **Volver a automático**.
- Antes de enviar el email a los finalistas, pulsa **Fijar los N finalistas** para que una nota tardía no cambie la lista.
- `admin.html?demo` abre el panel con datos de ejemplo, sin tocar la base de datos.
- Para dar acceso a otra persona (por ejemplo, 80 Grados): en Supabase, *Authentication → Users → Add user* con su email y contraseña, y después `insert into public.admins (email, nombre) values ('su@email', 'Su nombre');` en el *SQL Editor*. El nombre es el que ven los demás junto a sus notas (si está vacío, sale el email).
- En la ficha, **‹ ›** o las flechas del teclado pasan al plato anterior o siguiente de la lista que estabas viendo.

## Cambiar una candidatura (hasta el cierre)

- Cada candidatura tiene un enlace personal (`token_edicion`) que llega en el email de confirmación: `https://investingufvx80.github.io/#editar=…`. Abre el formulario con sus datos y permite cambiarlo todo salvo el email, hasta la fecha de cierre de `ajustes`. Las descartadas no se pueden cambiar.
- Al guardar se llama a `editar_candidatura` y después la función `enviar-email` con `tipo: 'editado'`, que borra los archivos que ya no se usan y avisa por email (como mucho uno cada 15 minutos).
- Quien pierda el enlace lo pide en *Preguntas frecuentes* con su email (`tipo: 'enlace'`; como mucho uno cada 10 minutos).
- En el panel, la ficha avisa «Cambiada por el participante el …», y si fue después de tu nota, te lo recuerda.

