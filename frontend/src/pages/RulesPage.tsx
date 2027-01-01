import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { listProfiles, type Profile } from '../api/profiles';
import { deleteRule, listRules, saveRule, type Rule, type RuleInput } from '../api/rules';
import { RuleForm } from './RuleForm';

type RulesState = { status: 'loading' | 'error' } | { status: 'ready'; rules: Rule[]; profiles: Profile[] };
type Notice = { type: 'success' | 'error'; message: string };

const operatorLabels = { '>': 'supérieure à', '<': 'inférieure à', '=': 'égale à' };

function describe(rule: Rule, profile: Profile | undefined): string {
  const measure = profile && Object.hasOwn(profile.mapping, rule.data_key) ? profile.mapping[rule.data_key] : undefined;
  if (measure?.type === 'boolean') return `${rule.data_key} = ${rule.threshold === 1 ? 'Oui' : 'Non'}`;
  return `${rule.data_key} ${operatorLabels[rule.operator]} ${rule.threshold.toLocaleString('fr-FR')} ${measure?.unit ?? ''}`.trim();
}

export function RulesPage() {
  const [state, setState] = useState<RulesState>({ status: 'loading' });
  const [request, setRequest] = useState(0);
  const [editor, setEditor] = useState<{ rule: Rule | null } | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = editor !== null || pendingId !== null;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listRules(controller.signal), listProfiles(controller.signal)]).then(([rules, profiles]) => {
      if (!controller.signal.aborted) setState({ status: 'ready', rules, profiles });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' });
    });
    return () => controller.abort();
  }, [request]);

  function updateRules(update: (rules: Rule[]) => Rule[]) {
    setState((current) => current.status === 'ready' ? { ...current, rules: update(current.rules) } : current);
  }

  async function handleSave(input: RuleInput) {
    const id = editor?.rule?.id;
    const saved = await saveRule(input, id);
    updateRules((rules) => id === undefined ? [...rules, saved] : rules.map((rule) => rule.id === id ? saved : rule));
    setEditor(null);
    setNotice({ type: 'success', message: id === undefined ? 'Règle créée.' : 'Règle modifiée.' });
  }

  async function handleToggle({ id, ...input }: Rule) {
    setNotice(null);
    setPendingId(id);
    try {
      const saved = await saveRule({ ...input, enabled: !input.enabled }, id);
      updateRules((rules) => rules.map((rule) => rule.id === id ? saved : rule));
    } catch {
      setNotice({ type: 'error', message: 'Impossible de modifier cette règle. Réessayez.' });
    } finally {
      setPendingId(null);
    }
  }

  async function handleDelete(rule: Rule) {
    if (!window.confirm('Supprimer cette règle et tout son historique d’alarmes ?')) return;
    setNotice(null);
    setPendingId(rule.id);
    try {
      await deleteRule(rule.id).catch((error: unknown) => {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      });
      updateRules((rules) => rules.filter(({ id }) => id !== rule.id));
      setNotice({ type: 'success', message: 'Règle supprimée.' });
    } catch {
      setNotice({ type: 'error', message: 'Impossible de supprimer cette règle. Réessayez.' });
    } finally {
      setPendingId(null);
    }
  }

  return (
    <>
      <header className="page-heading devices-heading">
        <div>
          <h1>Règles d’alarme</h1>
          <p>Une règle s’applique à tous les équipements du profil. L’alarme se ferme au retour à la normale.</p>
        </div>
        <button type="button" className="devices-primary"
          disabled={state.status !== 'ready' || state.profiles.length === 0 || busy}
          onClick={() => {
            setNotice(null);
            setEditor({ rule: null });
          }}>Nouvelle règle</button>
      </header>

      {notice && (
        <p className={notice.type === 'error' ? 'devices-error' : 'devices-notice'}
          role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</p>
      )}

      {editor && state.status === 'ready' && (
        <RuleForm key={editor.rule?.id ?? 'new'} rule={editor.rule} profiles={state.profiles}
          onSave={handleSave} onCancel={() => setEditor(null)} />
      )}

      <section className="status-panel devices-list" aria-label="Règles enregistrées">
        {state.status === 'loading' && <p role="status">Chargement des règles…</p>}
        {state.status === 'error' && (
          <>
            <p className="devices-error" role="alert">Impossible de charger les règles.</p>
            <button type="button" className="devices-secondary" onClick={() => {
              setState({ status: 'loading' });
              setRequest((current) => current + 1);
            }}>Réessayer</button>
          </>
        )}
        {state.status === 'ready' && state.rules.length === 0 && (state.profiles.length === 0
          ? <p>Créez d’abord un profil. <Link className="return-link" to="/admin/profils">Créer un profil</Link></p>
          : <p>Aucune règle pour le moment.</p>)}
        {state.status === 'ready' && state.rules.length > 0 && (
          <div className="devices-table-scroll" role="region" aria-label="Liste des règles" tabIndex={0}>
            <table className="devices-table">
              <thead>
                <tr>
                  <th scope="col">Alarme quand</th>
                  <th scope="col">Profil</th>
                  <th scope="col">État</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.rules.map((rule) => {
                  const profile = state.profiles.find(({ id }) => id === rule.profile_id);
                  return (
                    <tr key={rule.id}>
                      <th scope="row">{describe(rule, profile)}</th>
                      <td>{profile?.name ?? `Profil n° ${rule.profile_id}`}</td>
                      <td>
                        <span className={rule.enabled ? 'device-status device-status-online' : 'device-status'}>
                          {rule.enabled ? 'Activée' : 'Désactivée'}
                        </span>
                      </td>
                      <td>
                        <div className="devices-actions">
                          <button type="button" className="devices-secondary" disabled={busy}
                            onClick={() => void handleToggle(rule)}>{rule.enabled ? 'Désactiver' : 'Activer'}</button>
                          <button type="button" className="devices-secondary" disabled={busy} onClick={() => {
                            setNotice(null);
                            setEditor({ rule });
                          }}>Modifier</button>
                          <button type="button" className="devices-danger" disabled={busy}
                            onClick={() => void handleDelete(rule)}>Supprimer</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
