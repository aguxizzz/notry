import { useCallback } from 'react';
import LoginScreen from './components/LoginScreen.jsx';
import Loader from './components/Loader.jsx';
import LoteoList from './components/LoteoList.jsx';
import ViewerExperience from './components/ViewerExperience.jsx';
import { getViewerDataUrl } from './viewerData.js';
import { useAuth } from './hooks/useAuth.js';
import { API_BASE } from './api/config.js';
import './components/internalEntry.css';

// La URL decide qué experiencia se monta:
//   sin ?data= y sin slug en el path → login + selector de loteos (flujo interno)
//   ?data=... o /<slug-de-proyecto>  → visor 360°
const isInternalEntry = !getViewerDataUrl();
const APP_NAME = 'Visor de loteos';

export default function App() {
  const { token, user, activeOrgId, setActiveOrgId, handleLogin, handleLogout } = useAuth(isInternalEntry);

  const handleLoteoSelect = useCallback(({ id }) => {
    // El recorrido usa el mismo enlace público que antes y deja el listado abierto.
    const dataUrl = `${API_BASE}/loteos/${encodeURIComponent(id)}/group_visor_data`;
    const url = `${window.location.origin}${window.location.pathname}?data=${encodeURIComponent(dataUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, []);

  if (!isInternalEntry) return <ViewerExperience />;

  let screen;
  if (!token || user === null) {
    screen = <LoginScreen appName={APP_NAME} title="Ingresá para ver tus loteos" onLogin={handleLogin} />;
  } else if (user === undefined) {
    screen = <Loader fullscreen label="Preparando el visor…" />;
  } else {
    screen = (
      <LoteoList
        appName={APP_NAME}
        selectionHint="elegí uno para abrirlo en el visor"
        token={token}
        user={user}
        activeOrgId={activeOrgId}
        onOrgChange={setActiveOrgId}
        onSelect={handleLoteoSelect}
        onAuthError={handleLogout}
        onLogout={handleLogout}
      />
    );
  }

  return <div className="notry-dark visor-internal-entry">{screen}</div>;
}
