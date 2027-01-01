import { apiRequest } from './client';

export type RuleOperator = '>' | '<' | '=';

export type RuleInput = {
  profile_id: number;
  data_key: string;
  operator: RuleOperator;
  threshold: number;
  enabled: boolean;
};

export type Rule = RuleInput & { id: number };

export async function listRules(signal: AbortSignal): Promise<Rule[]> {
  const response = await apiRequest('/rules', { signal });
  const rules: unknown = await response.json();
  if (!Array.isArray(rules)) throw new Error('Liste de règles invalide');
  return rules;
}

export async function saveRule(input: RuleInput, id?: number): Promise<Rule> {
  const isNew = id === undefined;
  const response = await apiRequest(isNew ? '/rules' : `/rules/${id}`, {
    method: isNew ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return response.json();
}

export async function deleteRule(id: number): Promise<void> {
  await apiRequest(`/rules/${id}`, { method: 'DELETE' });
}
