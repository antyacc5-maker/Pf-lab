# PF LAB

PF LAB V3.4 mantiene la planificación de Vóley y Muay Thai, el guardado en Supabase y el respaldo por versiones. El archivo `index.html` es la entrada de GitHub Pages.

## Publicación Muay Thai

- El entrenador selecciona una sesión o las sesiones programadas de la semana y publica a todos, a varios deportistas o a una sola persona.
- Las publicaciones se agregan a `pflab_publications`; no reemplazan las sesiones históricas ni las rutinas estáticas que ya estaban en los enlaces personales.
- El directorio de deportistas vive en `pflab_athletes`, protegido por RLS para la cuenta del entrenador. El código público no contiene nombres ni enlaces personales.
- El sitio de enlaces conserva las direcciones existentes y consulta la Edge Function `pflab-publish`. La respuesta solo incluye rutinas del perfil solicitado.
- Las referencias individuales de press banca, remo inclinado, sentadilla y peso muerto se guardan en columnas privadas de `pflab_athletes`; no se incluyen en este repositorio.
- Al abrir el enlace, la función calcula los kilos para porcentajes reconocidos y devuelve solo el resultado del deportista de ese perfil. Si falta una referencia, el enlace lo indica sin estimar una carga.
- Celular y computadora consultan las mismas tablas de PF LAB V3.

Los cambios de esquema están en `supabase/migrations/`. Los datos de deportistas y las referencias individuales se mantienen privados en Supabase, fuera de este repositorio.
