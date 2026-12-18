// El listado se comparte entre selecciones y se invalida al crear una organización.
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../queryClient';
import { Select } from '../ui/components';
import { fetchOrganizations } from '../api/organizations';
import './OrgSwitcher.css';

export default function OrgSwitcher({ apiFetch, activeOrgId, onChangeOrg }) {
  const { data: orgs, error } = useQuery({
    queryKey: queryKeys.organizations,
    queryFn: ({ signal }) => fetchOrganizations({ apiFetch, signal }),
  });

  if (error && !orgs) {
    return <div className="org-switcher org-switcher--error">No se pudieron cargar las organizaciones</div>;
  }

  if (!orgs) {
    return <div className="org-switcher org-switcher--loading">Cargando organizaciones…</div>;
  }

  if (orgs.length === 0) {
    return <div className="org-switcher org-switcher--error">No hay organizaciones creadas</div>;
  }

  const options = orgs.map((o) => ({ value: o.org_id, label: o.org_name }));

  return (
    <div className="org-switcher">
      <Select
        id="org-switcher-select"
        ariaLabel="Organización activa"
        value={activeOrgId || ''}
        onChange={(e) => onChangeOrg(e.target.value)}
        options={options}
      />
    </div>
  );
}
