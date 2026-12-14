import React, { useEffect, useState } from 'react';
import { CheckCircle, XCircle, Link, Clock, ChevronDown, ShieldAlert } from 'lucide-react';
import { ShareRequest } from '../types';
import { supabase } from '../lib/supabaseClient';
import { cn } from '../lib/utils';

interface ShareRequestsTabProps {
  requests: ShareRequest[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

const shareUrl = (token: string) => `${window.location.origin}/share/${token}`;

const StatusBadge = ({ status }: { status: ShareRequest['status'] }) => {
  const styles = {
    pending: 'bg-amber-500/20 text-amber-400',
    approved: 'bg-green-500/20 text-green-400',
    rejected: 'bg-red-500/20 text-red-400',
  };
  return (
    <span className={cn('text-[10px] uppercase tracking-[0.2em] font-bold px-2 py-1 rounded-lg', styles[status])}>
      {status}
    </span>
  );
};

const OwnerBadge = ({ decision }: { decision: ShareRequest['ownerDecision'] }) => {
  const map = {
    pending: { text: 'Owner: not answered yet', cls: 'bg-white/10 text-white/60' },
    approved: { text: 'Owner approved', cls: 'bg-green-500/15 text-green-400' },
    rejected: { text: 'Owner declined', cls: 'bg-red-500/15 text-red-400' },
  } as const;
  const m = map[decision];
  return <span className={cn('text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-lg', m.cls)}>{m.text}</span>;
};

const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

/** Who is asking and what they said — the accountability record. */
const Requester: React.FC<{ req: ShareRequest }> = ({ req }) => {
  const [open, setOpen] = useState(false);
  const d = req.details || {};
  const line = [d.affiliation, d.country, d.position].filter(Boolean).join(' · ');
  return (
    <div className="mt-2 space-y-2">
      <p className="text-sm text-white/50">
        Requested by <span className="text-white/80">{req.requestedByName}</span>
        {req.requesterEmail && <span className="text-white/40"> · {req.requesterEmail}</span>}
      </p>
      {line && <p className="text-xs text-white/40">{line}</p>}
      {d.purposeCategory && <p className="text-xs text-white/40">Purpose: <span className="text-white/60">{d.purposeCategory}</span></p>}
      <blockquote className="text-xs text-white/50 italic border-l-2 border-white/10 pl-3 whitespace-pre-wrap break-words">
        "{req.reason}"
      </blockquote>
      {(d.sharing || d.ethicsReference || d.referee || d.commercial !== undefined) && (
        <>
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex items-center gap-1 text-[11px] font-semibold text-white/40 hover:text-amber-300"
          >
            <ChevronDown size={12} className={cn('transition-transform', open && 'rotate-180')} />
            {open ? 'Hide details' : 'More details'}
          </button>
          {open && (
            <dl className="grid gap-x-6 gap-y-1.5 rounded-xl bg-white/[0.04] p-3 text-xs sm:grid-cols-2">
              <div><dt className="text-white/35">Will be shared with</dt><dd className="text-white/75">{d.sharing || '—'}</dd></div>
              <div>
                <dt className="text-white/35">Commercial use</dt>
                <dd className={cn(d.commercial ? 'font-semibold text-amber-300' : 'text-white/75')}>{d.commercial === undefined ? '—' : d.commercial ? 'Yes' : 'No'}</dd>
              </div>
              <div><dt className="text-white/35">Ethical clearance</dt><dd className="text-white/75">{d.ethicsReference || 'None given'}</dd></div>
              <div><dt className="text-white/35">Supervisor / referee</dt><dd className="text-white/75">{d.referee || 'None given'}</dd></div>
              <div><dt className="text-white/35">Agreed to terms</dt><dd className="text-white/75">{d.agreedToTerms ? 'Yes' : 'No'}</dd></div>
            </dl>
          )}
        </>
      )}
    </div>
  );
};

export const ShareRequestsTab: React.FC<ShareRequestsTabProps> = ({ requests, onApprove, onReject }) => {
  const pending = requests.filter(r => r.status === 'pending');
  const reviewed = requests.filter(r => r.status !== 'pending');

  // Owners' names, via the narrow public-profile function (name only).
  const [ownerNames, setOwnerNames] = useState<Record<string, string>>({});
  const ownerKey = Array.from(new Set(requests.map(r => r.ownerId).filter(Boolean))).sort().join(',');
  useEffect(() => {
    const ids = ownerKey ? ownerKey.split(',') : [];
    if (ids.length === 0) return;
    Promise.resolve(supabase.rpc('get_public_profiles', { user_ids: ids }))
      .then(({ data }: any) => {
        const map: Record<string, string> = {};
        (data || []).forEach((p: any) => { map[p.id] = p.display_name || p.username; });
        setOwnerNames(map);
      })
      .catch(() => {});
  }, [ownerKey]);

  const approve = (req: ShareRequest) => {
    if (req.ownerDecision !== 'approved') {
      const who = (req.ownerId && ownerNames[req.ownerId]) || 'The content owner';
      const why = req.ownerDecision === 'rejected' ? 'has declined this request' : 'has not answered this request yet';
      if (!window.confirm(`${who} ${why}. Approving now overrides them, and that will be recorded on the request. Continue?`)) return;
    }
    onApprove(req.id);
  };

  const header = (
    <div className="mb-6">
      <h3 className="text-xl font-bold">Share Requests</h3>
      <p className="text-sm text-white/50">
        The content owner answers first; you give the final sign-off, and can override if you need to.
      </p>
    </div>
  );

  if (requests.length === 0) {
    return (
      <div>
        {header}
        <div className="glass rounded-3xl border border-white/10 p-12 flex flex-col items-center justify-center text-center">
          <Clock size={32} className="text-white/20 mb-3" />
          <p className="text-white/40 text-sm">No share requests yet.</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {header}

      <div className="space-y-8">
        {pending.length > 0 && (
          <section>
            <h4 className="text-xs font-bold uppercase tracking-[0.3em] text-amber-500 mb-4">
              Pending Review ({pending.length})
            </h4>
            <div className="space-y-3">
              {pending.map(req => {
                const ready = req.ownerDecision === 'approved';
                return (
                  <div key={req.id} data-testid={`admin-request-${req.id}`} className="glass rounded-3xl p-5 border border-amber-500/20">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="font-bold break-words">{req.contentTitle}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <OwnerBadge decision={req.ownerDecision} />
                          {req.ownerId && ownerNames[req.ownerId] && (
                            <span className="text-[11px] text-white/35">Owner: {ownerNames[req.ownerId]}</span>
                          )}
                        </div>
                        <Requester req={req} />
                        {req.ownerNote && (
                          <p className="mt-2 rounded-xl bg-white/[0.04] p-3 text-xs text-white/55">Owner's note: {req.ownerNote}</p>
                        )}
                        <p className="text-[10px] text-white/20 mt-2">{fmt(req.requestedAt)}</p>
                      </div>
                      <div className="flex flex-col gap-2 shrink-0">
                        <button
                          onClick={() => approve(req)}
                          className={cn(
                            'px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all',
                            ready ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30' : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                          )}
                          title={ready ? undefined : 'The owner has not approved — this overrides them'}
                        >
                          {ready ? <CheckCircle size={12} /> : <ShieldAlert size={12} />}
                          {ready ? 'Approve' : 'Approve anyway'}
                        </button>
                        <button
                          onClick={() => onReject(req.id)}
                          className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-red-500/30 transition-all"
                        >
                          <XCircle size={12} /> Reject
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {reviewed.length > 0 && (
          <section>
            <h4 className="text-xs font-bold uppercase tracking-[0.3em] text-white/30 mb-4">
              Reviewed ({reviewed.length})
            </h4>
            <div className="space-y-3">
              {reviewed.map(req => (
                <div key={req.id} data-testid={`admin-request-${req.id}`} className="glass rounded-3xl p-5 border border-white/5 opacity-90">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-0.5">
                        <p className="font-bold break-words">{req.contentTitle}</p>
                        <StatusBadge status={req.status} />
                        <OwnerBadge decision={req.ownerDecision} />
                        {req.overriddenOwner && (
                          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-lg bg-amber-500/15 text-amber-300">
                            <ShieldAlert size={11} /> Approved over the owner
                          </span>
                        )}
                      </div>
                      <Requester req={req} />
                      {req.ownerNote && <p className="mt-2 text-xs text-white/40">Owner's note: {req.ownerNote}</p>}

                      {req.shareToken && (
                        <div className="flex items-center gap-2 mt-3 p-2.5 bg-white/5 rounded-xl border border-white/10">
                          <Link size={12} className="text-amber-500 shrink-0" />
                          <span className="text-[11px] text-white/40 font-mono truncate">{shareUrl(req.shareToken)}</span>
                        </div>
                      )}
                      {req.reviewedAt && <p className="text-[10px] text-white/20 mt-2">Reviewed {fmt(req.reviewedAt)}</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
