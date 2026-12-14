import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { ShareRequest, ShareRequestDetails } from '../types';
import * as api from '../lib/api/shareRequests';
import { useAuth } from './AuthContext';

interface ShareRequestsContextValue {
  requests: ShareRequest[];
  submitRequest: (contentId: string, contentTitle: string, reason: string, details?: ShareRequestDetails) => Promise<void>;
  approveRequest: (id: string) => Promise<void>;
  rejectRequest: (id: string) => Promise<void>;
  getRequestForContent: (contentId: string) => ShareRequest | undefined;
  pendingCount: number;
  /** Requests other people have made for items I uploaded. */
  ownerQueue: ShareRequest[];
  /** Of those, how many are waiting for my decision. */
  ownerPendingCount: number;
  decideAsOwner: (id: string, decision: 'approved' | 'rejected', note?: string) => Promise<void>;
}

const ShareRequestsContext = createContext<ShareRequestsContextValue>({} as ShareRequestsContextValue);
export const useShareRequests = () => useContext(ShareRequestsContext);

export const ShareRequestsProvider = ({ children }: { children: ReactNode }) => {
  const { appUser } = useAuth();
  const [requests, setRequests] = useState<ShareRequest[]>([]);

  const refresh = useCallback(async () => {
    const data = await api.getShareRequests();
    setRequests(data);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const submitRequest = async (contentId: string, contentTitle: string, reason: string, details?: ShareRequestDetails) => {
    // Never fail silently: returning here would let the form announce "Request
    // Submitted" for something that was never sent.
    if (!appUser) throw new Error('You need to be signed in to request access.');
    await api.createShareRequest(
      contentId,
      contentTitle,
      appUser.id,
      appUser.display_name || appUser.username,
      reason,
      details
    );
    await refresh();
  };

  const decideAsOwner = async (id: string, decision: 'approved' | 'rejected', note?: string) => {
    await api.ownerDecideShareRequest(id, decision, note);
    await refresh();
  };

  const approveRequest = async (id: string) => {
    if (!appUser) return;
    await api.approveShareRequest(id, appUser.id);
    await refresh();
  };

  const rejectRequest = async (id: string) => {
    if (!appUser) return;
    await api.rejectShareRequest(id, appUser.id);
    await refresh();
  };

  // Returns the current user's most recent request for a specific content item.
  const getRequestForContent = (contentId: string): ShareRequest | undefined => {
    if (!appUser) return undefined;
    return requests.find(r => r.contentId === contentId && r.requestedBy === appUser.id);
  };

  const pendingCount = requests.filter(r => r.status === 'pending').length;

  // Row-level security already limits what each person is sent; this narrows it
  // to "someone else is asking for something I uploaded".
  const ownerQueue = appUser
    ? requests.filter(r => r.ownerId === appUser.id && r.requestedBy !== appUser.id)
    : [];
  const ownerPendingCount = ownerQueue.filter(r => r.status === 'pending' && r.ownerDecision === 'pending').length;

  return (
    <ShareRequestsContext.Provider
      value={{ requests, submitRequest, approveRequest, rejectRequest, getRequestForContent, pendingCount, ownerQueue, ownerPendingCount, decideAsOwner }}
    >
      {children}
    </ShareRequestsContext.Provider>
  );
};
