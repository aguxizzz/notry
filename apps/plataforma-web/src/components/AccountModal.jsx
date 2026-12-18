import { Fragment, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { User, Users, Building2, Database, Layers, Wallet, LogOut, X, ArrowLeft, ChevronRight } from 'lucide-react';
import { PLATFORM_ROLE_LABELS } from '../constants/roles';
import { Button, PageScrollbar } from '../ui/components';
import { UnsavedChangesContext } from '../hooks/useUnsavedChanges';
import ProfileCard from './ProfileCard';
import TeamPanel from './TeamPanel';
import DataPanel from './DataPanel';
import CreateOrgPanel from './CreateOrgPanel';
import ProjectSettingsPanel from './ProjectSettingsPanel';
import './Configuracion.css';
import '../ui/components/Modal.css';
import './AccountModal.css';

// Secciones agrupadas para la navegación lateral. `requires` limita quién las ve:
// - owner: solo el owner de la org (identidad visual, finanzas del proyecto y
//   acciones destructivas sobre datos). "Equipo", "Datos" y "Finanzas" no
//   aplican a orgs visor_only (sin CRM ni simulador), de ahí `hideIf`.
// - superAdmin: alta de organizaciones cliente nuevas.
const NAV_GROUPS = [
  {
    label: 'Cuenta',
    items: [
      { id: 'perfil', label: 'Perfil', icon: <User size={18} /> },
    ],
  },
  {
    label: 'Organización',
    items: [
      { id: 'equipo', label: 'Equipo', icon: <Users size={18} />, hideIf: 'isVisorOnly' },
      { id: 'datos', label: 'Datos', icon: <Database size={18} />, requires: 'owner', hideIf: 'isVisorOnly' },
    ],
  },
  {
    label: 'Proyecto',
    items: [
      { id: 'visual', label: 'Visual', icon: <Layers size={18} />, requires: 'owner' },
      { id: 'finanzas', label: 'Finanzas', icon: <Wallet size={18} />, requires: 'owner', hideIf: 'isVisorOnly' },
    ],
  },
  {
    label: 'Plataforma',
    items: [
      { id: 'organizaciones', label: 'Organizaciones', icon: <Building2 size={18} />, requires: 'superAdmin' },
    ],
  },
];

export default function AccountModal({
  open,
  onClose,
  user,
  setUser,
  apiFetch,
  addToast,
  org,
  orgLoading,
  setOrg,
  orgRole,
  setActiveOrgId,
  onOrgCreated,
  onLogout,
  uploadFn,
  onUploadEvent,
  onAnalyticsReset,
  onActivityReset,
  allLoteos,
  projects,
  projectsLoading,
  setProjects,
  isVisorOnly,
}) {
  const [activeSection, setActiveSection] = useState('perfil');
  // Solo en mobile: true muestra la sección abierta, false la lista de secciones.
  // En desktop no cambia nada (lista y sección se ven a la vez).
  const [mobileDetail, setMobileDetail] = useState(false);
  const isOwner = orgRole === 'owner' || user?.role === 'super_admin';
  const isSuperAdmin = user?.role === 'super_admin';
  const navGroups = NAV_GROUPS
    .map(group => ({
      ...group,
      items: group.items.filter(item =>
        (item.requires !== 'owner' || isOwner) &&
        (item.requires !== 'superAdmin' || isSuperAdmin) &&
        !(item.hideIf === 'isVisorOnly' && isVisorOnly)
      ),
    }))
    .filter(group => group.items.length > 0);
  const modalRef = useRef(null);
  const scrollRef = useRef(null);

  // Los paneles no tienen botón de Guardar propio: registran acá sus cambios
  // pendientes (useUnsavedChanges). Mientras haya alguno se muestra la barra de
  // guardar abajo, y antes de cerrar, cambiar de sección o salir se pregunta.
  const [dirtyKeys, setDirtyKeys] = useState(() => new Set());
  const [registry] = useState(() => ({
    entries: new Map(),
    setDirty: (key, dirty) => setDirtyKeys(prev => {
      if (prev.has(key) === dirty) return prev; // sin cambio: evita un render
      const next = new Set(prev);
      if (dirty) next.add(key); else next.delete(key);
      return next;
    }),
  }));
  const [pendingLeave, setPendingLeave] = useState(null); // { proceed } mientras se pide confirmación
  const [saving, setSaving] = useState(false);
  // Descartar sin salir remonta los paneles: sus borradores se vuelven a armar
  // desde los datos guardados, sin que cada panel tenga que saber resetearse.
  const [resetKey, setResetKey] = useState(0);

  const pendingEntries = () => [...registry.entries.values()].map(get => get()).filter(entry => entry.dirty);

  function guard(proceed) {
    if (pendingEntries().length === 0) proceed();
    else setPendingLeave({ proceed });
  }

  /** Guarda todos los formularios sucios; true si todos salieron bien. */
  async function savePending() {
    setSaving(true);
    const results = await Promise.all(pendingEntries().map(entry => entry.save()));
    setSaving(false);
    return results.every(Boolean);
  }

  async function saveAndLeave() {
    if (await savePending()) pendingLeave.proceed();
    // Si algo falló, el panel ya mostró el error: nos quedamos para que se corrija.
    setPendingLeave(null);
  }

  function discardAndLeave() {
    pendingLeave.proceed();
    setPendingLeave(null);
  }

  // Al cerrar vuelve a la lista, para que la próxima vez en el teléfono abra por ahí.
  const requestClose = () => guard(() => { setMobileDetail(false); onClose(); });

  function openSection(id) {
    if (id === activeSection) setMobileDetail(true);
    else guard(() => { setActiveSection(id); setMobileDetail(true); });
  }

  const activeLabel = navGroups.flatMap(g => g.items).find(item => item.id === activeSection)?.label;

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) {
      if (e.key !== 'Escape') return;
      if (pendingLeave) { if (!saving) setPendingLeave(null); } else requestClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const roleLabel = PLATFORM_ROLE_LABELS[user?.role];
  const firstLetter = user?.full_name?.charAt(0).toUpperCase() || '?';

  return createPortal(
    <div className="account-modal-overlay" onClick={requestClose}>
      <div
        ref={modalRef}
        className={`account-modal${mobileDetail ? ' account-modal--detail' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Mi cuenta"
      >
        <button className="account-modal-close" onClick={requestClose} aria-label="Cerrar">
          <X size={18} />
        </button>

        <nav className="account-modal-nav">
          <div className="account-modal-nav-user">
            <div className="user-avatar user-avatar--sm">{firstLetter}</div>
            <div className="sidebar-user-meta">
              <span className="sidebar-user-name">{user?.full_name || 'Mi cuenta'}</span>
              {roleLabel && <span className="sidebar-user-role">{roleLabel}</span>}
            </div>
          </div>

          <div className="account-modal-nav-items">
            {navGroups.map(group => (
              <div key={group.label} className="account-modal-nav-group" role="group" aria-label={group.label}>
                <span className="account-modal-nav-group-label">{group.label}</span>
                {/* Solo las filas: en mobile esta caja es la tarjeta y el título queda afuera. */}
                <div className="account-modal-nav-group-items">
                {group.items.map((section) => (
                  <button
                    key={section.id}
                    className={`account-modal-nav-item ${activeSection === section.id ? 'active' : ''}`}
                    onClick={() => openSection(section.id)}
                    aria-current={activeSection === section.id ? 'page' : undefined}
                  >
                    <span className="account-modal-nav-icon">{section.icon}</span>
                    <span>{section.label}</span>
                    <ChevronRight size={18} className="account-modal-nav-chevron" aria-hidden="true" />
                  </button>
                ))}
                </div>
              </div>
            ))}
          </div>

          <div className="account-modal-nav-footer">
            <button className="account-modal-nav-item account-modal-logout" onClick={() => guard(onLogout)}>
              <span className="account-modal-nav-icon"><LogOut size={18} /></span>
              <span>Cerrar sesión</span>
            </button>
          </div>
        </nav>

        <UnsavedChangesContext.Provider value={registry}>
        <div className="account-modal-main">
        {/* Encabezado de la sección en mobile (oculto en desktop): volver a la lista. */}
        <div className="account-modal-detail-head">
          <button className="account-modal-back" onClick={() => guard(() => setMobileDetail(false))} aria-label="Volver">
            <ArrowLeft size={20} />
          </button>
          <h2 className="account-modal-detail-title">{activeLabel}</h2>
        </div>
        <div className="account-modal-scroll">
        <div ref={scrollRef} className="account-modal-content">
        {/* Wrapper estable: PageScrollbar observa su alto; el key va adentro para que
            "Descartar" remonte los paneles sin cambiar el nodo observado. */}
        <div className="account-modal-content-inner">
        <Fragment key={resetKey}>
          {activeSection === 'perfil' && (
            <ProfileCard user={user} setUser={setUser} apiFetch={apiFetch} addToast={addToast} />
          )}
          {activeSection === 'equipo' && !isVisorOnly && (
            <TeamPanel
              user={user}
              apiFetch={apiFetch}
              addToast={addToast}
              org={org}
              orgLoading={orgLoading}
              setOrg={setOrg}
              orgRole={orgRole}
            />
          )}
          {activeSection === 'visual' && isOwner && (
            <ProjectSettingsPanel
              section="visual"
              apiFetch={apiFetch}
              uploadFn={uploadFn}
              onUploadEvent={onUploadEvent}
              allLoteos={allLoteos}
              addToast={addToast}
              projects={projects}
              projectsLoading={projectsLoading}
              setProjects={setProjects}
              isVisorOnly={isVisorOnly}
            />
          )}
          {activeSection === 'finanzas' && isOwner && !isVisorOnly && (
            <ProjectSettingsPanel
              section="finanzas"
              apiFetch={apiFetch}
              uploadFn={uploadFn}
              onUploadEvent={onUploadEvent}
              allLoteos={allLoteos}
              addToast={addToast}
              projects={projects}
              projectsLoading={projectsLoading}
              setProjects={setProjects}
              isVisorOnly={isVisorOnly}
              org={org}
              orgLoading={orgLoading}
              setOrg={setOrg}
            />
          )}
          {activeSection === 'datos' && isOwner && !isVisorOnly && (
            <DataPanel
              apiFetch={apiFetch}
              addToast={addToast}
              onAnalyticsReset={onAnalyticsReset}
              onActivityReset={onActivityReset}
              loteos={allLoteos}
              projects={projects}
            />
          )}
          {activeSection === 'organizaciones' && isSuperAdmin && (
            <CreateOrgPanel
              apiFetch={apiFetch}
              addToast={addToast}
              setActiveOrgId={setActiveOrgId}
              onOrgCreated={onOrgCreated}
            />
          )}
        </Fragment>
        </div>
        </div>
        <PageScrollbar scrollRef={scrollRef} />
        </div>

        {dirtyKeys.size > 0 && (
          <div className="account-modal-savebar" role="status">
            <span className="account-modal-savebar-text">Cambios sin guardar</span>
            <div className="account-modal-savebar-actions">
              <Button variant="outline" size="sm" onClick={() => setResetKey(k => k + 1)} disabled={saving}>
                Descartar
              </Button>
              <Button size="sm" onClick={savePending} disabled={saving} loading={saving}>
                Guardar
              </Button>
            </div>
          </div>
        )}
        </div>
        </UnsavedChangesContext.Provider>
      </div>

      {pendingLeave && (
        <div className="modal-overlay" onClick={() => !saving && setPendingLeave(null)}>
          <div
            className="modal-card unsaved-dialog"
            onClick={e => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsaved-title"
          >
            <h3 id="unsaved-title" className="unsaved-dialog-title">¿Guardar los cambios?</h3>
            <p className="unsaved-dialog-message">
              Modificaste datos en Configuración que todavía no se guardaron.
            </p>
            <div className="unsaved-dialog-actions">
              <Button variant="outline" size="sm" className="unsaved-dialog-back" onClick={() => setPendingLeave(null)} disabled={saving}>
                Seguir editando
              </Button>
              <Button variant="outline" size="sm" onClick={discardAndLeave} disabled={saving}>
                Descartar
              </Button>
              <Button size="sm" onClick={saveAndLeave} disabled={saving} loading={saving}>
                Guardar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
