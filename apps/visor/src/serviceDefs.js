// Servicios del loteo (agua, luz, gas…): etiqueta e ícono por `tipo`.
// Las etiquetas salen del idioma del visor (i18n.js).

import {
  IconWater, IconGas, IconElectricity, IconSecurity, IconLighting, IconWaste,
} from './components/serviceIcons.jsx';
import { t } from './i18n.js';

export const SERVICE_DEFS = {
  water: { label: t.services.water, Icon: IconWater },
  electricity: { label: t.services.electricity, Icon: IconElectricity },
  gas: { label: t.services.gas, Icon: IconGas },
  lighting: { label: t.services.lighting, Icon: IconLighting },
  security: { label: t.services.security, Icon: IconSecurity },
  waste: { label: t.services.waste, Icon: IconWaste },
};

export const hasServices = (services) => (services ?? []).some((s) => SERVICE_DEFS[s?.tipo]);
