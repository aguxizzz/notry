// Body of the "Cómo funciona" modal: how the installment is computed and today's reference rates.
import { t } from '../i18n.js';
import { formatArs } from '../simulator.js';
import FactList from './FactList.jsx';

export default function HowItWorks({ project }) {
  return (
    <>
      <p>{t.howItWorks.choose}</p>
      <p>{t.howItWorks.ucb}</p>
      <FactList rows={[
        [t.howItWorks.cementRate, formatArs(project.cementRateArs)],
        [t.howItWorks.usdRate, formatArs(project.usdRateArs)],
      ]} />
      <p>{t.howItWorks.varies}</p>
      <p>{t.howItWorks.deed(project.writingThresholdPercent)}</p>
    </>
  );
}
