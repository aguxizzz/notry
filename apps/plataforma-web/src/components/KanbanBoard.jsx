// Groups the shared prospect snapshot into Kanban lanes on desktop and mobile.
import { useState, useMemo } from 'react';
import { Loader } from '../ui/components';
import { usePatchProspect } from '../hooks/usePatchProspect';
import KanbanLane from './kanban/KanbanLane';
import KanbanMobileBoard from './kanban/KanbanMobileBoard';
import './KanbanBoard.css';

const CATEGORIES = ['primer_contacto', 'seguimiento', 'negociacion', 'vendido'];

const COL_META = {
  primer_contacto: { label: 'Primer Contacto', accentVar: '--kanban-contacto-accent' },
  seguimiento:     { label: 'Seguimiento',      accentVar: '--kanban-seguimiento-accent' },
  negociacion:     { label: 'Negociación',       accentVar: '--kanban-negociacion-accent' },
  vendido:         { label: 'Vendido',           accentVar: '--kanban-vendido-accent' },
};

export default function KanbanBoard({ prospectosList = [], loteos = [], advisorsList = [], loading, orgId, addToast, apiFetch, loteOwnerId, addActivity }) {
  const [dragOverCol, setDragOverCol] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [activeMobileStage, setActiveMobileStage] = useState(CATEGORIES[0]);

  const { patchProspect, patchingIds } = usePatchProspect({
    orgId,
    addToast,
    apiFetch,
    loteOwnerId,
    addActivity,
  });

  const enrichedProspects = useMemo(() => {
    const loteMap = {};
    loteos.forEach(loteo => {
      (loteo.lotes || []).forEach(lot => {
        loteMap[lot.id] = { name: lot.name, loteo_name: loteo.name };
      });
    });
    const advisorMap = {};
    advisorsList.forEach(a => { advisorMap[a.id] = a.full_name || a.name || ''; });
    return prospectosList.map(p => {
      const loteInfo = loteMap[p.lote_id] || {};
      const advisorName = advisorMap[p.advisor_id] || null;
      return {
        ...p,
        loteo_name: loteInfo.loteo_name || null,
        lote_name: loteInfo.name || null,
        advisorName,
      };
    });
  }, [prospectosList, loteos, advisorsList]);

  const columns = useMemo(() => {
    const grouped = { primer_contacto: [], seguimiento: [], negociacion: [], vendido: [] };
    enrichedProspects.forEach(p => {
      if (Object.hasOwn(grouped, p.category)) grouped[p.category].push(p);
    });
    return grouped;
  }, [enrichedProspects]);

  const handleDragStart = (e, id) => {
    e.dataTransfer.setData('prospectId', id);
    e.dataTransfer.effectAllowed = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    e.dataTransfer.setDragImage(e.currentTarget, e.clientX - rect.left, e.clientY - rect.top);
    setDraggingId(id);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
  };

  const handleDragOver = (e, cat) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverCol(cat);
  };

  const handleDrop = (e, targetCat) => {
    e.preventDefault();
    setDragOverCol(null);
    const id = e.dataTransfer.getData('prospectId');

    const prospect = enrichedProspects.find(item => item.id === id);
    if (prospect && prospect.category !== targetCat) patchProspect(id, targetCat);
  };

  if (loading) {
    return (
      <div className="kanban-board-wrapper">
        <div className="kanban-loading">
          <Loader />
        </div>
      </div>
    );
  }

  return (
    <div className="kanban-board-wrapper">

      <div className="kanban-lanes">
        {CATEGORIES.map(cat => (
          <KanbanLane
            key={cat}
            meta={COL_META[cat]}
            prospects={columns[cat]}
            isDragOver={dragOverCol === cat}
            patchingIds={patchingIds}
            draggingId={draggingId}
            onDragOver={(e) => handleDragOver(e, cat)}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDrop(e, cat)}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          />
        ))}
      </div>

      <KanbanMobileBoard
        categories={CATEGORIES}
        colMeta={COL_META}
        columns={columns}
        activeStage={activeMobileStage}
        onSelectStage={setActiveMobileStage}
      />
    </div>
  );
}
