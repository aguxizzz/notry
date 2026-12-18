# notry-front

Monorepo de frontend (npm workspaces). Frontend del proyecto **Not Royaltor360**.

## Backend

El backend vive en `../notry-back` (FastAPI + SQLAlchemy 2 + PostgreSQL + Alembic + JWT).
Tiene su propio `CLAUDE.md` con detalles. Si una tarea toca front y back, leer ambos.

- API en producción: `https://notry-back.vercel.app/api/v1`
- Configurada en [apps/plataforma-web/src/config.js](apps/plataforma-web/src/config.js) y
  [apps/editor/src/api/config.js](apps/editor/src/api/config.js) (`API_BASE`), vía `import.meta.env.VITE_API_BASE`
  con fallback a producción.
- `npm run dev` → apunta a producción (default). `npm run dev:local` → apunta al backend local
  (`http://localhost:8000/api/v1`, requiere `notry-back` corriendo).

## Apps (`apps/*`)

| App | Qué es |
|-----|--------|
| `plataforma-web` | Plataforma de gestión (auth, prospectos, lotes, loteos, equipos). Consume la API. |
| `visor` | Visor 360 público de lotes (Photo Sphere Viewer). Deploy en Vercel (`apps/visor/vercel.json`). |
| `editor` | Editor/calibrador blueprint↔panorama. Herramienta de dev. |
| `visor-deptos` | Visor de unidades de un edificio (fachada → planta → ficha). `?edificio=<slug o uuid>` carga el edificio de la API pública; sin parámetro, la demo mock de `src/data.js`. Sin PSV. Puerto 5178. |
| `editor-deptos` | Editor de edificios para `visor-deptos`: pisos, imagen por piso, alineación contra el plano original (overlay con opacidad) y polígonos por unidad. Consume `/api/v1/buildings` (login propio, `X-Active-Org-Id` para super_admin). "Vista previa" abre `preview.html`, que monta `visor-deptos` desde esta misma app (no hace falta levantar el 5178). Puerto 5179. |

Stack común: Vite 8 + React 19 + `@photo-sphere-viewer/core` y `markers-plugin`.

## Datos de plataforma-web

TanStack Query se monta en `apps/plataforma-web/src/App.jsx` para que Showcase comparta
el mismo comportamiento. Las claves están en `src/queryClient.js`. Incluyen la organización
activa salvo el listado global del super_admin. Cerrar sesión vacía la caché.

- `hooks/useSync.js` pide inventario, clientes y actividad cada 60 segundos. El feed mantiene
  su mezcla local. `hooks/useReports.js` aprovecha los clics y planos de esa respuesta y
  completa por loteo lo que falta. Cambiar el período se resuelve en memoria.
- `hooks/useSettings.js` comparte organización y proyectos con los formularios.
  `hooks/useContracts.js` lee contratos y cuotas en paralelo.
- Para ediciones por fila usar `hooks/useOptimisticMutation.js`. Cancela la lectura,
  protege la fila hasta que termine el pedido y ante un error restaura solo esa fila.
  La última escritura refresca la colección. El alta de contrato espera las cuotas
  del servidor y la de loteo espera las imágenes.
- En lecturas de TanStack pasar `signal` y `retries: 1` a `apiFetch` para que haya
  una sola capa de reintentos. Ninguna escritura se reintenta automáticamente.

## Comandos (correr dentro de cada app, ej. `apps/plataforma-web/`)

```bash
npm run dev       # servidor de desarrollo (Vite)
npm run build     # build de producción
npm run lint      # eslint
npm run preview   # previsualizar build
npm run test      # vitest en editor (proyección, streetPath, payload de guardado), editor-deptos (guardado optimista)
                  # y visor (datos del visor, markers, superficies, nivelación de la órbita)
```

En el editor, los tests van al lado del módulo (`*.test.js`). `src/test/syntheticCamera.js` arma una
cámara con geometría conocida para testear la proyección contra la verdad, no contra la propia implementación.

## Testeo visual (Playwright)

Playwright está instalado en la raíz con su **Chromium propio** (no usa Brave/Chrome del sistema).
Sirve para levantar la app, navegarla, sacar capturas y depurar bugs visuales.

```bash
# 1. Levantar el server (en la app que toque), correr en background:
cd apps/plataforma-web && npm run dev          # queda en http://localhost:5173

# 2. Sacar una captura con el helper:
node scripts/shot.mjs http://localhost:5173 /tmp/home.png
node scripts/shot.mjs http://localhost:5173/login /tmp/login.png --full
node scripts/shot.mjs http://localhost:5173 /tmp/mobile.png --mobile
```

Flags de `scripts/shot.mjs`: `--full` (página completa), `--mobile`, `--width=`, `--height=`, `--wait=<ms>`,
`--login` (loguea antes de capturar, usando `TEST_EMAIL`/`TEST_PASSWORD` o la cuenta de testeo por default).

`scripts/lib/` tiene helpers reusables entre las 3 apps para escribir otros scripts de Playwright
sin repetir boilerplate: `browser.mjs` (parseo de flags, viewport, lanzar Chromium) y `auth.mjs`
(`login(page, { email, password })`, genérico porque selecciona por `type` de input, no por id).
No es un framework de tests — es deliberadamente chico, para scripts de debugging ad-hoc.

## Convención de commits

Al terminar un bloque de trabajo, **hacer commit** (no pushear — el push lo hace el usuario).
Aplica también al backend.
