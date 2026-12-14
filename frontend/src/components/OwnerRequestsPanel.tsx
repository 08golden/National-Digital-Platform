import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Check, Inbox, AlertTriangle, Building2, MapPin, BriefcaseBusiness, Target, Share2, BadgeDollarSign, FileCheck2, UserRound } from 'lucide-react';
import { ShareRequest } from '../types';
import { useShareRequests } from '../contexts/ShareRequestsContext';
import { cn } from '../lib/utils';

interface OwnerRequestsPanelProps {
  onClose: () => void;
}

const Detail: React.FC<{ icon: React.ReactNode; label: string; value?: string | null; flag?: boolean }> = ({ icon, label, value, flag }) => (
  <div className="min-w-0">
    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-white/35">{icon}{label}</p>
    <p className={cn('mt-0.5 break-words text-sm', value ? (flag ? 'font-semibold text-amber-300' : 'text-white/80') : 'italic text-white/25')}>
      {value || 'Not provided'}
    </p>
  </div>
);

/** What an owner should understand about where a request stands after they have answered. */
const outcome = (r: ShareRequest) => {
  if (r.status === 'approved') return { text: 'Approved — the requester has access.', tone: 'text-green-400' };
  if (r.status === 'rejected') return { text: 'Declined by an administrator.', tone: 'text-red-400' };
  if (r.ownerDecision === 'approved') return { text: 'You approved it. Waiting for administrator sign-off.', tone: 'text-amber-400' };
  return { text: "You declined it. An administrator makes the final decision and can still override.", tone: 'text-white/50' };
};

/**
 * Requests other people have made for material the signed-in contributor
 * uploaded. The owner answers first; an administrator then signs off.
 */
export const OwnerRequestsPanel: React.FC<OwnerRequestsPanelProps> = ({ onClose }) => {
  const { ownerQueue, decideAsOwner } = useShareRequests();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const waiting = ownerQueue.filter((r) => r.status === 'pending' && r.ownerDecision === 'pending');
  const decided = ownerQueue.filter((r) => !(r.status === 'pending' && r.ownerDecision === 'pending'));

  const decide = async (r: ShareRequest, decision: 'approved' | 'rejected') => {
    setBusyId(r.id);
    setError('');
    try {
      await decideAsOwner(r.id, decision, notes[r.id]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your decision could not be saved. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  // A plain function, not a component: a component declared here would be a new
  // type on every keystroke in the note box, remounting it and dropping focus.
  const renderCard = (r: ShareRequest, actionable: boolean) => {
    const d = r.details || {};
    return (
      <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5" data-testid={`owner-request-${r.id}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words font-bold">{r.contentTitle}</p>
            <p className="mt-0.5 text-xs text-white/40">Requested {new Date(r.requestedAt).toLocaleDateString()}</p>
          </div>
          {!actionable && <span className={cn('text-xs font-semibold', outcome(r).tone)}>{outcome(r).text}</span>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Detail icon={<UserRound size={11} />} label="Requester" value={[r.requestedByName, r.requesterEmail].filter(Boolean).join(' · ')} />
          <Detail icon={<Building2 size={11} />} label="Affiliation" value={d.affiliation} />
          <Detail icon={<MapPin size={11} />} label="Country" value={d.country} />
          <Detail icon={<BriefcaseBusiness size={11} />} label="Position" value={d.position} />
          <Detail icon={<Target size={11} />} label="Purpose" value={d.purposeCategory} />
          <Detail icon={<Share2 size={11} />} label="Will be shared with" value={d.sharing} />
          <Detail icon={<BadgeDollarSign size={11} />} label="Commercial use" value={d.commercial === undefined ? null : d.commercial ? 'Yes' : 'No'} flag={d.commercial === true} />
          <Detail icon={<FileCheck2 size={11} />} label="Ethical clearance" value={d.ethicsReference} />
          {d.referee && <Detail icon={<UserRound size={11} />} label="Supervisor / referee" value={d.referee} />}
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/35">What they will do with it</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/75">{r.reason}</p>
        </div>

        {r.ownerNote && !actionable && (
          <p className="rounded-xl bg-white/[0.04] p-3 text-xs text-white/50">Your note: {r.ownerNote}</p>
        )}

        {actionable && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <textarea
              aria-label="Note to the administrator (optional)"
              value={notes[r.id] || ''}
              onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
              rows={2}
              placeholder="Optional note for the administrator (for example, conditions you'd like applied)"
              className="w-full resize-none rounded-xl border border-white/10 bg-white/5 p-3 text-sm outline-none placeholder:text-white/25 focus:border-amber-500/50"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => decide(r, 'rejected')} disabled={busyId === r.id} className="flex items-center gap-1.5 rounded-xl bg-red-500/20 px-4 py-2.5 text-sm font-bold text-red-300 hover:bg-red-500/30 disabled:opacity-50">
                <X size={15} /> Decline
              </button>
              <button onClick={() => decide(r, 'approved')} disabled={busyId === r.id} className="flex items-center gap-1.5 rounded-xl bg-green-500 px-4 py-2.5 text-sm font-bold text-black hover:bg-green-400 disabled:opacity-50">
                <Check size={15} /> Approve
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Access requests for your content" className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-6">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/80 backdrop-blur-sm" />
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2rem] border border-white/10 bg-zinc-950 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/10 p-6 sm:px-8">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-amber-500"><Inbox size={13} /> Access requests</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">Requests for your content</h2>
            <p className="mt-1 text-sm text-white/45">
              People asking to use material you contributed. You answer first; an administrator gives the final sign-off.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X size={16} /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-6 sm:p-8 custom-scrollbar">
          {error && (
            <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" /> {error}
            </div>
          )}

          {ownerQueue.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-sm text-white/45">
              No one has asked for access to your content yet. Requests appear here when someone asks to use
              something you contributed.
            </div>
          )}

          {waiting.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-amber-500">Needs your decision ({waiting.length})</h3>
              {waiting.map((r) => <React.Fragment key={r.id}>{renderCard(r, true)}</React.Fragment>)}
            </section>
          )}

          {decided.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-white/40">Already answered ({decided.length})</h3>
              {decided.map((r) => <React.Fragment key={r.id}>{renderCard(r, false)}</React.Fragment>)}
            </section>
          )}
        </div>
      </motion.div>
    </div>
  );
};
