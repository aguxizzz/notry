# TanStack Query en plataforma-web

Terminado el 2026-12-17: los ocho pasos implementados, probados a mano con la API real
y commiteados. Los pasos de abajo documentan el plan original; cómo quedó está
resumido en "Datos de plataforma-web" de [CLAUDE.md](../CLAUDE.md).

Plan para que crear, editar y borrar en la plataforma se vea al instante, con vuelta atrás
si el server falla, usando TanStack Query en vez de la caché manual de App.jsx.
Contexto y análisis previo: [memory/ui_optimista_analisis.md](../memory/ui_optimista_analisis.md).

## Por qué

Hoy casi todas las mutaciones hacen `await` del request y recién después tocan la lista, así
que la UI espera al server. Solo el kanban es optimista y su rollback está escrito a mano.
Además `apiFetch` reintenta POST/DELETE (riesgo de duplicados) y un sync en vuelo puede
revivir una fila borrada. TanStack Query resuelve la caché, el polling, la cancelación y el
rollback con un patrón único; `reconcile.js` y `usePendingMutations.js` pasan a sobrar.

## Decisiones

- **`/sync` se mantiene como un solo request.** Una query `['sync', orgId]` con
  `refetchInterval` de 60 s. App distribuye las secciones de `useSync` a las vistas.
  Clics y planos alimentan las consultas por loteo.
- **El org va en la query key.** Al cambiar de org (super_admin) se lee otra entrada de
  caché; no hace falta limpiar a mano.
- **Structural sharing** (TanStack conserva las referencias de lo que no cambió) reemplaza
  a `reconcileById`.
- **Mutaciones optimistas con un helper común**: `onMutate` cancela el sync en vuelo,
  guarda la foto y aplica el cambio; `onError` vuelve a la foto y avisa con un toast;
  `onSettled` invalida `sync` solo si no quedan otras mutaciones en curso.
- **El polling se pausa mientras hay mutaciones** (`refetchInterval` en `false` si
  `isMutating() > 0`). Esto reemplaza a `usePendingMutations`.
- **Reintentos**: queries 3, mutaciones 0. `apiFetch` deja de reintentar POST/PATCH/DELETE
  por defecto y ningún método reintenta un 4xx.
- **Altas con id del cliente**: el back acepta un `id` opcional (UUID) en `LoteCreate`,
  `LoteoCreate` y `ProspectCreate`, y el front lo genera con `crypto.randomUUID()`. Así lo
  nuevo aparece al instante con su id definitivo. Va en el paso 5 y se commitea en notry-back.
- **El provider va dentro de App.jsx**, no en `main.jsx`, porque `apps/showcase` monta
  `App` directamente.

## Pasos

Uno por vez: el usuario prueba cada paso antes de seguir.

### 0. Base, sin cambios visibles
- Instalar `@tanstack/react-query` en plataforma-web.
- `src/queryClient.js`: cliente con los defaults de arriba y las query keys.
- Envolver App en `QueryClientProvider`.
- `apiFetch`: sin reintentos en métodos que no sean GET y sin reintentar 4xx.
- **Probar:** la app se usa igual; un error de validación aparece al toque, sin los ~1,5 s de reintentos.

### 1. Sync como query
- `useSync` pasa a ser una `useQuery` con polling. App.jsx lee lotes, loteos, prospectos,
  dashboard, clicks, visor_data y actividad desde ahí; se borran los `useState` y setters.
- Las funciones `updateLot`, `addProspect`, etc. de App.jsx pasan a escribir en la caché con
  `setQueryData`, así las mutaciones viejas siguen andando mientras se migran.
- **Probar:** carga inicial, cambio de org (super_admin), polling con dos pestañas abiertas,
  logout/login con otra cuenta y showcase.

### 2. Plantilla: editar lote
- Helper `useOptimisticMutation` (o equivalente) con el patrón de arriba, y su test de la parte
  pura (aplicar un cambio a los datos del sync).
- `useEditLotModal` lo usa: el modal se cierra al guardar y la tabla cambia en el momento.
- **Probar:** editar con red normal, y con la red cortada en DevTools (tiene que volver al
  valor anterior y mostrar un toast).

### 3. El resto de las ediciones
- Loteo, servicios del loteo, cliente, último contacto y kanban (se borra el rollback manual
  de `usePatchProspect`).

### 4. Borrados
- Lote, loteo y cliente desaparecen al confirmar y vuelven si falla. Se saca el
  `await fetchInventoryBg()` del borrado de lote.

### 5. Altas
- Back: `id` opcional en los tres schemas de alta, con su test. Commit en notry-back.
- Front: lote y cliente optimistas con id del cliente.
- El loteo con imágenes sigue esperando la subida (lo lento es el upload, no el POST): se
  mantiene el progreso de `uploadJobs`.

### 6. Otras lecturas
- Contratos y cuotas (`useContracts`, pagar cuota, borrar contrato).
- Organización y proyectos (Configuración).
- Analíticas, clicks y datos del visor por loteo: `useQuery` por loteo en vez de
  `analyticsCache` + `analyticsLoadingIds` y similares.
- Logout: `queryClient.clear()` en vez de la lista de setters de `authLogout`.

### 7. Limpieza
- Borrar `utils/reconcile.js`, `hooks/usePendingMutations.js`, `fetchInventoryBg` y los
  estados huérfanos. Releer el diff entero.
- Actualizar CLAUDE.md y memory/. Pasar la práctica final a la memoria general.

## Fuera de este plan

- El feed de actividad conserva su merge propio (`useActivityFeed`), que ya es optimista.
- editor-deptos mantiene su `buildingStore`: tiene deshacer/rehacer y debounce, otro caso.
