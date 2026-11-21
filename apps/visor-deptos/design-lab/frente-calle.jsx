// Lab: keep the street in view while the plan fits the screen. The plan comes
// in with the street at the bottom (like the facade), then the camera turns a
// quarter if the turned plan fits clearly bigger (desktop: horizontal; phone:
// stays vertical). Now part of the real viewer (fromApi sets fitTurn/street);
// this page mounts it with a snapshot of the local API so it runs without the back.
// URL: ?giro=0 turns the turn off (to compare), ?calle=<nombre> names the street.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BuildingContext, fromApi } from '../src/building.js';
import { Viewer } from '../src/App.jsx';
import '../src/index.css';
// /public/buildings/by-slug/citrinoii from the local back on 2026-11-17: has
// plan_front, the floor outlines and the facade photo (served from R2).
import snapshot from './frente-calle/citrino.json';

const params = new URLSearchParams(window.location.search);
const built = fromApi(snapshot);

const building = {
  ...built,
  fitTurn: params.get('giro') === '0' ? 0 : built.fitTurn,
  street: params.get('calle') || built.street,
};
document.title = `${building.name} · frente y calle`;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BuildingContext.Provider value={building}>
      <Viewer />
    </BuildingContext.Provider>
  </StrictMode>
);
