// ---- existing types ----
export type Category = 'Articles' | 'Audio' | 'Video' | 'Books';
export type UserRole = 'admin' | 'user';
export type AccessStatus = 'pending' | 'approved' | 'rejected' | 'blocked';
export type FileStatus = 'approved' | 'pending' | 'flagged';

export interface User {
  id: string;
  email: string;
  name: string;
  intent?: string;
  role: UserRole;
  status: AccessStatus;
  createdAt: string;
}

// Contributor-specified data-use preferences, set at upload time.
// undefined on either field means the permission is granted (permissive default for legacy content).
export interface DataUseConsent {
  allowSharing: boolean;   // others may submit a share request for this asset
  allowDownload: boolean;  // others may download this asset directly
}

export interface ContentItem {
  id: string;
  title: string;
  category: Category; // legacy flat category — kept for old mock/pre-taxonomy rows; prefer categoryGroupId/categorySubtypeId below when present
  languageId: string;      // display-oriented: resolved to the LANGUAGES constant's slug id (e.g. 'otjiherero') for sidebar filter matching — NOT a database UUID, see languageUuid below
  languageUuid?: string;   // the real languages.id UUID from the recordings row — use this when writing to anything with a language_id foreign key (e.g. creating a transcript)
  description: string;
  thumbnail?: string;
  transcript?: string;
  url?: string;
  storagePath?: string;    // path in the private 'recordings' storage bucket; resolved to a signed url on demand
  author?: string;
  uploaderId?: string;    // raw uploaded_by user id — for ownership checks (edit transcript, etc), separate from the display-only `author` name
  duration?: string;
  date?: string;
  dataUseConsent?: DataUseConsent;
  categoryGroupId?: string;      // e.g. "Cultural Material" node id
  categoryGroupName?: string;
  categorySubtypeId?: string;    // e.g. "Audio Recording" leaf node id
  categorySubtypeName?: string;
  mediaKind?: 'audio' | 'video' | 'document' | 'dataset'; // drives which player/card ContentDetails renders
  topics?: string[];             // e.g. ["Culture", "Food"]
}

// ---- Share request flow ----
export type ShareRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ShareRequest {
  id: string;
  contentId: string;
  contentTitle: string;
  requestedBy: string;        // AppUser.id
  requestedByName: string;
  requestedAt: string;        // ISO timestamp
  reason: string;
  status: ShareRequestStatus;
  shareToken?: string;        // UUID set by admin on approval; build URL as /share/{shareToken}
  reviewedBy?: string;        // admin AppUser.id
  reviewedAt?: string;        // ISO timestamp
  // Owner-first approval: the content owner decides first, then an admin signs off.
  ownerId?: string;           // AppUser.id of whoever uploaded the item
  ownerDecision: ShareRequestStatus;
  ownerNote?: string;
  ownerReviewedAt?: string;
  overriddenOwner?: boolean;  // an admin approved without the owner's approval
  requesterEmail?: string;    // taken from the account, not the form
  details?: Partial<ShareRequestDetails>;
}

/** What the request form asks, kept for accountability. */
export interface ShareRequestDetails {
  affiliation: string;
  country: string;
  position: string;           // e.g. Student, Lecturer / academic, Researcher...
  purposeCategory: string;    // e.g. Academic research, Teaching & education...
  sharing: string;            // who the material will be shared with
  commercial: boolean;        // any commercial use
  ethicsReference?: string;   // ethical clearance / approval reference
  referee?: string;           // supervisor or institutional contact
  agreedToTerms: boolean;
}

// ---- our AppUser (real DB) ----
export interface AppUser {
  id: string;
  username: string;
  display_name?: string | null;
  email: string;
  role: 'admin' | 'contributor' | 'viewer';
  avatar_url?: string | null;
  metadata: Record<string, any>;
  is_active: boolean;
  registration_status?: 'pending' | 'approved' | 'rejected';
  created_at: string;
  updated_at: string;
}

// ---- Dinah’s additions ----
export interface Comment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  authorRole: 'admin' | 'user';
}

export interface UploadedFile {
  id: string;
  filename: string;
  uploadedBy: string;
  uploadedAt: string;
  size: number;
  status: FileStatus;
  category: Category;
  languageId: string;
  comments: Comment[];
}

// preserved existing Language type
export interface Language {
  id: string;
  name: string;
  greeting: string;
  themeColor: string;
  bgImage: string;
  cultureDescription: string;
}
