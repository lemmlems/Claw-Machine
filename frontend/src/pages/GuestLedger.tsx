import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { GuestQrCard } from '../components/GuestQrCard';
import { PageHeader } from '../components/PageHeader';
import { QrAccessSettings } from '../components/QrAccessSettings';
import type { HostPayload } from '../types';

export function GuestLedger({ onLogout }: { onLogout: () => void }) {
  const [hostState, setHostState] = useState<HostPayload | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<'EMPLOYEE' | 'INTERN'>('EMPLOYEE');
  const [selectedGuestIds, setSelectedGuestIds] = useState<string[]>([]);
  const [isDeletingGuests, setIsDeletingGuests] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [awaitingPageIndex, setAwaitingPageIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const searchQuery = searchTerm.trim().toLowerCase();
  const awaitingPageCount = Math.ceil(
    (hostState?.participants.filter((participant) =>
      participant.status === 'INACTIVE' && participant.name.toLowerCase().includes(searchQuery),
    ).length ?? 0) / 5,
  );
  const currentAwaitingPageIndex = Math.min(awaitingPageIndex, Math.max(awaitingPageCount - 1, 0));

  const refreshHost = useCallback(async () => {
    const payload = await apiRequest<HostPayload>('/api/event');
    setHostState(payload);
    setSelectedGuestIds((current) => current.filter(
      (id) => payload.participants.some((participant) => participant.id === id),
    ));
  }, []);

  useEffect(() => {
    void refreshHost().catch((error: unknown) => {
      setFormError(error instanceof Error ? error.message : 'Unable to load the guest ledger.');
    });

    const stream = new EventSource('/api/events/stream');
    stream.addEventListener('state', () => {
      void refreshHost().catch((error: unknown) => {
        setFormError(error instanceof Error ? error.message : 'Unable to refresh the guest ledger.');
      });
    });
    return () => stream.close();
  }, [refreshHost]);

  useEffect(() => {
    if (awaitingPageIndex !== currentAwaitingPageIndex) {
      setAwaitingPageIndex(currentAwaitingPageIndex);
    }
  }, [awaitingPageIndex, currentAwaitingPageIndex]);

  const addGuest = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await apiRequest('/api/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, role }),
      });
      setName('');
      setFormError(null);
      await refreshHost();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to add this guest.');
    }
  };

  const markGuestArrived = async (participantId: string) => {
    try {
      await apiRequest(`/api/participants/${encodeURIComponent(participantId)}/arrive`, {
        method: 'POST',
      });
      setFormError(null);
      await refreshHost();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to mark guest as arrived.');
    }
  };

  const toggleGuestSelection = (participantId: string) => {
    setSelectedGuestIds((current) => current.includes(participantId)
      ? current.filter((id) => id !== participantId)
      : [...current, participantId]);
  };

  const deleteSelectedGuests = async () => {
    setIsDeletingGuests(true);
    try {
      await apiRequest('/api/participants', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedGuestIds }),
      });
      setSelectedGuestIds([]);
      setFormError(null);
      await refreshHost();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to delete the selected guests.');
    } finally {
      setIsDeletingGuests(false);
    }
  };

  if (!hostState) {
    return <main className="app-shell"><p className="form-error">{formError ?? 'Loading the guest ledger…'}</p></main>;
  }

  const arrivedNames = hostState.participants.filter(
    (participant) => participant.status === 'ACTIVE' || participant.status === 'WON',
  );
  const inactiveNames = hostState.participants.filter((participant) => participant.status === 'INACTIVE');
  const matchingArrivedNames = arrivedNames.filter((participant) =>
    participant.name.toLowerCase().includes(searchQuery),
  );
  const matchingInactiveNames = inactiveNames.filter((participant) =>
    participant.name.toLowerCase().includes(searchQuery),
  );
  const visibleInactiveNames = matchingInactiveNames.slice(
    currentAwaitingPageIndex * 5,
    (currentAwaitingPageIndex + 1) * 5,
  );
  const wonNames = hostState.participants.filter(
    (participant) => participant.status === 'WON' || participant.hasWon,
  );
  const isLocalAddress = hostState.publicAddress.isLocal;
  const printTicketPages = Array.from(
    { length: Math.ceil(inactiveNames.length / 10) },
    (_unused, pageIndex) => inactiveNames.slice(pageIndex * 10, (pageIndex + 1) * 10),
  );

  return (
    <div className="app-shell">
      <PageHeader>
        <button type="button" className="nav-button" onClick={onLogout}>Sign out</button>
      </PageHeader>
      <div className="host-layout">
        <aside className="sidebar panel">
          <h2>Guest Ledger</h2>
          <form onSubmit={addGuest} className="guest-form">
            <label htmlFor="name">New guest</label>
            <input
              id="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Lady Henrietta Hyde"
            />
            <div className="role-checklist" role="group" aria-label="Guest role">
              <label className={`role-check-item ${role === 'EMPLOYEE' ? 'checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={role === 'EMPLOYEE'}
                  onChange={() => setRole('EMPLOYEE')}
                />
                <span>Employee</span>
              </label>
              <label className={`role-check-item ${role === 'INTERN' ? 'checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={role === 'INTERN'}
                  onChange={() => setRole('INTERN')}
                />
                <span>Intern / Guest</span>
              </label>
            </div>
            <button
              type="button"
              className="secondary-button delete-guests-button"
              onClick={() => void deleteSelectedGuests()}
              disabled={selectedGuestIds.length === 0 || isDeletingGuests}
            >
              Delete Guests
            </button>
            <button type="submit" className="primary-button">Add to the Ball</button>
          </form>

          {formError && <p className="form-error" role="alert">{formError}</p>}

          <div className="status-grid">
            <div className="stat-box"><span>Awaiting Invitation</span><strong>{inactiveNames.length}</strong></div>
            <div className="stat-box"><span>Arrived</span><strong>{arrivedNames.length}</strong></div>
            <div className="stat-box"><span>Chosen</span><strong>{wonNames.length}</strong></div>
          </div>

          <QrAccessSettings
            qrAccess={hostState.qrAccess}
            refreshHost={refreshHost}
            onError={setFormError}
          />
        </aside>

        <main className="panel main-panel">
          <div className="guest-search">
            <input
              type="search"
              aria-label="Search guests"
              placeholder="Search guests by name"
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
                setAwaitingPageIndex(0);
              }}
            />
          </div>
          <div className="print-actions">
            <button type="button" className="secondary-button" onClick={() => window.print()} disabled={isLocalAddress}>
              Print invitations
            </button>
          </div>

          <div className="columns">
            <section className="list-panel">
              <h3>Awaiting Invitation</h3>
              <div className="guest-list">
                {inactiveNames.length === 0 ? (
                  <p className="empty-state">No guests have arrived yet. The ballroom awaits.</p>
                ) : matchingInactiveNames.length === 0 ? (
                  <p className="empty-state">No awaiting guests match your search.</p>
                ) : visibleInactiveNames.map((participant) => (
                  <article
                    key={participant.id}
                    className={`guest-card-item inactive ${selectedGuestIds.includes(participant.id) ? 'selected' : ''}`}
                    role="checkbox"
                    aria-label={`Select ${participant.name}`}
                    aria-checked={selectedGuestIds.includes(participant.id)}
                    aria-disabled={isDeletingGuests}
                    tabIndex={0}
                    onClick={() => {
                      if (!isDeletingGuests) toggleGuestSelection(participant.id);
                    }}
                    onKeyDown={(event) => {
                      if (
                        !isDeletingGuests &&
                        event.target === event.currentTarget &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault();
                        toggleGuestSelection(participant.id);
                      }
                    }}
                  >
                    <div className="mini-seal" />
                    <div className="guest-card-details">
                      <h4>{participant.name}</h4>
                      <small>Awaiting Invitation · {participant.role === 'EMPLOYEE' ? 'Employee' : 'Intern / Guest'}</small>
                      <div className="guest-card-actions">
                        <button
                          type="button"
                          className="secondary-button compact-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void markGuestArrived(participant.id);
                          }}
                        >
                          Mark arrived
                        </button>
                      </div>
                    </div>
                    <div onClick={(event) => event.stopPropagation()}>
                      <GuestQrCard participant={participant} disabled={isLocalAddress} />
                    </div>
                  </article>
                ))}
              </div>
              {awaitingPageCount > 1 && (
                <nav className="pagination-controls" aria-label="Awaiting invitation pages">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setAwaitingPageIndex(currentAwaitingPageIndex - 1)}
                    disabled={currentAwaitingPageIndex === 0}
                  >
                    Back
                  </button>
                  <span aria-live="polite">
                    Page {currentAwaitingPageIndex + 1} of {awaitingPageCount}
                  </span>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setAwaitingPageIndex(currentAwaitingPageIndex + 1)}
                    disabled={currentAwaitingPageIndex === awaitingPageCount - 1}
                  >
                    Next
                  </button>
                </nav>
              )}
            </section>

            <section className="list-panel">
              <h3>Arrived</h3>
              <div className="guest-list">
                {arrivedNames.length === 0 ? (
                  <p className="empty-state">No guests have arrived yet. The ballroom awaits.</p>
                ) : matchingArrivedNames.length === 0 ? (
                  <p className="empty-state">No arrived guests match your search.</p>
                ) : matchingArrivedNames.map((participant) => {
                  const isChosen = participant.status === 'WON' || participant.hasWon;
                  const roleLabel = participant.role === 'EMPLOYEE' ? 'Employee' : 'Intern / Guest';
                  const activatedAt = participant.activatedAt ? new Date(participant.activatedAt) : null;
                  return (
                    <article
                      key={participant.id}
                      className={`guest-card-item active ${selectedGuestIds.includes(participant.id) ? 'selected' : ''}`}
                      role="checkbox"
                      aria-label={`Select ${participant.name}`}
                      aria-checked={selectedGuestIds.includes(participant.id)}
                      aria-disabled={isDeletingGuests}
                      tabIndex={0}
                      onClick={() => {
                        if (!isDeletingGuests) toggleGuestSelection(participant.id);
                      }}
                      onKeyDown={(event) => {
                        if (
                          !isDeletingGuests &&
                          event.target === event.currentTarget &&
                          (event.key === 'Enter' || event.key === ' ')
                        ) {
                          event.preventDefault();
                          toggleGuestSelection(participant.id);
                        }
                      }}
                    >
                      <div className="mini-seal" />
                      <div className="guest-card-details">
                        <h4>{participant.name}</h4>
                        <small>{isChosen ? `Arrived · ${roleLabel} · Chosen` : `Arrived · ${roleLabel}`}</small>
                        {activatedAt && !Number.isNaN(activatedAt.getTime()) && (
                          <small className="guest-arrival-time">
                            Arrived at{' '}
                            <time dateTime={activatedAt.toISOString()}>
                              {activatedAt.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                            </time>
                          </small>
                        )}
                      </div>
                      <span className="chip">{isChosen ? 'Chosen' : 'Ready'}</span>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="print-tickets-sheet" aria-hidden="true">
            {printTicketPages.map((page, pageIndex) => (
              <div key={`ticket-page-${pageIndex}`} className="print-ticket-page">
                {page.map((participant) => (
                  <article key={`ticket-${participant.id}`} className="print-ticket">
                    <div className="print-ticket-outer">
                      <div className="print-ticket-inner">
                        <div className="ticket-diamonds ticket-diamonds-left" aria-hidden="true">
                          {Array.from({ length: 17 }).map((_, i) => (
                            <span key={`dl-${i}`}>◆</span>
                          ))}
                        </div>
                        <div className="ticket-diamonds ticket-diamonds-right" aria-hidden="true">
                          {Array.from({ length: 17 }).map((_, i) => (
                            <span key={`dr-${i}`}>◆</span>
                          ))}
                        </div>

                        <svg className="ticket-corner-stars ticket-corner-stars-top" viewBox="0 0 180 22" aria-hidden="true">
                          {/* Top-left colored stars */}
                          <polygon points="10,2 11.8,6.5 16.5,8 11.8,9.5 10,14 8.2,9.5 3.5,8 8.2,6.5" fill="#c9a84c" />
                          <polygon points="22,3 23.1,5.6 25.8,6.5 23.1,7.4 22,10 20.9,7.4 18.2,6.5 20.9,5.6" fill="#7e5265" />
                          <polygon points="9,15 10,17.2 12.2,18 10,18.8 9,21 8,18.8 5.8,18 8,17.2" fill="#4a6b82" />
                          {/* Top-right colored stars */}
                          <polygon points="170,2 171.8,6.5 176.5,8 171.8,9.5 170,14 168.2,9.5 163.5,8 168.2,6.5" fill="#c9a84c" />
                          <polygon points="158,3 159.1,5.6 161.8,6.5 159.1,7.4 158,10 156.9,7.4 154.2,6.5 156.9,5.6" fill="#7e5265" />
                          <polygon points="171,15 172,17.2 174.2,18 172,18.8 171,21 170,18.8 167.8,18 170,17.2" fill="#4a6b82" />
                        </svg>

                        <div className="ticket-masthead">
                          <img
                            src="/phone_lady_whistledown.png"
                            alt=""
                            className="ticket-masthead-logo"
                          />
                          <div className="ticket-masthead-title">Lady Whistledown’s</div>
                          <div className="ticket-masthead-sub">SOCIETY PAPERS</div>
                          <div className="ticket-masthead-rule">
                            EXTRAORDINARY PEOPLE. EXTRAORDINARY NEWS.
                          </div>
                        </div>

                        <div className="ticket-header">
                          <h2 className="ticket-heading">Dearest Gentle Reader,</h2>
                          <p className="ticket-subtext">
                            you have this author’s warmest gratitude for attending
                          </p>
                        </div>

                        <div className="ticket-qr-center">
                          {participant.qrCode && (
                            <div className="ticket-qr-frame">
                              <img src={participant.qrCode} alt="" />
                            </div>
                          )}
                        </div>

                        <div className="ticket-guest-name-box">
                          <span className="ticket-name-star">✦</span>
                          <span className="print-ticket-name">{participant.name}</span>
                          <span className="ticket-name-star">✦</span>
                        </div>

                        <svg className="ticket-corner-stars ticket-corner-stars-bottom" viewBox="0 0 180 22" aria-hidden="true">
                          {/* Bottom corner colored stars */}
                          <polygon points="10,8 11.8,12.5 16.5,14 11.8,15.5 10,20 8.2,15.5 3.5,14 8.2,12.5" fill="#c9a84c" />
                          <polygon points="22,12 23.1,14.6 25.8,15.5 23.1,16.4 22,19 20.9,16.4 18.2,15.5 20.9,14.6" fill="#7e5265" />
                          <polygon points="9,1 10,3.2 12.2,4 10,4.8 9,7 8,4.8 5.8,4 8,3.2" fill="#4a6b82" />
                          <polygon points="170,8 171.8,12.5 176.5,14 171.8,15.5 170,20 168.2,15.5 163.5,14 168.2,12.5" fill="#c9a84c" />
                          <polygon points="158,12 159.1,14.6 161.8,15.5 159.1,16.4 158,19 156.9,16.4 154.2,15.5 156.9,14.6" fill="#7e5265" />
                          <polygon points="171,1 172,3.2 174.2,4 172,4.8 171,7 170,4.8 167.8,4 170,3.2" fill="#4a6b82" />
                        </svg>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ))}
          </section>
        </main>
      </div>
    </div>
  );
}
