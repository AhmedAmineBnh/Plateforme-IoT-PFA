import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { listAssignableUsers, listPageUsers, savePageUsers, type AssignableUser } from '../api/assignments';
import { ApiError } from '../api/client';

type Assignments =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; users: AssignableUser[]; saved: Set<number>; selected: Set<number> };

type Notice = { kind: 'success' | 'error'; message: string };

function loadError(error: unknown) {
  return error instanceof ApiError && error.status === 404
    ? 'Ce tableau de bord est introuvable.'
    : 'Impossible de charger les attributions.';
}

function saveError(error: unknown) {
  if (error instanceof ApiError && error.status === 422) {
    return 'Un utilisateur sélectionné ne peut plus être attribué. Votre sélection est conservée.';
  }
  return 'Impossible d’enregistrer les attributions. Votre sélection est conservée.';
}

export function PageAssignmentsPanel({ pageId, title, disabled, onSavingChange, onClose }: {
  pageId: number;
  title: string;
  disabled: boolean;
  onSavingChange: (saving: boolean) => void;
  onClose: () => void;
}) {
  const headingId = useId();
  const [assignments, setAssignments] = useState<Assignments>({ status: 'loading' });
  const [request, setRequest] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const panel = useRef<HTMLElement>(null);
  const activeSave = useRef<AbortController | null>(null);
  const dirty = assignments.status === 'ready' && (
    assignments.saved.size !== assignments.selected.size ||
    Array.from(assignments.selected).some((id) => !assignments.saved.has(id))
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listAssignableUsers(controller.signal), listPageUsers(pageId, controller.signal)])
      .then(([users, pageUsers]) => {
        if (controller.signal.aborted) return;
        const saved = new Set(pageUsers.map((user) => user.id));
        const selected = new Set(users.filter((user) => saved.has(user.id)).map((user) => user.id));
        setAssignments({ status: 'ready', users, saved, selected });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setAssignments({ status: 'error', message: loadError(error) });
      });
    return () => controller.abort();
  }, [pageId, request]);

  useEffect(() => {
    // Accolades nécessaires : scrollIntoView peut renvoyer une promesse, que React prendrait pour un nettoyage.
    panel.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  useEffect(() => () => activeSave.current?.abort(), [pageId]);

  function toggleUser(id: number, checked: boolean) {
    setNotice(null);
    setAssignments((current) => {
      if (current.status !== 'ready') return current;
      const selected = new Set(current.selected);
      if (checked) selected.add(id);
      else selected.delete(id);
      return { ...current, selected };
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (assignments.status !== 'ready' || !dirty || disabled || activeSave.current) return;

    const controller = new AbortController();
    activeSave.current = controller;
    setSaving(true);
    onSavingChange(true);
    setNotice(null);
    try {
      const users = await savePageUsers(pageId, Array.from(assignments.selected), controller.signal);
      if (controller.signal.aborted) return;
      const saved = new Set(users.map((user) => user.id));
      setAssignments((current) => current.status === 'ready' ? { ...current, saved, selected: saved } : current);
      setNotice({ kind: 'success', message: 'Attributions enregistrées.' });
    } catch (error: unknown) {
      if (!controller.signal.aborted) setNotice({ kind: 'error', message: saveError(error) });
    } finally {
      if (activeSave.current === controller) activeSave.current = null;
      if (!controller.signal.aborted) {
        setSaving(false);
        onSavingChange(false);
      }
    }
  }

  return (
    <section ref={panel} className="status-panel page-assignments" aria-labelledby={headingId}>
      <div className="dashboard-list-heading">
        <h2 id={headingId}>Partager « {title} »</h2>
        <button type="button" className="devices-secondary" disabled={saving} onClick={onClose}>Fermer</button>
      </div>
      {assignments.status === 'loading' && <p role="status">Chargement des attributions…</p>}
      {assignments.status === 'error' && (
        <div className="devices-actions">
          <p className="devices-error" role="alert">{assignments.message}</p>
          <button type="button" className="devices-secondary" disabled={disabled} onClick={() => {
            setAssignments({ status: 'loading' });
            setRequest((current) => current + 1);
          }}>Réessayer</button>
        </div>
      )}
      {assignments.status === 'ready' && (
        <form className="page-assignment-form" onSubmit={(event) => void submit(event)}>
          {assignments.users.length ? (
            <fieldset className="page-assignment-users" disabled={disabled || saving}>
              <legend>Utilisateurs autorisés</legend>
              {assignments.users.map((user) => (
                <label key={user.id} className="page-assignment-user">
                  <input type="checkbox" checked={assignments.selected.has(user.id)}
                    onChange={(event) => toggleUser(user.id, event.currentTarget.checked)} />
                  <span>{user.email}</span>
                </label>
              ))}
            </fieldset>
          ) : <p>Aucun compte utilisateur disponible.</p>}
          <div className="devices-actions">
            <button type="submit" className="devices-primary" disabled={disabled || saving || !dirty}>
              {saving ? 'Enregistrement des attributions…' : 'Enregistrer les attributions'}
            </button>
            {notice && <p className={notice.kind === 'error' ? 'devices-error' : 'dashboard-saved'}
              role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.message}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
