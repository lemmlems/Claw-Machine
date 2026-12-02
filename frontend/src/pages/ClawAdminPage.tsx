import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { PageHeader } from '../components/PageHeader';
import type { HostPayload } from '../types';

export function ClawAdminPage({ onLogout }: { onLogout: () => void }) {
  const [hostState, setHostState] = useState<HostPayload | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestRole, setGuestRole] = useState<'EMPLOYEE' | 'INTERN'>('EMPLOYEE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUpdatingMode, setIsUpdatingMode] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const refreshHost = useCallback(async () => {
    const payload = await apiRequest<HostPayload>('/api/event');
    setHostState(payload);
  }, []);

  useEffect(() => {
    void refreshHost().catch((error: unknown) => {
      setFormError(error instanceof Error ? error.message : 'Unable to load the Promenade Claw admin controls.');
    });

    const stream = new EventSource('/api/events/stream');
    stream.addEventListener('state', (event) => {
      try {
        const nextPayload = JSON.parse((event as MessageEvent).data) as HostPayload;
        setHostState(nextPayload);
      } catch {
        void refreshHost().catch((error: unknown) => {
          setFormError(error instanceof Error ? error.message : 'Unable to refresh the Promenade Claw state.');
        });
      }
    });
    return () => stream.close();
  }, [refreshHost]);

  const prizeCategory = hostState?.clawSettings?.prizeCategory ?? 'MINOR';
  const internGuestMode = prizeCategory === 'INTERN_GUESTS';

  const updateClawSettings = async (next: {
    prizeCategory: 'MINOR' | 'MAJOR' | 'INTERN_GUESTS';
  }) => {
    setIsUpdatingMode(true);
    setFormError(null);
    try {
      const response = await apiRequest<{ ok: boolean; payload?: HostPayload }>('/api/events/claw-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (response.payload) {
        setHostState(response.payload);
      } else {
        await refreshHost();
      }
      const modeLabel = next.prizeCategory === 'INTERN_GUESTS'
        ? 'Interns and Guests'
        : `${next.prizeCategory === 'MAJOR' ? 'Major' : 'Minor'} Prizes`;
      const roleLabel = next.prizeCategory === 'INTERN_GUESTS' ? 'Interns and Guests' : 'Employees';
      setStatusNotice(`${modeLabel} active — only ${roleLabel} are shown on the Promenade Claw.`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to update prize mode.');
    } finally {
      setIsUpdatingMode(false);
    }
  };

  const addGuestManually = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = guestName.trim();
    if (!trimmed) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await apiRequest('/api/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed, role: guestRole, arrived: true }),
      });
      setGuestName('');
      const selectedRole = internGuestMode ? 'INTERN' : 'EMPLOYEE';
      if (guestRole !== selectedRole) {
        setStatusNotice(`${trimmed} added as ${guestRole === 'EMPLOYEE' ? 'an Employee' : 'Intern / Guest'}. Select ${guestRole === 'EMPLOYEE' ? 'Minor or Major Prizes' : 'Only for intern and guests'} to show them on the Promenade Claw.`);
      } else {
        setStatusNotice(`${trimmed} added as ${guestRole === 'EMPLOYEE' ? 'an Employee' : 'Intern / Guest'} and is shown on the Promenade Claw.`);
      }
      await refreshHost();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to add this guest.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!hostState) {
    return (
      <main className="app-shell">
        <p className="form-error">{formError ?? 'Loading Promenade Claw Admin…'}</p>
      </main>
    );
  }

  const eligibleInClaw = hostState.participants.filter((participant) => {
    const roleMatchesMode = internGuestMode
      ? participant.role === 'INTERN'
      : participant.role === 'EMPLOYEE';
    if (!roleMatchesMode || (participant.status !== 'ACTIVE' && participant.status !== 'WON')) {
      return false;
    }
    if (participant.status === 'ACTIVE') return true;
    return !participant.hasUncategorizedWin && !participant.prizeCategoriesWon?.includes(prizeCategory);
  });
  const activeEmployees = hostState.participants.filter(
    (participant) => (participant.status === 'ACTIVE' || participant.status === 'WON') && participant.role === 'EMPLOYEE',
  );
  const activeInterns = hostState.participants.filter(
    (participant) => (participant.status === 'ACTIVE' || participant.status === 'WON') && participant.role === 'INTERN',
  );

  const activeModeSummary = internGuestMode
    ? 'Interns & Guests'
    : `${prizeCategory === 'MAJOR' ? 'Major' : 'Minor'} Prizes · Employees`;
  const activeRoleLabel = internGuestMode ? 'Interns and Guests' : 'Employees';

  return (
    <div className="app-shell">
      <PageHeader>
        <button type="button" className="nav-button" onClick={onLogout}>Sign out</button>
      </PageHeader>

      <div className="host-layout">
        <aside className="sidebar panel">
          <div>
            <p className="eyebrow">Promenade Claw Admin</p>
            <h2>Add Guests Manually</h2>
          </div>

          <form onSubmit={addGuestManually} className="guest-form">
            <label htmlFor="manual-guest-name">Guest name</label>
            <input
              id="manual-guest-name"
              value={guestName}
              onChange={(event) => setGuestName(event.target.value)}
              placeholder="Lady Henrietta Hyde"
              disabled={isSubmitting}
            />
            <div className="role-checklist" role="group" aria-label="Guest role">
              <label className={`role-check-item ${guestRole === 'EMPLOYEE' ? 'checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={guestRole === 'EMPLOYEE'}
                  onChange={() => setGuestRole('EMPLOYEE')}
                  disabled={isSubmitting}
                />
                <span>Employee</span>
              </label>
              <label className={`role-check-item ${guestRole === 'INTERN' ? 'checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={guestRole === 'INTERN'}
                  onChange={() => setGuestRole('INTERN')}
                  disabled={isSubmitting}
                />
                <span>Intern / Guest</span>
              </label>
            </div>
            <button type="submit" className="primary-button" disabled={isSubmitting || !guestName.trim()}>
              {isSubmitting ? 'Adding…' : 'Add to the Claw'}
            </button>
          </form>

          {formError && <p className="form-error" role="alert">{formError}</p>}
          {statusNotice && <p className="claw-admin-notice" role="status">{statusNotice}</p>}

          <div className="status-grid">
            <div className="stat-box"><span>In Claw</span><strong>{eligibleInClaw.length}</strong></div>
            <div className="stat-box"><span>Employees</span><strong>{activeEmployees.length}</strong></div>
            <div className="stat-box"><span>Interns / Guests</span><strong>{activeInterns.length}</strong></div>
          </div>
        </aside>

        <main className="panel main-panel">
          <section className="list-panel claw-admin-prize-panel">
            <div className="claw-admin-prize-header">
              <div>
                <p className="eyebrow">Claw Configuration</p>
                <h2>Prize Mode Controls</h2>
              </div>
              <span className="claw-mode-pill">{activeModeSummary}</span>
            </div>

            <div className="claw-admin-mode-bar" role="group" aria-label="Prize category selection">
              <button
                type="button"
                className="claw-prize-button"
                aria-pressed={prizeCategory === 'MINOR'}
                disabled={isUpdatingMode}
                onClick={() => void updateClawSettings({
                  prizeCategory: 'MINOR',
                })}
              >
                Minor Prizes
              </button>
              <button
                type="button"
                className="claw-prize-button"
                aria-pressed={prizeCategory === 'MAJOR'}
                disabled={isUpdatingMode}
                onClick={() => void updateClawSettings({
                  prizeCategory: 'MAJOR',
                })}
              >
                Major Prizes
              </button>
              <button
                type="button"
                className="claw-prize-button"
                aria-pressed={internGuestMode}
                disabled={isUpdatingMode}
                onClick={() => void updateClawSettings({
                  prizeCategory: 'INTERN_GUESTS',
                })}
              >
                Only for intern and guests
              </button>
            </div>
          </section>

          <section className="list-panel">
            <div className="claw-admin-prize-header">
              <div>
                <p className="eyebrow">Live Vitrine Preview</p>
                <h2>{activeRoleLabel} Currently on the Claw ({eligibleInClaw.length})</h2>
              </div>
              <a
                href="/claw"
                target="_blank"
                rel="noopener noreferrer"
                className="secondary-button"
                style={{ textDecoration: 'none' }}
              >
                Open User Promenade Claw ↗
              </a>
            </div>

            <div className="claw-admin-roster">
              {eligibleInClaw.length === 0 ? (
                <p className="empty-state">No eligible {activeRoleLabel} are currently in the claw vitrine.</p>
              ) : (
                eligibleInClaw.map((participant) => (
                  <div key={participant.id} className="claw-admin-roster-item">
                    <strong>{participant.name}</strong>
                    <span className="claw-role-tag">
                      {participant.role === 'EMPLOYEE' ? 'Employee' : 'Intern / Guest'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
