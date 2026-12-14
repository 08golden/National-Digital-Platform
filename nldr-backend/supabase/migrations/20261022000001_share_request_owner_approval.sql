-- Migration: owner-first approval for share requests (2026-10-22)
--
-- From the supervisor review: a request to access someone's material should go
-- to the person who owns it first, and only then to an administrator for final
-- sign-off. The administrator can still override if they need to. The requester
-- has to be identifiable for accountability, so the request also records who is
-- asking and where they come from.
--
-- Flow:  requester -> content owner (approves / declines) -> administrator
--
-- Rules are enforced here, in the database, not just in the screens — otherwise
-- anyone calling Supabase directly could skip the owner or approve themselves:
--   * On creation the owner, the requester's name/email and the item title are
--     filled in from the real records (never trusted from the form), and the
--     request always starts pending.
--   * A content owner may only record their own decision (and an optional note),
--     and only while an administrator has not yet decided.
--   * An administrator can approve at any point. If the owner has not approved,
--     the request is flagged `overridden_owner` so the override is on the record.
--   * Backend/service-role and the SQL editor are trusted, as elsewhere.
--
-- Depends on: 20260928000001_share_requests_table.sql, public.is_admin().

ALTER TABLE public.share_requests
  ADD COLUMN IF NOT EXISTS owner_id          UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS owner_decision    share_request_status NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS owner_note        TEXT,
  ADD COLUMN IF NOT EXISTS owner_reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS requester_email   TEXT,
  ADD COLUMN IF NOT EXISTS details           JSONB   NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS overridden_owner  BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.share_requests.details IS
  'Structured answers from the request form: affiliation, country, position, purpose category, intended sharing, commercial use, ethics reference, referee, agreement.';
COMMENT ON COLUMN public.share_requests.overridden_owner IS
  'TRUE when an administrator approved while the content owner had not approved (declined, or never answered).';

CREATE INDEX IF NOT EXISTS idx_share_requests_owner ON public.share_requests(owner_id);

-- Requests that already exist: attach their owner, and set the owner step so
-- history reads sensibly. Already-approved requests count as owner-approved.
-- Idempotent (only rows without an owner are touched).
UPDATE public.share_requests sr
SET owner_id        = r.uploaded_by,
    requester_email = (SELECT email FROM public.users WHERE id = sr.requested_by),
    owner_decision  = CASE
      WHEN sr.status = 'approved'                                          THEN 'approved'::share_request_status
      WHEN r.uploaded_by IS NULL OR r.uploaded_by = sr.requested_by        THEN 'approved'::share_request_status
      WHEN (SELECT role::text FROM public.users WHERE id = r.uploaded_by) = 'admin' THEN 'approved'::share_request_status
      ELSE 'pending'::share_request_status
    END
FROM public.recordings r
WHERE r.id = sr.content_id
  AND sr.owner_id IS NULL;

-- ─────────────────────────────────────────────────────────────
-- On creation: take identity and ownership from the real records.
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.init_share_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner      UUID;
  v_title      TEXT;
  v_email      TEXT;
  v_name       TEXT;
  v_owner_role TEXT;
BEGIN
  SELECT uploaded_by, title INTO v_owner, v_title FROM public.recordings WHERE id = NEW.content_id;
  SELECT email, COALESCE(NULLIF(display_name, ''), username) INTO v_email, v_name
    FROM public.users WHERE id = NEW.requested_by;
  SELECT role::text INTO v_owner_role FROM public.users WHERE id = v_owner;

  NEW.owner_id          := v_owner;
  NEW.requester_email   := v_email;
  NEW.requested_by_name := COALESCE(v_name, NEW.requested_by_name);
  NEW.content_title     := COALESCE(v_title, NEW.content_title);

  -- Whatever the client sent, a new request is undecided.
  NEW.status            := 'pending';
  NEW.share_token       := NULL;
  NEW.reviewed_by       := NULL;
  NEW.reviewed_at       := NULL;
  NEW.overridden_owner  := FALSE;
  NEW.owner_note        := NULL;
  NEW.owner_reviewed_at := NULL;

  -- The owner step is skipped when there is nobody to ask: the owner is an
  -- administrator (who signs off anyway), is the requester, or no longer exists.
  NEW.owner_decision := CASE
    WHEN v_owner IS NULL OR v_owner = NEW.requested_by OR v_owner_role = 'admin' THEN 'approved'
    ELSE 'pending'
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_init_share_request ON public.share_requests;
CREATE TRIGGER trg_init_share_request
  BEFORE INSERT ON public.share_requests
  FOR EACH ROW EXECUTE FUNCTION public.init_share_request();

-- ─────────────────────────────────────────────────────────────
-- On update: who may change what.
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.guard_share_request_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF public.is_admin() THEN
    IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
      IF NEW.owner_decision IS DISTINCT FROM 'approved' THEN
        NEW.overridden_owner := TRUE;
      END IF;
      IF NEW.share_token IS NULL THEN
        NEW.share_token := gen_random_uuid();
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.owner_id THEN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'An administrator has already decided this request.' USING ERRCODE = '42501';
    END IF;
    IF (to_jsonb(NEW) - ARRAY['owner_decision', 'owner_note', 'owner_reviewed_at'])
       IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['owner_decision', 'owner_note', 'owner_reviewed_at']) THEN
      RAISE EXCEPTION 'Content owners can only record their decision and an optional note.' USING ERRCODE = '42501';
    END IF;
    IF NEW.owner_decision = 'pending' THEN
      RAISE EXCEPTION 'Choose approve or decline.' USING ERRCODE = '42501';
    END IF;
    NEW.owner_reviewed_at := now();
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'You are not allowed to change this request.' USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_share_request_update ON public.share_requests;
CREATE TRIGGER trg_guard_share_request_update
  BEFORE UPDATE ON public.share_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_share_request_update();

-- ─────────────────────────────────────────────────────────────
-- Row access for content owners (admins and requesters are already covered).
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS share_requests_select_owner ON public.share_requests;
CREATE POLICY share_requests_select_owner ON public.share_requests
  FOR SELECT
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS share_requests_update_owner ON public.share_requests;
CREATE POLICY share_requests_update_owner ON public.share_requests
  FOR UPDATE
  USING (owner_id = auth.uid() AND status = 'pending')
  WITH CHECK (owner_id = auth.uid());
