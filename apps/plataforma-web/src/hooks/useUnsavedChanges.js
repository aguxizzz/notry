import { createContext, useContext, useEffect, useRef } from 'react';

// Registro de formularios con cambios pendientes dentro de Configuración
// (AccountModal). No hay botones de Guardar por panel: cada formulario se
// registra acá y el modal muestra una barra de "Cambios sin guardar" mientras
// alguno esté sucio, y pregunta al cerrarse o al cambiar de sección.
export const UnsavedChangesContext = createContext(null);

/**
 * @param {string} key   identificador único del formulario dentro del modal
 * @param {{ dirty: boolean, save: () => Promise<boolean> }} entry
 *   `save` resuelve true si guardó (o no había nada que guardar), false si falló.
 *
 * El contexto es `{ entries, setDirty }`: `entries` guarda un getter por formulario
 * (para leer siempre el `save` más reciente sin re-registrar en cada render) y
 * `setDirty` avisa al modal cuando cambia el estado, para que la barra aparezca
 * apenas se toca algo y no recién al intentar salir.
 */
export function useUnsavedChanges(key, entry) {
  const registry = useContext(UnsavedChangesContext);
  const latest = useRef(entry);
  useEffect(() => { latest.current = entry; });

  useEffect(() => {
    if (!registry) return undefined;
    registry.entries.set(key, () => latest.current);
    return () => {
      registry.entries.delete(key);
      registry.setDirty(key, false);
    };
  }, [registry, key]);

  const { dirty } = entry;
  useEffect(() => {
    registry?.setDirty(key, dirty);
  }, [registry, key, dirty]);
}
