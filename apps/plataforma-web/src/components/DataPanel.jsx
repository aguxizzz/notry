// "Datos" section of Cuenta: deletes the org's visor measurements (by loteo) and its recent
// activity (by feed), all of it or a range of days. onAnalyticsReset / onActivityReset let App
// refetch what the views show, which would otherwise keep the deleted data.
import { useMemo, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Panel, Select } from '../ui/components';
import ConfirmModal from './ConfirmModal';
import { resetOrgAnalytics } from '../api/organizations';
import { deleteActivityLogs } from '../api/activityLogs';
import { RESET_PERIODS, buildResetFilter, isFullReset } from '../utils/dataReset';
import './DataPanel.css';

const ACTIVITY_OPTIONS = [
  { value: 'all', label: 'Toda la actividad' },
  { value: 'inventory', label: 'Inventario' },
  { value: 'clients', label: 'Clientes' },
];

const measurementCount = (result) => (result?.visor_events_deleted ?? 0) + (result?.lote_clicks_deleted ?? 0);
const toDisplayDate = (isoDate) => isoDate.split('-').reverse().join('/');

/**
 * One deletable kind of data: a target select (loteo or feed), the period, and a confirm
 * modal that first counts what the filter takes. `request({ filter, dryRun })` resolves
 * to that count; `describe(target, label)` words the confirmation for a partial delete.
 */
function ResetField({
  id, label, description, note, targetLabel, targetOptions, toTarget,
  request, describe, fullScope, titles, messages, onReset, addToast,
}) {
  const [target, setTarget] = useState('all');
  const [period, setPeriod] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  // Records the dry run found: null while counting.
  const [preview, setPreview] = useState(null);
  // Closing the modal while a count is in flight must not show that count next time.
  const previewRequest = useRef(0);

  const filter = buildResetFilter({ target: target === 'all' ? {} : toTarget(target), period, from, to });
  const fullReset = isFullReset(filter);

  async function openConfirm() {
    const requestId = ++previewRequest.current;
    setPreview(null);
    setConfirmOpen(true);
    try {
      const count = await request({ filter, dryRun: true });
      if (requestId === previewRequest.current) setPreview(count);
    } catch (err) {
      if (requestId !== previewRequest.current) return;
      setConfirmOpen(false);
      addToast?.(err.message || 'No se pudo calcular qué datos se borrarían', 'error');
    }
  }

  function closeConfirm() {
    previewRequest.current += 1;
    setConfirmOpen(false);
  }

  async function handleReset() {
    setResetting(true);
    try {
      const total = await request({ filter });
      onReset?.();
      addToast?.(total > 0 ? messages.done(total) : messages.empty, 'success');
      setConfirmOpen(false);
    } catch (err) {
      addToast?.(err.message || messages.error, 'error');
    } finally {
      setResetting(false);
    }
  }

  const periodLabel = period === 'custom'
    ? [from && `desde el ${toDisplayDate(from)}`, to && `hasta el ${toDisplayDate(to)}`].filter(Boolean).join(' ')
    : RESET_PERIODS.find(option => option.value === period)?.label.toLowerCase();
  const scope = fullReset
    ? fullScope
    : describe(target, targetOptions.find(option => option.value === target)?.label) + (period === 'all' ? '' : `, ${periodLabel}`);

  return (
    <div className="cfg-field">
      <span className="cfg-field-label">{label}</span>
      <span className="cfg-field-value">{description}</span>

      <div className="data-panel-filters">
        <Select
          id={`${id}-target`}
          className="data-panel-target"
          ariaLabel={targetLabel}
          size="sm"
          value={target}
          onChange={e => setTarget(e.target.value)}
          options={targetOptions}
        />
        <Select
          id={`${id}-period`}
          className="data-panel-period"
          ariaLabel="Período a borrar"
          size="sm"
          value={period}
          onChange={e => setPeriod(e.target.value)}
          options={RESET_PERIODS}
        />
        {period === 'custom' && (
          <div className="data-panel-range">
            <div className="form-group">
              <label htmlFor={`${id}-from`}>Desde</label>
              <input id={`${id}-from`} type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor={`${id}-to`}>Hasta</label>
              <input id={`${id}-to`} type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} />
            </div>
          </div>
        )}
        <Button type="button" variant="danger" size="sm" onClick={openConfirm} disabled={!filter}>
          <Trash2 size={14} /> {fullReset ? 'Borrar todo' : 'Borrar selección'}
        </Button>
      </div>

      <span className="cfg-field-note">{note}</span>

      <ConfirmModal
        isOpen={confirmOpen}
        title={fullReset ? titles.full : titles.partial}
        message={`Se eliminará ${scope}. Esta acción no se puede deshacer.`}
        confirmLabel="Borrar datos"
        loading={resetting}
        confirmDisabled={!preview}
        onConfirm={handleReset}
        onCancel={closeConfirm}
      >
        <p className="data-panel-count" aria-live="polite">
          {preview === null
            ? 'Contando registros…'
            : preview === 0
              ? 'No hay datos en esta selección.'
              : `${preview.toLocaleString('es-AR')} registros.`}
        </p>
      </ConfirmModal>
    </div>
  );
}

export default function DataPanel({ apiFetch, addToast, onAnalyticsReset, onActivityReset, loteos = [], projects = [] }) {
  // Stage names repeat across projects ("Etapa 1"), so the project goes first when there is one.
  const loteoOptions = useMemo(() => {
    const projectName = new Map(projects.map(project => [project.id, project.name]));
    return [
      { value: 'all', label: 'Todos los loteos' },
      ...loteos.map(loteo => {
        const project = projectName.get(loteo.project_id);
        return { value: loteo.id, label: project && project !== loteo.name ? `${project} · ${loteo.name}` : loteo.name };
      }),
    ];
  }, [loteos, projects]);

  return (
    <Panel as="section" className="cfg-card data-panel" flush>
      <div className="cfg-card-head">
        <div className="cfg-card-head-title">
          <h3>Datos</h3>
        </div>
      </div>

      <div className="cfg-card-body">
        <ResetField
          id="data-reset-analytics"
          label="Datos de medición"
          description="Sesiones, pasos del embudo y clicks registrados en el visor público."
          note="Elegí un loteo, un período o los dos. Sin filtros se borra todo. No afecta a los prospectos."
          targetLabel="Loteo a borrar"
          targetOptions={loteoOptions}
          toTarget={loteoId => ({ loteo_ids: [loteoId] })}
          request={async args => measurementCount(await resetOrgAnalytics({ apiFetch, ...args }))}
          describe={(loteoId, loteo) => `las sesiones, el embudo y los clicks de ${loteoId === 'all' ? 'todos los loteos' : loteo}`}
          fullScope="todo el historial de sesiones, embudo de conversión y clicks del visor público de esta organización"
          titles={{ full: '¿Borrar todos los datos de medición?', partial: '¿Borrar estos datos de medición?' }}
          messages={{
            done: total => `Datos de medición eliminados (${total} registros)`,
            empty: 'No había datos de medición para eliminar',
            error: 'No se pudieron eliminar los datos de medición',
          }}
          onReset={onAnalyticsReset}
          addToast={addToast}
        />
        <ResetField
          id="data-reset-activity"
          label="Actividad reciente"
          description="Movimientos de inventario y clientes que muestran los feeds de Inicio, Inventario y Clientes."
          note="Para borrar una entrada sola, usá el ícono de la papelera en el feed. No borra lotes ni prospectos."
          targetLabel="Actividad a borrar"
          targetOptions={ACTIVITY_OPTIONS}
          toTarget={scope => ({ scope })}
          request={async args => (await deleteActivityLogs({ apiFetch, ...args }))?.deleted ?? 0}
          describe={(scope, feed) => (scope === 'all' ? 'toda la actividad' : `la actividad de ${feed.toLowerCase()}`)}
          fullScope="toda la actividad reciente de esta organización"
          titles={{ full: '¿Borrar toda la actividad?', partial: '¿Borrar esta actividad?' }}
          messages={{
            done: total => `Actividad eliminada (${total} registros)`,
            empty: 'No había actividad para eliminar',
            error: 'No se pudo eliminar la actividad',
          }}
          onReset={onActivityReset}
          addToast={addToast}
        />
      </div>
    </Panel>
  );
}
