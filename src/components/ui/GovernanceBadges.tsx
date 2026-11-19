// Shared governance UI primitives enforcing CONV-02 (synthetic/illustrative
// classification visibility) and CONV-05 (independent arithmetic continuity).
import { AlertTriangle, BadgeCheck, ShieldAlert } from 'lucide-react'
import './governance-badges.css'

type Conv02Props = {
  isSynthetic?: boolean | null
  isProductionApproved?: boolean | null
  classification?: string | null
  productionCatalogEligible?: boolean | null
  productionGovernedAuthorized?: boolean | null
  governanceNotice?: string | null
}

/**
 * CONV-02: always surface synthetic / non-production classification on
 * assumption tables, factor tables, curves, and derived calculations.
 * Synthetic content must never be presented as production-approved.
 */
export function GovernanceClassificationBadge({
  isSynthetic,
  isProductionApproved,
  classification,
  governanceNotice,
}: Conv02Props) {
  const synthetic = Boolean(isSynthetic) || isProductionApproved === false
  if (!synthetic) {
    return (
      <span className="governance-badge governance-badge-production" title={governanceNotice ?? undefined}>
        <BadgeCheck size={12} /> Production Approved
      </span>
    )
  }
  const label = classification === 'DRAFT'
    ? 'Draft — Not Production Approved'
    : 'Synthetic / Illustrative — Not Production Approved'
  return (
    <span
      className={`governance-badge governance-badge-synthetic${classification === 'DRAFT' ? ' governance-badge-draft' : ''}`}
      title={governanceNotice ?? 'Illustrative content registered for architecture validation only. Not Actuarial Product Owner sign-off.'}
    >
      <ShieldAlert size={12} /> {label}
    </span>
  )
}

/** Full-width banner form of the CONV-02 notice for panels and detail views. */
export function GovernanceNoticeBanner({ notice, isSynthetic, isProductionApproved }: {
  notice?: string | null
  isSynthetic?: boolean | null
  isProductionApproved?: boolean | null
}) {
  if (!isSynthetic && isProductionApproved !== false) return null
  return (
    <div className="governance-banner" role="note">
      <ShieldAlert size={16} />
      <span>
        <b>Synthetic / Illustrative — Not Production Approved.</b>{' '}
        {notice || 'This content is registered for architecture validation only and must not be represented as Actuarial Product Owner sign-off.'}
      </span>
    </div>
  )
}

/**
 * CONV-05: never trust stored continuity alone. `recomputed_continuity_verified`
 * is the authoritative status; a divergence or tamper flag raises a high-severity alert.
 */
export function ContinuityStatusBanner({ stored, recomputed, maxDifference, tolerance }: {
  stored: boolean | null
  recomputed: boolean | null
  maxDifference: number
  tolerance: number
}) {
  const tampered = recomputed === false || (stored !== null && stored !== recomputed)
  if (tampered) {
    return (
      <div className="governance-alert" role="alert">
        <AlertTriangle size={18} />
        <span>
          <b>Integrity alert — continuity verification failed.</b>{' '}
          Independently recomputed arithmetic does {stored ? 'not ' : ''}agree with the stored continuity flag
          (max difference {formatAmount(maxDifference)} vs tolerance {formatAmount(tolerance)}).
          Treat this rollforward as unverified and escalate to model governance.
        </span>
      </div>
    )
  }
  return (
    <div className="governance-ok" role="status">
      <BadgeCheck size={16} />
      <span>
        Recomputed continuity verified (authoritative). Max cohort difference {formatAmount(maxDifference)} within tolerance {formatAmount(tolerance)}.
        {stored === null ? ' No stored flag was present.' : ' Stored flag agrees with the independent recomputation.'}
      </span>
    </div>
  )
}

function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  return Math.abs(value) >= 1 ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : value.toPrecision(4)
}
