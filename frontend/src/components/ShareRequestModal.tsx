import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, SendHorizonal, CheckCircle2, Copy, Check, Clock, XCircle, UserCheck, ShieldCheck } from 'lucide-react';
import { ContentItem, ShareRequest, ShareRequestDetails } from '../types';
import { useShareRequests } from '../contexts/ShareRequestsContext';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../lib/utils';

interface ShareRequestModalProps {
  item: ContentItem;
  existingRequest?: ShareRequest;
  onClose: () => void;
}

const POSITIONS = [
  'Student',
  'Lecturer / academic',
  'Researcher',
  'Community member / cultural practitioner',
  'Government / NGO',
  'Media / journalist',
  'Language technology developer',
  'Other',
];

const PURPOSES = [
  'Academic research',
  'Teaching and education',
  'Language revitalisation / community use',
  'Cultural preservation / archiving',
  'Language technology development',
  'Media or publication',
  'Other',
];

const SHARING = [
  'Only me / my immediate team',
  'Within my institution',
  'Published or shared publicly',
];

const COUNTRIES = ['Namibia', 'South Africa', 'Botswana', 'Angola', 'Zambia', 'Zimbabwe', 'Germany', 'United Kingdom', 'United States'];

const MIN_USE_LENGTH = 20;

const fieldClass =
  'w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white placeholder-white/25 outline-none transition-colors focus:border-amber-500/50';
const labelClass = 'mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-white/40';

type StepState = 'done' | 'waiting' | 'declined' | 'upcoming';

const Step: React.FC<{ label: string; state: StepState }> = ({ label, state }) => (
  <div className="flex flex-1 flex-col items-center gap-1.5 text-center">
    <span
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold',
        state === 'done' && 'border-green-500/40 bg-green-500/20 text-green-400',
        state === 'waiting' && 'border-amber-500/50 bg-amber-500/20 text-amber-400',
        state === 'declined' && 'border-red-500/40 bg-red-500/20 text-red-400',
        state === 'upcoming' && 'border-white/10 bg-white/5 text-white/25'
      )}
    >
      {state === 'done' ? <Check size={14} /> : state === 'declined' ? <X size={14} /> : state === 'waiting' ? <Clock size={14} /> : '·'}
    </span>
    <span className={cn('text-[10px] font-semibold uppercase tracking-wider', state === 'upcoming' ? 'text-white/25' : 'text-white/60')}>{label}</span>
  </div>
);

const Progress: React.FC<{ owner: StepState; admin: StepState }> = ({ owner, admin }) => (
  <div className="mb-6 flex items-start justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Request progress">
    <Step label="Submitted" state="done" />
    <div className="mt-4 h-px flex-1 bg-white/10" />
    <Step label="Content owner" state={owner} />
    <div className="mt-4 h-px flex-1 bg-white/10" />
    <Step label="Administrator" state={admin} />
  </div>
);

export const ShareRequestModal: React.FC<ShareRequestModalProps> = ({ item, existingRequest, onClose }) => {
  const { submitRequest } = useShareRequests();
  const { appUser } = useAuth();
  const profile = appUser?.metadata || {};

  const [affiliation, setAffiliation] = useState<string>(profile.affiliation || '');
  const [country, setCountry] = useState<string>(profile.country || '');
  const [position, setPosition] = useState('');
  const [purposeCategory, setPurposeCategory] = useState('');
  const [intendedUse, setIntendedUse] = useState('');
  const [sharing, setSharing] = useState('');
  const [commercial, setCommercial] = useState<boolean | null>(null);
  const [ethicsReference, setEthicsReference] = useState('');
  const [referee, setReferee] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [copied, setCopied] = useState(false);

  const isComplete =
    affiliation.trim() &&
    country.trim() &&
    position &&
    purposeCategory &&
    intendedUse.trim().length >= MIN_USE_LENGTH &&
    sharing &&
    commercial !== null &&
    agreedToTerms;

  const handleSubmit = async () => {
    if (!isComplete || loading) return;
    setLoading(true);
    setSubmitError('');
    const details: ShareRequestDetails = {
      affiliation: affiliation.trim(),
      country: country.trim(),
      position,
      purposeCategory,
      sharing,
      commercial: commercial === true,
      ethicsReference: ethicsReference.trim() || undefined,
      referee: referee.trim() || undefined,
      agreedToTerms,
    };
    try {
      // `reason` stays the plain-language intended use, which is what the
      // existing admin list already shows; the structured answers go in details.
      await submitRequest(item.id, item.title, intendedUse.trim(), details);
      setSubmitted(true);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Your request could not be sent. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const shareUrl = existingRequest?.shareToken
    ? `${window.location.origin}/share/${existingRequest.shareToken}`
    : '';

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard API unavailable — the link is still shown as selectable text
    }
  };

  const showExisting = existingRequest && !submitted;
  const req = existingRequest;

  // Where a pending request currently is. A declined owner is not spelled out
  // to the requester — it simply reads as "under review" until an admin decides.
  const ownerStep: StepState =
    !req ? 'upcoming' : req.ownerDecision === 'approved' ? 'done' : req.status === 'pending' ? 'waiting' : 'done';
  const adminStep: StepState =
    !req ? 'upcoming'
    : req.status === 'approved' ? 'done'
    : req.status === 'rejected' ? 'declined'
    : req.ownerDecision === 'approved' || req.ownerDecision === 'rejected' ? 'waiting'
    : 'upcoming';

  const doneButton = (
    <button
      onClick={onClose}
      className="h-12 w-full rounded-xl bg-white font-bold text-black transition-all hover:scale-[1.02] active:scale-[0.98]"
    >
      Done
    </button>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="Request access" className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-zinc-950 shadow-2xl"
      >
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-10 rounded-full p-2 transition-colors hover:bg-white/10">
          <X size={20} />
        </button>

        <div className="min-h-0 flex-1 overflow-y-auto p-6 sm:p-8 custom-scrollbar">
          {showExisting && req!.status === 'approved' ? (
            <div className="py-2 text-center">
              <div className="mb-6 flex justify-center">
                <div className="rounded-full bg-green-500/20 p-4"><CheckCircle2 size={48} className="text-green-500" /></div>
              </div>
              <h3 className="mb-2 text-2xl font-bold">Access Granted</h3>
              <p className="mb-6 text-sm text-white/50">
                Your request for "{item.title}" was approved. This link is tied to your account — it won't work for anyone you forward it to.
              </p>
              <div className="mb-6 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-3">
                <code className="flex-1 truncate text-left text-xs text-amber-300">{shareUrl}</code>
                <button onClick={copyLink} className="shrink-0 rounded-xl bg-white/10 p-2 transition-colors hover:bg-white/20" title="Copy link">
                  {copied ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
                </button>
              </div>
              {doneButton}
            </div>
          ) : showExisting && req!.status === 'pending' ? (
            <div className="py-2">
              <h3 className="mb-1 pr-8 text-2xl font-bold">
                {req!.ownerDecision === 'pending' ? 'Waiting for the content owner' : req!.ownerDecision === 'approved' ? 'Waiting for administrator sign-off' : 'Under review'}
              </h3>
              <p className="mb-6 text-sm text-white/50">
                Submitted {new Date(req!.requestedAt).toLocaleDateString()}.{' '}
                {req!.ownerDecision === 'pending'
                  ? 'The person who contributed this item reviews your request first, then an administrator gives the final approval.'
                  : req!.ownerDecision === 'approved'
                  ? 'The content owner has approved your request. An administrator now gives the final approval.'
                  : 'Your request is being reviewed by the administrators.'}{' '}
                The link appears here once it is approved.
              </p>
              <Progress owner={ownerStep} admin={adminStep} />
              {doneButton}
            </div>
          ) : showExisting && req!.status === 'rejected' ? (
            <div className="py-4 text-center">
              <div className="mb-6 flex justify-center">
                <div className="rounded-full bg-red-500/20 p-4"><XCircle size={48} className="text-red-400" /></div>
              </div>
              <h3 className="mb-2 text-2xl font-bold">Request Declined</h3>
              <p className="mb-8 text-sm text-white/40">
                Your previous request for this item wasn't approved. Contact an administrator if you'd like to discuss it.
              </p>
              {doneButton}
            </div>
          ) : submitted ? (
            <div className="py-2">
              <div className="mb-5 flex justify-center">
                <div className="rounded-full bg-green-500/20 p-4"><CheckCircle2 size={44} className="text-green-500" /></div>
              </div>
              <h3 className="mb-2 text-center text-2xl font-bold">Request Submitted</h3>
              <p className="mb-6 text-center text-sm text-white/45">
                The content owner will review it first, then an administrator. The access link will appear here once it is approved.
              </p>
              <Progress owner="waiting" admin="upcoming" />
              {doneButton}
            </div>
          ) : (
            <div>
              <h3 className="mb-1 pr-8 text-2xl font-bold">Request access</h3>
              <p className="mb-1 truncate text-sm text-white/50">"{item.title}"</p>
              <p className="mb-5 text-xs leading-relaxed text-white/35">
                The content owner reviews your request first, then an administrator gives the final sign-off. We keep a
                record of who asked and why, so please answer fully.
              </p>

              <div className="mb-5 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/60">
                <UserCheck size={15} className="shrink-0 text-amber-500" />
                <span className="min-w-0 truncate">
                  Requesting as <span className="font-semibold text-white">{appUser?.display_name || appUser?.username}</span>
                  {appUser?.email && <span className="text-white/40"> · {appUser.email}</span>}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="sr-affiliation">Affiliation / institution *</label>
                  <input id="sr-affiliation" value={affiliation} onChange={(e) => setAffiliation(e.target.value)} placeholder="e.g. University of Namibia" className={fieldClass} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="sr-country">Country *</label>
                  <input id="sr-country" list="sr-countries" value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country" className={fieldClass} />
                  <datalist id="sr-countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist>
                </div>
                <div>
                  <label className={labelClass} htmlFor="sr-position">Your position *</label>
                  <select id="sr-position" value={position} onChange={(e) => setPosition(e.target.value)} className={fieldClass}>
                    <option value="" className="bg-zinc-900">Select...</option>
                    {POSITIONS.map((p) => <option key={p} value={p} className="bg-zinc-900">{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass} htmlFor="sr-purpose">Purpose of use *</label>
                  <select id="sr-purpose" value={purposeCategory} onChange={(e) => setPurposeCategory(e.target.value)} className={fieldClass}>
                    <option value="" className="bg-zinc-900">Select...</option>
                    {PURPOSES.map((p) => <option key={p} value={p} className="bg-zinc-900">{p}</option>)}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label className={labelClass} htmlFor="sr-use">What will you do with it? *</label>
                <textarea
                  id="sr-use"
                  value={intendedUse}
                  onChange={(e) => setIntendedUse(e.target.value)}
                  rows={4}
                  placeholder="e.g. Phonological analysis of Oshiwambo vowels for my MSc thesis; short excerpts will be quoted with attribution."
                  className="w-full resize-none rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white placeholder-white/25 outline-none transition-colors focus:border-amber-500/50"
                />
                <p className={cn('mt-1 text-xs', intendedUse.trim().length >= MIN_USE_LENGTH || !intendedUse ? 'text-white/25' : 'text-amber-400/70')}>
                  Please be specific — at least {MIN_USE_LENGTH} characters.
                </p>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="sr-sharing">Who will the material be shared with? *</label>
                  <select id="sr-sharing" value={sharing} onChange={(e) => setSharing(e.target.value)} className={fieldClass}>
                    <option value="" className="bg-zinc-900">Select...</option>
                    {SHARING.map((p) => <option key={p} value={p} className="bg-zinc-900">{p}</option>)}
                  </select>
                </div>
                <div>
                  <span className={labelClass}>Any commercial use? *</span>
                  <div className="flex gap-2" role="radiogroup" aria-label="Any commercial use">
                    {[{ v: false, t: 'No' }, { v: true, t: 'Yes' }].map(({ v, t }) => (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={commercial === v}
                        onClick={() => setCommercial(v)}
                        className={cn(
                          'h-11 flex-1 rounded-xl border text-sm font-semibold transition-all',
                          commercial === v ? 'border-amber-500 bg-amber-500 text-black' : 'border-white/10 bg-white/5 text-white/60 hover:border-white/30'
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className={labelClass} htmlFor="sr-ethics">Ethical clearance reference (optional)</label>
                  <input id="sr-ethics" value={ethicsReference} onChange={(e) => setEthicsReference(e.target.value)} placeholder="Approval number, if you have one" className={fieldClass} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="sr-referee">Supervisor / referee (optional)</label>
                  <input id="sr-referee" value={referee} onChange={(e) => setReferee(e.target.value)} placeholder="Name and email" className={fieldClass} />
                </div>
              </div>

              <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <input type="checkbox" checked={agreedToTerms} onChange={(e) => setAgreedToTerms(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500" />
                <span className="text-xs leading-relaxed text-white/55">
                  <ShieldCheck size={13} className="mr-1 inline text-amber-500" />
                  I will acknowledge the contributor and this platform whenever I use this material, and I will not
                  redistribute it without the owner's written permission. *
                </span>
              </label>

              {submitError && <p role="alert" className="mt-4 text-sm text-red-400">{submitError}</p>}

              <button
                onClick={handleSubmit}
                disabled={!isComplete || loading}
                className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 font-bold text-black transition-all hover:bg-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <SendHorizonal size={18} />
                {loading ? 'Submitting...' : 'Submit request'}
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
