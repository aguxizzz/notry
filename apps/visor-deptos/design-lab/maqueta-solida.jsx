// Lab: Citrino II as a solid model. Same photo facade as fachada-foto, but on
// the building as the API has it now (outline per floor, plan_front 'right'),
// plus walls and slabs so the 3D doesn't look like paper during the camera move.
//   ?solida=0              without walls/slabs, to compare
//   ?frente=bottom|left|…  overrides plan_front (bottom = like the old prototype)
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BuildingContext, fromApi } from '../src/building.js';
import { Viewer } from '../src/App.jsx';
import '../src/index.css';
// Snapshot of the local /public/buildings/<citrino> (2026-11-17) with the facade
// crop and each floor's facade_height copied from fachada-foto/citrino.json.
import snapshot from './maqueta-solida/citrino.json';
import photo from './fachada-foto/citrino.jpg';

const params = new URLSearchParams(window.location.search);

const building = fromApi({
  ...snapshot,
  plan_front: params.get('frente') || snapshot.plan_front,
  facade: { ...snapshot.facade, image: photo, backdrop: photo, solid: params.get('solida') !== '0' },
});
document.title = `${building.name} · maqueta sólida`;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BuildingContext.Provider value={building}>
      <Viewer />
    </BuildingContext.Provider>
  </StrictMode>
);
