-- ============================================================
-- Retrivium — Claim evidence limits & rejected-claim retries
-- Migration: 20261206_claims_evidence_and_retry_repair
--
-- Repairs two confirmed claim-workflow defects. Nothing is deleted or
-- rewritten, so this is safe to apply on live data.
--
-- 1. EVIDENCE LENGTH
--    20261001_initial_schema capped claims.notes at 1000 characters, but
--    claimService stores the four-field ownership evidence as one JSON blob
--    in that column. A realistic blob (proof + distinguishing features +
--    contents + context) exceeds 1000, so valid claims failed with a check
--    constraint error. The cap becomes 4000, matching
--    CLAIM_EVIDENCE_MAX_LENGTH in src/lib/claimEvidence.js. Evidence is never
--    truncated; the client refuses to submit an oversized blob instead.
--
-- 2. RETRY AFTER REJECTION
--    `unique (item_id, claimant_id)` blocked any second claim forever, even
--    after Security rejected the first one. It is replaced by a partial
--    unique index over non-rejected claims:
--      * historical rejected claims are preserved (any number of them),
--      * a claimant may file again once rejected,
--      * at most one active (pending/under_review/approved) claim per
--        claimant per item still exists.
--
-- 3. REJECTION FEEDBACK
--    Feedback moves to its own nullable column so writing it can never
--    overflow the evidence blob. Feedback previously embedded in the notes
--    JSON (legacy rows) stays readable in the UI.
--
-- RLS, approval, handover and notification logic are unchanged.
-- Additive and idempotent.
-- ============================================================


-- ── 1. Evidence length: 1000 → 4000 characters ──────────────
-- The original limit was declared inline, so drop it by definition rather
-- than by its (unstable) generated name.
do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.claims'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%char_length(notes)%'
  loop
    execute format('alter table public.claims drop constraint %I', v_constraint.conname);
  end loop;
end $$;

alter table public.claims
  add constraint claims_notes_length
  check (notes is null or char_length(notes) <= 4000);

comment on constraint claims_notes_length on public.claims is
  'Matches CLAIM_EVIDENCE_MAX_LENGTH (src/lib/claimEvidence.js). Oversized evidence is rejected, never truncated.';


-- ── 2. One ACTIVE claim per claimant per item; rejected ones exempt ──
do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.claims'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (item_id, claimant_id)'
  loop
    execute format('alter table public.claims drop constraint %I', v_constraint.conname);
  end loop;
end $$;

create unique index if not exists claims_active_item_claimant_idx
  on public.claims (item_id, claimant_id)
  where status <> 'rejected';

comment on index public.claims_active_item_claimant_idx is
  'One active claim per claimant per item. Rejected claims are exempt so a claimant can re-submit after rejection.';


-- ── 3. Rejection feedback column ────────────────────────────
alter table public.claims
  add column if not exists rejection_reason text;

alter table public.claims
  drop constraint if exists claims_rejection_reason_length;

alter table public.claims
  add constraint claims_rejection_reason_length
  check (rejection_reason is null or char_length(rejection_reason) <= 1000);

comment on column public.claims.rejection_reason is
  'Security feedback explaining a rejection. Max 1000 chars (CLAIM_FEEDBACK_MAX_LENGTH). Replaces embedding feedback in the notes JSON.';
