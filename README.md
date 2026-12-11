# JG Next Gen | AI Radar

Proyecto independiente, en desarrollo. La web principal no forma parte de este repositorio.

## Desarrollo local
```sh
python3 -m http.server 8765 --directory site
```
Abrir http://localhost:8765. Para validar: `python3 scripts/validate.py`.

## Arquitectura
- `site/`: interfaz estática y datos editoriales publicados. Sin framework ni dependencias instaladas en esta fase.
- `config/sources.json`: catálogo editable de fuentes autorizadas, feeds y dominios permitidos.
- `scripts/validate.py`: comprobación de estructura y referencias.
- `.github/workflows/validate.yml`: validación de cambios; no publica la web ni modifica otros repositorios.

Flujo previsto: fuentes → recopilación → contraste y revisión editorial → datos públicos → interfaz. YouTube se incorporará desde el canal oficial mediante feed o API; Hermes podrá producir datos sin acceso al sitio principal. Los secretos se guardarán fuera del repositorio. No publicar rumores ni convertir afirmaciones corporativas o preprints en hechos comprobados; registrar fuente original, fecha del hecho, evidencia y correcciones. La lista de fuentes y las frecuencias son configurables; no hay cuotas editoriales rígidas.

## Sincronización
GitHub es la referencia compartida. Antes de editar: `git pull --ff-only`. Después de validar: `git add <archivos>`, `git commit -m "..." `, `git push`. Si hay cambios divergentes, revisar y resolver sin sobrescribir trabajo local. No se crean copias de seguridad paralelas ni artefactos de compilación versionados. Cualquier otro editor puede clonar el mismo repositorio con acceso autorizado.

## Checkpoints
- R01: arquitectura inicial, repositorio privado, validación.
- R02: interfaz inicial V3.1, navegación, filtros, OTTO original en fondo fijo y translúcido. Interacción con noticias pendiente para etapa posterior.
- R03: recopilación RSS/Atom, candidatos privados, deduplicación exacta. R04: contraste y verificación editorial pendientes.
- R05: feed público oficial del canal Atlas Indómito, sincronización programada.
- R06–R08: Hermes, histórico, SEO, actualización y monitoreo.
- R09: pruebas y aprobación.
- R10: integración con web principal solo con autorización expresa.

No hay noticias inventadas, ni integración activa, ni publicación pública en R01. El diseño actual es una base técnica, no el diseño aprobado.

## R02 — interfaz inicial
Modelo original, fallback, logo y favicon copiados (solo lectura) de JG-Soluciones-Informaticas, revisión 4e2fef22a44df3462f21da20abaa8a9118572a98. Three.js y módulos estrictamente necesarios reutilizados con su licencia. Sin cambios en el proyecto principal. Se usa la pila tipográfica Inter/sistema del sitio existente. Las noticias y videos reales aparecerán al activar la ingesta. La interacción editorial de OTTO por scroll es una fase posterior.

## R03 — recopilación
Ejecutar `python3 scripts/collect.py --days 7` (ventana ajustable). Produce un único archivo local ignorado por Git, `.cache/candidates.json`, con candidatos pendientes, procedencia, fecha de publicación, incidencias y posibles duplicados por título. No escribe en site/ ni publica automáticamente. La fecha del hecho permanece desconocida hasta la revisión. Los feeds oficiales de 12 fuentes respondieron en la prueba; Anthropic, Meta AI y Reuters necesitan adaptadores adicionales. GitHub redirige a un feed general y Microsoft/NVIDIA son generales: pertinencia temática y duplicados semánticos se resolverán en R04. La ingesta no equivale a verificación factual. Pruebas: `python3 -m unittest discover -s scripts -p 'test_*.py'`.

## Cadencia editorial acordada
Mínimo operativo: publicar al menos una noticia verificada cada día (fecha de Uruguay), incluidos fines de semana. Un repositorio útil de GitHub por día es el objetivo flexible; se permiten publicaciones adicionales cuando aporten valor. Para garantizar continuidad, el motor debe reintentar fuentes, ampliar la búsqueda de acontecimientos recientes y recurrir a noticias verificadas aún no publicadas, conservando la fecha original del hecho y de la fuente. Si excepcionalmente no hay evidencia suficiente o falla toda la infraestructura, registrar una incidencia, alertar y reintentar: nunca fabricar información ni presentar una noticia antigua como nueva. Priorizar relevancia, utilidad práctica y fuentes comprobables sobre cantidad. Para repositorios, comprobar enlace original, README, mantenimiento, licencia declarada, requisitos y riesgos; diferenciar popularidad de utilidad. Evitar recomendaciones duplicadas salvo novedades sustanciales. YouTube permanece independiente de esta cadencia. La configuración editorial expresa la intención; el selector, la ingesta de repositorios y la publicación se implementarán en R04 y siguientes.

## R04 — selección y publicación editorial
`python3 scripts/editorial.py discover` consulta GitHub mediante gh autenticado, guarda candidatos privados en .cache/repositories.json (sin instalar proyectos). `python3 scripts/editorial.py publish --review -` acepta decisiones editoriales explícitas JSON por stdin, enlaza los candidatos con sus fuentes originales, exige evidencia y evita duplicados exactos. `python3 scripts/editorial.py status` controla el mínimo diario en Uruguay. La primera edición se revisó manualmente con fuentes primarias y README; no se afirma que exista verificación factual autónoma. La capa de IA, contraste semántico, reserva verificada y alertas/reintentos programados todavía deben integrarse en R06/R08. Las fechas de publicación del Radar y de las fuentes son independientes.

## R05 — YouTube
Canal público confirmado: @AtlasIndomito, UC95R9lT2fOMIePGS2FTS0rA. Ejecutar `python3 scripts/youtube.py` para sincronizar títulos, descripciones, miniaturas, fechas y enlaces. Se utiliza el feed oficial de publicaciones recientes (no es un histórico completo del canal ni incluye videos privados/programados). La lista refleja el último feed válido; ante fallo o respuesta vacía inesperada se conserva la última versión. GitHub Actions sincroniza cada 30 minutos (horarios aproximados, sujeto a disponibilidad/cuota de Actions del repo privado); actualiza únicamente radar.json si cambia, sin forzar push ante conflictos. No despliega GitHub Pages. Para vista previa local ejecutar `python3 -m http.server 8765 --bind 127.0.0.1 --directory site` y abrir http://127.0.0.1:8765/.

## R06 — Cloud, costo adicional cero
Política permanente: no activar facturación ni recurrir a servicios pagos. GitHub Actions en runners estándar de repositorio público; el workflow Radar Cloud no corre si el repo es privado. GitHub Pages publica únicamente site/. El flujo está programado a las 08:17, 12:17, 16:17, 20:17 y 23:17 de Uruguay (horarios aproximados), publica si falta el mínimo del día; modo manual force admite ediciones adicionales. OpenRouter es opcional: secret OPENROUTER_API_KEY solo si se obtiene sin facturación; únicamente openrouter/free, verificación de precio cero y tope de precio cero, sin modelos pagos. El modelo solo elige IDs, nunca inventa hechos. Sin clave, se elige por relevancia y fecha. Se verifica dominio, feed, HTTP y coincidencia de título; se publica titular original con atribución y advertencia, no una verificación independiente ni una traducción automática. Se excluyen preprints y fuentes no primarias de este modo. GitHub API permite recomendar repositorios activos con README y licencia; no equivale a auditoría. Si no hay candidato comprobable, falla la ejecución y reintenta en la siguiente ventana; no se garantiza publicación ante caída general. No se usan credenciales del desktop. Las copias locales se actualizan con git pull --ff-only.

## R07 — histórico y SEO preliminar
Noticias agrupadas por fecha del acontecimiento (fecha declarada en la fuente; si no existe, fecha original de publicación en Uruguay), no por fecha de incorporación al Radar. Filtros Hoy, Esta semana (lunes a domingo), Todo y fecha exacta; búsqueda sin acentos y por categoría. Repositorios con buscador propio y tarjetas en cuadrícula. Contadores reales en portada. El build de Pages añade contenido HTML estático desde radar.json para accesibilidad y futura indexación; no se versionan copias del contenido generado. Metadatos y canonical configurados; noindex se mantiene durante preview hasta aprobación final. Backfill del 30/11, 01/12 y 02/12 incorporado el 03/12, con fechas originales intactas. No se activó facturación.

## R08 — recuperación y continuidad
Se añade comprobación 23:17 UYT y monitor cloud a las 08:47, 14:47, 20:47 y 23:47. Comprueba el mínimo editorial en fecha Uruguay (inicio 03/12/2026), compara el contenido servido por Pages con el repositorio y solicita recuperación de edición o despliegue cuando falte. Incidencias en GitHub Issues sin credenciales ni datos de candidatos privados; una por día incumplido y una abierta por desactualización web, que se cierra al recuperar. El monitor manual inicia en dry-run. Las fallas no fuerzan publicaciones no verificadas. El recolector descarta caché anterior antes de cada intento; se amplía el período de 7 a 30 días. Los cambios parciales válidos se conservan aunque falte la noticia; el monitor puede recuperar un despliegue. GitHub Actions programado no garantiza ejecución exacta ni continuidad ante indisponibilidad total. No hay facturación activada ni dependencia del desktop. Reserva editorial duradera y traducción por IA todavía pendientes.
Los workflows de contenido solicitan Pages únicamente si escribieron un commit nuevo; el monitor recupera despliegues faltantes. El push automático no usa force.

## R09 — OTTO interactivo
Modelo GLB original intacto; se reutiliza su clip de rig y se vincula el tiempo de animación al progreso de scroll, con flotación suave, giro, iluminación cyan de selección y vuelta reversible. La tarjeta en foco se determina por cercanía al centro de lectura y se actualiza tras filtros. Guía contextual fija en desktop, con título, posición y enlace; móvil conserva toda la lectura sin panel flotante. Respeta movimiento reducido, pausa WebGL en pestañas ocultas y fallback si falla el contexto. No se agregan assets ni dependencias. La guía es navegación contextual, no una IA conversacional. Preview público noindex hasta aprobación.

### R09-B — refinamiento visual
Rueda vertical de noticias (rotación 3D y vistas de títulos anterior/siguiente), herramientas de a una con desplazamiento horizontal derecha a izquierda, flechas, teclado, swipe horizontal y selector de archivo cuando crece el contenido. No se intercepta el scroll vertical: se conservan búsqueda, filtros y enlaces; las entradas de secciones y videos se vinculan al scroll y se revierten. OTTO reutiliza el rig y las escalas originales de ojos para expresiones contextuales, giro y flotación en portada, noticias, herramientas y videos. Sin assets o dependencias nuevos; respeta movimiento reducido y navegación táctil.

### R09.2 — rueda de scroll y expresiones
Rueda vertical nativa sticky con posición continua según scroll, sin interceptar el desplazamiento: las tarjetas vecinas giran, retroceden y se difuminan. Carrusel de repositorios horizontal con profundidad y vecinos desenfocados; flechas, puntos, teclado y gestos. Entrada individual de cada video con alternancia lateral, giro y escala; títulos y textos entran y salen de forma reversible. OTTO usa ojos circulares generados en ejecución sobre sus controles originales para sorpresa, expresión analítica asimétrica para herramientas y sonrisa original para videos, con gestos suaves de tentáculos. Sin modificar GLB ni sumar assets. Se retiran etiquetas de desarrollo de la interfaz.

### R09.3 — composición progresiva y auriculares
Rueda vertical aprobada: conserva su lógica y geometría. Títulos con bloop suave mientras están visibles; textos, controles y paneles se construyen por etapas de scroll, reversibles. Carrusel de repositorios con tipografía y alturas uniformes, desplazamiento horizontal sin escala variable; desenfoque periférico conservado. Videos en mosaico compacto de tres columnas desktop y dos móvil cuando hay espacio. Restaurado el shader de flujo óptico original de JG Next Gen, con tres conductos del GLB, materiales reactivos y resolución de render ajustada. Sin modificar el modelo, la página principal, ni añadir assets.

### R09.4 — portada cinematográfica y paridad OTTO
La revisión R09.3 no llegó a Pages (artefacto no visible al deploy); se incorpora espera de propagación y reintento sin cambiar facturación. Portada con dos líneas animadas, punto cyan, entrada escalonada y bloop visible. Se recupera la coreografía original de las seis cadenas de tentáculos (24 articulaciones), avance continuo del clip O5, shader óptico original, batching del hardware, iluminación y luces de auriculares; flujo más perceptible y preferencia GPU high-performance. Se conserva el GLB original, la rueda aprobada y el carrusel estable. Se mantienen los controles de movimiento reducido y pausa de pestaña oculta.

### R09.5 — entrada lateral y ojos estables
OTTO calienta tres fotogramas fuera de pantalla y entra desde la derecha, con tiempo de render y fallback únicamente si falla WebGL. Colores de energía localizados: cyan en inicio, ámbar en noticias, violeta en herramientas, verde en videos; transiciones suaves también al invertir scroll. Los ojos usan el canal de escala original muestreado en tiempo absoluto y un pivot expresivo independiente, sin acumulación, contornos curvos ajustados al visor y oclusión lateral. No se modifican los carruseles, la portada aprobada ni el GLB.

### R09.6 — pulido y limpieza
Foco óptico exterior de 1,25 px: destello blanco en movimiento con estela tenue del color contextual de OTTO; solo sobre el contenido activo o los controles utilizados, con estado estático para movimiento reducido. Se eliminan estilos y estados que ya no tenían consumidores, sin modificar rueda, modelo, datos ni automatizaciones. La caché local de candidatos y repositorios es regenerable con collect.py y editorial.py discover y no se versiona. Se conserva la licencia y dependencias de Three.js, pruebas y configuración.

## Licencia y reutilización

El código propio del Radar y su documentación técnica se distribuyen bajo la
[licencia MIT](LICENSE). Podés estudiarlo, crear un fork y adaptarlo a otra
temática, conservando el aviso de copyright y la licencia.

**Alcance:** la licencia MIT cubre únicamente el código original del proyecto
(scripts, workflows, configuración, HTML, CSS y JavaScript propios) y la
documentación técnica original. No concede derechos sobre las marcas JG Next Gen
o Atlas Indómito, sus logotipos, favicon, identidad gráfica, el personaje OTTO
ni sus modelos, imágenes o animaciones de personaje, ni sobre textos editoriales,
miniaturas, fotos, videos, datos o contenidos de terceros. Esos recursos conservan
sus respectivos derechos y deben reemplazarse o usarse con autorización.
Los componentes de terceros, incluido Three.js en `site/assets/three/`,
mantienen sus licencias originales. El acceso público no implica permiso para
reutilizar cualquier recurso. No se concede licencia de marca.

Para adaptar el Radar, personalizá la temática y las fuentes, sustituí los
recursos de marca, respetá las condiciones de las fuentes y no publiques secretos.
GitHub Pages gratuito y los runners estándar de GitHub Actions en repositorios
públicos permiten una arquitectura sin costo adicional dentro de sus límites.

## R11 — edición para público general
Cada noticia nueva requiere lectura del cuerpo original, resumen en español, contexto ampliable y relevancia. El redactor CPU utiliza llama.cpp y Qwen2.5 1.5B GGUF fijados por SHA256 en runner público estándar; descarga temporal solo al necesitar redactar, sin claves, endpoints pagos ni modelos almacenados en Git. La validación exige evidencia literal de la fuente, estructura, español y cifras presentes en el original; no demuestra veracidad semántica. Ante fallo no publica fichas genéricas: conserva las noticias y reintenta según el monitor. Se corregieron las siete noticias existentes con fuentes originales sin cambiar sus fechas de incorporación. Lector modal accesible sin modificar la altura de la rueda.

## R12 — herramientas con guía práctica
Tarjetas compactas con descripción en español, aplicación concreta, licencia y enlace directo; el lector compartido añade pasos, requisitos, precauciones y README original, conservando las dimensiones del carrusel. Se actualizaron las seis herramientas publicadas leyendo sus README. Las futuras recomendaciones requieren lectura del README, redacción española y evidencia literal, sin ejecutar código ni instalar proyectos. Si el redactor falla se omite la recomendación, no se publica una ficha genérica. Los modelos y servicios externos de las herramientas pueden cobrar; el Radar no activa facturación. Se ajustó el presupuesto de contexto/salida del redactor y el parseo JSON tras el fallo de la primera prueba de R11; falta validar generación real.


### Recuperación editorial (07/12/2026)
Dos ejecuciones de Radar Cloud fallaron por secciones, longitud y evidencia de borradores; el último JSON público era del 06/12. Se añade una segunda generación con feedback de validación para el primer candidato de noticia y herramienta (hasta dos inferencias adicionales por ejecución); la segunda versión debe superar exactamente los mismos controles. Se evita repetir IDs al ampliar ventana y se sigue buscando si add_unique rechaza el registro. 30 pruebas locales PASS. Las ventanas de GitHub Actions pueden retrasarse u omitirse; no se garantiza puntualidad ni se reduce la calidad para completar el mínimo. Sin cambios de contenido, modelo, facturación ni de la web principal.

### Continuidad editorial reforzada — 07/12/2026
- Redactor CPU Qwen3-4B-Instruct-2507 Q4_K_M (cuantización Unsloth, Apache-2.0, revisión y SHA-256 fijados), en lugar de Qwen2.5-1.5B. llama.cpp fijado como antes. Esquemas JSON distintos para noticia y guía; todos los controles de palabras, evidencia, idioma, cifras y duplicados siguen vigentes. La mejora de calidad del modelo necesita prueba cloud; el esquema no verifica hechos.
- Reserva editorial revisada en config/editorial-reserve.json (repositorio público, fuera de site/ y del despliegue Pages). Dos noticias y dos herramientas iniciales. En publicación se vuelve a comprobar fuente original/README, citas de evidencia, licencia e identidad; se registra fecha real de publicación, nunca se antedata. Noticias caducan a los siete días del anuncio, herramientas a los catorce días de revisión. No se repite ID/URL ya publicado. Si no hay candidato válido, se conserva la edición existente. La reserva es finita y debe reponerse con revisión; no se inventa contenido para llenar cupos.
- Radar Cloud intenta redacción normal con límites de tiempo y candidatos, después reserva si falta un objetivo. Radar Health puede lanzar reserve_only=true ante un fallo anterior y faltantes del día; no repite ejecuciones activas ni publica extras. reserve_only+force solo es válido con dry_run. Monitor comprueba noticia mínima, objetivo de herramientas (sigue siendo flexible), inventario y web. Incidencia diaria deduplicada ante fallos/objetivos pendientes y alerta de reserva baja (<2 por categoría), cierre al recuperar. Alertas en GitHub Issues; no se presume entrega de email ni Telegram. Se mantienen horarios y presupuesto cero, sin nuevo cron ni servicios pagos.
- Pruebas locales: 36 tests PASS, cuatro reservas reales revalidadas en memoria con fuentes accesibles, sin modificar radar.json; agotamiento/replay sin duplicados; reserva caducada, evidencia ausente y licencia alterada rechazadas. Health confirmó edición 07/12 publicada, objetivos 1+1 y coincidencia web/repo. Publicación anterior recuperada en 8037fa6. La verificación de los flujos programados futuros y del rendimiento real del nuevo redactor no se da por completada.

### YouTube — recuperación y control de frescura (07/12/2026 UYT)
Sync YouTube mantiene su cron de 30 minutos, no garantizado por GitHub. Radar Health compara ahora el feed oficial completo (IDs y metadatos) con la edición guardada; ante discrepancia o fallo solicita Sync YouTube solo si no hay otra ejecución activa y registra una incidencia deduplicada. La cierra cuando coincide. No se cambia el canal ni se usan credenciales de YouTube, no se incluyen videos privados/programados. Radar integrado consume el JSON editorial vivo al cargar la página; su JSON propio es exclusivamente contingencia del build, no debe sincronizarse mediante commits adicionales a LIVE.

### Recuperación del 11/12/2026
- La edición recuperada usa editionDate para cobertura histórica; publishedAt sigue siendo la incorporación real. Health cierra la incidencia de un día solo cuando la cobertura revisada quedó incorporada. Hubo un día de retraso: no se reescribe la historia del cron.
- El objetivo de herramientas sigue siendo flexible: si no se cumple, Radar Cloud deja una advertencia visible y mantiene la incidencia editorial. Health solo usa recuperación exclusiva de reserva tras un fallo si hay candidatos elegibles para cada faltante; si no, deja reintentar la búsqueda normal.
