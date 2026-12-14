# Plan: tiempos reales del visor en Análisis (v2)

Cómo medir bien cuánto tiempo pasa un visitante en el visor y en cada etapa.
Reemplaza la medición v1, que da números inflados (144 min promedio en prod).
Revisado y reescrito el 2026-12-08; el plan original de v1 está en el historial de git.

## Cómo funcionaba la v1

- El visor manda eventos sueltos a `POST /public/visor-events` (`apps/visor/src/analytics.js`,
  `trackEvent`): `session_start`, `stage_change`, `lote_click`, `poi_click`, `whatsapp_click`,
  `form_open`, `form_submit`. Cada uno es una fila en `visor_events` (back).
- `GET /loteos/{id}/analytics` agrega por día en `app/services/visor_analytics.py`
  (`aggregate_days`); la plataforma deriva el período en
  `apps/plataforma-web/src/components/analisis/analytics.js`.
- Duración de la visita = último evento de navegación − primero. Tiempo por etapa = hasta el
  siguiente evento de navegación. Solo cuentan `session_start` y `stage_change` (`NAV_EVENTS`).

## Por qué da mal

1. **La visita no vence.** El id vive en `sessionStorage`, que sobrevive a recargas, a
   "restaurar pestañas" y se copia al duplicar una pestaña. Una visita puede durar días.
2. **Solo se mide a quien cambia de etapa.** Con un solo evento de navegación la visita no
   tiene duración; en loteos de una etapa nunca hay dato. El promedio sale de un grupo chico.
3. **Tiempo en segundo plano cuenta como atención.** No hay forma de saber si la pestaña
   estaba oculta o si la persona se fue.
4. **La última etapa no se mide**: no hay evento siguiente.
5. **Promedio**: unas pocas visitas larguísimas lo arrastran.

## Qué se descartó del plan anterior y por qué

- **Heartbeat cada ~15 s**: 4 filas y 4 invocaciones del back por minuto por visitante, para
  reconstruir algo que el navegador ya sabe. Se reemplaza por un contador local que manda
  resúmenes.
- **Cierre con `beforeunload`**: en iOS casi nunca se dispara. El último momento confiable es
  `visibilitychange` → `hidden` (y `pagehide` de respaldo).
- **`sendBeacon` con JSON tal cual**: el back está en otro dominio y JSON entre dominios
  requiere preflight, que `sendBeacon` no hace. Ver paso 2.

## Diseño v2

**Visita con vencimiento.** Junto al id se guarda la hora de la última actividad. Si pasaron
más de 30 min (criterio de Google Analytics), se genera un id nuevo y se manda un
`session_start` nuevo, para que el embudo no tenga visitas sin entrada.

**Contador de tiempo activo en el visor.** Un módulo puro acumula segundos activos por etapa.
Activo = pestaña visible **y** alguna interacción (pointer, touch, wheel, tecla) en los
últimos 60 s. Manda lo acumulado desde el último envío en un evento `active_time`:

- al ocultarse la pestaña (`visibilitychange` → `hidden`, `pagehide`),
- al cambiar de etapa (así cada envío es de una sola etapa: `loteo_id` = la etapa),
- cada ~90 s mientras siga abierta, de respaldo por si el cierre se pierde.

Cada envío lleva solo el delta, así que perder uno no duplica nada. Al volver de bfcache
(`pageshow` con `persisted`) se retoma el conteo.

**Back.** Columna nueva `active_seconds` (nullable) en `visor_events` + tipo `active_time`.
El endpoint descarta valores fuera de rango (negativos o mayores al intervalo de respaldo con
margen, ~150 s): es público y sin auth.

**Agregación.** Duración de la visita = suma de `active_seconds` de la sesión; tiempo por
etapa = suma por `loteo_id`. Entran todas las visitas con algún `active_time`, aunque no
cambien de etapa. En vez de `duration_sum`/`duration_count`, por día se cuentan visitas por
rango: 0–10 s, 10–30 s, 30 s–1 min, 1–3 min, 3–10 min, más de 10 min. Se suma entre días igual
que hoy y da una mediana aproximada y la distribución.

**Datos viejos.** No se corrigen. Los días sin eventos `active_time` dan `null` y Análisis
muestra "sin datos de tiempo"; el corte sale solo, sin fecha fija en el código.

## Pasos (uno por vez, prueba del usuario antes del siguiente)

1. **Visor: vencimiento de la visita.** `getSessionId` en `apps/visor/src/analytics.js` +
   `session_start` al renovar. Mejora el embudo por sí solo. Test del vencimiento en un
   módulo puro (vitest corre en Node y `analytics.js` no se puede importar en tests).
2. **Back: guardar `active_time`.** Migración Alembic con `active_seconds`, tipo nuevo en
   `VisorEventRequest`, validación de rango. Antes de elegir transporte, probar contra el
   back real: (a) `sendBeacon` con `text/plain` y un endpoint que parsee el texto, o
   (b) `fetch(..., { keepalive: true })` con JSON. Verificar que FastAPI 0.135 no rechace
   (a) por content-type. Commit en `notry-back`.
3. **Visor: contador de tiempo activo.** Módulo puro con test al lado (pausas por visibilidad
   e inactividad, deltas, cambio de etapa), cableado en `useStageNavigation`.
4. **Back: agregación.** `aggregate_days` usa `active_seconds` y rangos;
   `tests/test_visor_analytics.py`. Deploy de back y front juntos (cambia la forma del día).
5. **Plataforma: mostrar.** `analytics.js` (+ test) y la UI de Análisis
   (`AnalisisOverview.jsx`, `EngagementCard.jsx`): mediana + distribución, "sin datos" en
   días viejos, y sacar las etiquetas de "estimado" que dejen de ser ciertas.

Los cinco pasos están implementados y commiteados al 2026-12-08 (back 0906fe1 y 126b425;
front 488c953, e6c9512 y 70532e9). La plataforma muestra el primer rango
que alcanza el 50 % de las visitas medidas. Análisis quedó probado a mano; falta el despliegue
conjunto del backend, el visor y la plataforma.

## Decisiones abiertas

- **Rate limiting** en `/public/visor-events`: sigue sin límite; con `active_time` el volumen
  sube poco (1 evento cada ~90 s por visitante), pero conviene antes de crecer.

## Pendiente aparte (no es parte de v2)

Los clics por lote son acumulados desde siempre, no por período: "lote más mirado" y algunas
señales no cambian al elegir 7 o 30 días.
