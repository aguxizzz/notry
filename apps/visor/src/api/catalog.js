// Both project lists load the same lot developments and their project names.
import { apiRequest } from './client.js';

export const listLoteos = (token, { limit, orgId, includeLotes } = {}) => {
  const params = new URLSearchParams();
  if (limit) params.set('limit', limit);
  if (includeLotes) params.set('include_lotes', 'true');
  const qs = params.toString();
  return apiRequest(`/loteos${qs ? `?${qs}` : ''}`, { token, orgId });
};

export const listProjects = (token, { orgId } = {}) =>
  apiRequest('/projects', { token, orgId });
