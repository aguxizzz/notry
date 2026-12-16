// Body of the "Cómo funciona" modal: how the installment is computed and today's reference rates.
import { formatArs } from '../simulator.js';
import FactList from './FactList.jsx';

export default function HowItWorks({ project }) {
  return (
    <>
      <p>Elegí cuánto podés pagar por mes, un anticipo y un plazo. Tocá un lote para ver la cuota en pesos de hoy.</p>
      <p>El precio se convierte a unidades de cemento (UCB). Se descuenta el anticipo y se divide el saldo por la cantidad de cuotas.</p>
      <FactList rows={[
        ['1 UCB · bolsa de 25 kg', formatArs(project.cementRateArs)],
        ['1 dólar', formatArs(project.usdRateArs)],
      ]} />
      <p>La cantidad de UCB por cuota se mantiene. El importe en pesos cambia con el valor de la bolsa al vencimiento.</p>
      <p>Simulación de referencia. Alcanzar el {project.writingThresholdPercent}% del precio permite iniciar la escrituración, sujeto a las condiciones del contrato.</p>
    </>
  );
}
