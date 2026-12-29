/**
 * Users Collection
 *
 * @fileType collection-config
 * @domain auth
 * @pattern rbac, user-owned
 * @ai-summary Users collection with authentication, RBAC roles, and audit hooks
 */

import type { CollectionConfig, RelationshipField } from 'payload'

import { adminOnly } from '../../access/adminOnly'
import { adminOrContentEditor } from '../../access/adminOrContentEditor'
import { adminOrSelf } from '../../access/adminOrSelf'
// anyone import kept for future re-enablement of public signup
import { isUsersCollectionUser } from '@/server/payload/access/isUsersCollectionUser'
import { DEFAULT_TIER, TIER_LABEL_HE, TIER_SLUGS } from '@/lib/tiers/constants'
import { anyone } from '../../access/anyone'
import { attachActiveSubscription } from './hooks/attachActiveSubscription-hook'
import { attachUserSegment } from './hooks/attachUserSegment-hook'
import { auditRoleChange } from './hooks/auditRoleChange-hook'
import { createUserSettings } from './hooks/createUserSettings-hook'
import { ensureRoleOnSignup } from './hooks/ensureRoleOnSignup-hook'
import { preventLastAdminDemotion } from './hooks/preventLastAdminDemotion-hook'
import { optionalTenantField } from '../../fields/tenant'
import { getDefaultTenantId } from '@/server/repos/tenant/get-default-tenant'
import { ACCOUNT_ROLE_LABEL, AccountRole } from './roles'
import { userJoinProfileFields } from './userJoinProfile'
import { USER_SEGMENT_LABEL } from './userSegment'
import { userSegmentListFilter } from './userSegmentListFilter'

const CONTROL_CHAR_RE = /[\x00-\x1F\x7F]/

const validateUtmString = (value: unknown): true | string => {
  if (value == null || value === '') return true
  if (typeof value !== 'string') return 'Must be a string'
  // Payload only wires its default text validator (which enforces maxLength)
  // when `validate` is undefined, so we re-check the cap here.
  if (value.length > 255) return 'Must be 255 characters or fewer'
  if (CONTROL_CHAR_RE.test(value)) return 'Control characters are not allowed'
  return true
}

export const Users: CollectionConfig = {
  slug: 'users',
  access: {
    admin: adminOrContentEditor, // Admins and Advanced Content Editors can access the admin panel
    create: anyone, // Anyone can create (signup). OAuth also uses overrideAccess.
    delete: adminOnly, // Only admins can delete users
    read: adminOrSelf, // Admins can read all, users can read their own
    update: adminOrSelf, // Admins can update all, users can update their own
  },
  admin: {
    defaultColumns: [
      'name',
      'firstName',
      'lastName',
      'email',
      'phone',
      'role',
      'segment',
      'schools',
    ],
    useAsTitle: 'name',
    // B2B / B2C filtering: virtual fields can't be filtered natively, so the
    // SegmentFilter component sets ?segment= and this resolves it.
    baseListFilter: userSegmentListFilter,
    components: {
      beforeListTable: ['@/ui/admin/Users/SegmentFilter#UserSegmentFilter'],
    },
  },
  auth: {
    tokenExpiration: 60 * 60 * 8,
    cookies: {
      secure: true,
      sameSite: 'None',
    },
  },
  fields: [
    {
      name: 'name',
      type: 'text',
    },
    // firstName / lastName / phone / city / onboardingType — written by Web's /join and /me.
    ...userJoinProfileFields,
    {
      name: 'role',
      type: 'select',
      options: Object.entries(ACCOUNT_ROLE_LABEL).map(([value, label]) => ({
        label,
        value,
      })),
      defaultValue: AccountRole.Student,
      required: true,
      saveToJWT: true, // Include in JWT for fast access checks
      access: {
        // Only admins can update the role field
        update: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
      },
      hooks: {
        // Enforce role='student' on signup (ignore client input)
        beforeChange: [ensureRoleOnSignup],
      },
      admin: {
        position: 'sidebar',
      },
    },
    // B2B / B2C segment and school names, derived from class membership by
    // the attachUserSegment afterRead hook. Virtual: never written to the DB.
    // Separate from `role` — see ./userSegment.ts for the definition.
    {
      name: 'segment',
      label: { en: 'Segment', he: 'פלח' },
      type: 'select',
      virtual: true,
      options: Object.entries(USER_SEGMENT_LABEL).map(([value, label]) => ({ label, value })),
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'B2B if the user is a student or teacher in any class; otherwise B2C.',
      },
    },
    {
      name: 'schools',
      label: { en: 'Schools', he: 'בתי ספר' },
      type: 'text',
      hasMany: true,
      virtual: true,
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Schools the user belongs to through their classes.',
        components: {
          Cell: '@/ui/admin/Users/SchoolsCell#UserSchoolsCell',
        },
      },
    },
    // Tenant — auto-assigned on create to the default tenant (DEFAULT_TENANT_SLUG,
    // e.g. "AGuy") via the beforeValidate hook below. Covers every create path:
    // Payload admin UI, Payload Local API, and REST writes from A-Guy-Web for
    // Google OAuth / email signup. Field stays `required: false` at the Payload
    // config level so callers (and tests) can omit it; the hook fills it in
    // before validation runs.
    //
    // Cap tenant population to ID only. Without this, every users.read at
    // depth >= 1 fires a cascading tenants.read (measured 3s+ per doc on
    // cold hits — captured on 2026-08-25 via the [op] diagnostic). No
    // consumer of `user.tenant` reads any populated field on the returned
    // Tenant object (grep for `user.tenant.` and `user?.tenant?.` returned
    // zero hits across src/). Auth flows and multi-tenant scoping only
    // ever need the tenant ID, which is what the raw string return gives us.
    // Cast is needed because `optionalTenantField` is typed as the wide
    // `Field` union; the underlying object is a `RelationshipField`, which
    // supports `maxDepth`.
    {
      ...optionalTenantField,
      maxDepth: 0,
      hooks: {
        beforeValidate: [
          async ({ value, req }) => {
            if (value) return value
            return getDefaultTenantId(req.payload)
          },
        ],
      },
    } as RelationshipField,
    // OAuth fields
    {
      name: 'googleSub',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        readOnly: true,
        position: 'sidebar',
      },
    },
    {
      name: 'verifiedEmail',
      type: 'text',
      admin: {
        readOnly: true,
      },
    },
    // Written by A-Guy-Web via the raw MongoDB driver once the user verifies
    // their number over WhatsApp. No format validation here so existing
    // values never fail an admin save; access guards stop signup POSTs and
    // self-PATCHes (`update: adminOrSelf`) from claiming someone's number.
    {
      name: 'verifiedPhone',
      label: 'Verified phone (WhatsApp)',
      type: 'text',
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Digits-only E.164, e.g. 972501234567.',
      },
    },
    {
      name: 'registrationMethod',
      type: 'select',
      options: [
        { label: 'Google', value: 'google' },
        { label: 'Email', value: 'email' },
        { label: 'WhatsApp', value: 'whatsapp' },
      ],
      admin: {
        readOnly: true,
        position: 'sidebar',
      },
    },
    // Attribution fields: written once at signup by A-Guy-Web via
    // overrideAccess: true. Blocking REST/GraphQL create+update prevents the
    // unauthenticated `create: anyone` signup POST from injecting forged
    // sources, and prevents authenticated users from later PATCHing their own
    // acquisition history under `update: adminOrSelf`.
    {
      name: 'signupSource',
      type: 'select',
      options: [
        { label: 'Google', value: 'google' },
        { label: 'GuyKoren', value: 'guykoren' },
        { label: 'Direct', value: 'direct' },
        { label: 'Other', value: 'other' },
      ],
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        position: 'sidebar',
      },
    },
    {
      name: 'utmSource',
      type: 'text',
      maxLength: 255,
      access: {
        create: () => false,
        update: () => false,
      },
      validate: validateUtmString,
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'utmMedium',
      type: 'text',
      maxLength: 255,
      access: {
        create: () => false,
        update: () => false,
      },
      validate: validateUtmString,
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'utmCampaign',
      type: 'text',
      maxLength: 255,
      access: {
        create: () => false,
        update: () => false,
      },
      validate: validateUtmString,
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'registeredAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'googleProfile',
      type: 'group',
      fields: [{ name: 'name', type: 'text' }],
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'courseEntitlements',
      type: 'array',
      label: 'Course Entitlements',
      admin: {
        description: 'Courses this user has access to',
      },
      access: {
        update: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
      },
      fields: [
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
          required: true,
          // Cap population to ID only. Without this, any users.read at
          // depth >= 1 cascades into a courses.read per entitlement, and
          // each Course further populates its own tenant + related fields
          // (2-3s per Course in prod). All known consumers of
          // `courseEntitlements[i].course` access it as an ID (or handle
          // both forms defensively) — see system-events-subscriber.ts:665
          // and UserIdentificationTracker.tsx:90. No admin UI needs the
          // populated Course object on user-fetch either; the entitlement
          // widget resolves the display value with its own lookup.
          maxDepth: 0,
          admin: { readOnly: true },
        },
        {
          name: 'grantMethod',
          type: 'select',
          required: true,
          defaultValue: 'admin',
          options: [
            { label: 'Admin Grant', value: 'admin' },
            { label: 'Payment', value: 'payment' },
            { label: 'Access Code', value: 'code' },
          ],
          admin: { readOnly: true },
        },
        {
          name: 'grantedAt',
          type: 'date',
          defaultValue: () => new Date().toISOString(),
          admin: { readOnly: true },
        },
        {
          name: 'transactionId',
          type: 'text',
          admin: { readOnly: true },
        },
      ],
    },
    // Current subscription tier. Hardcoded enum of four slugs — see
    // src/lib/tiers/constants.ts and ../TIERS.md for the source-of-truth
    // definition. Admin-editable; blocked from client create/update so
    // signup POSTs and self-PATCHes can't forge a tier.
    {
      name: 'currentTier',
      type: 'select',
      options: TIER_SLUGS.map((slug) => ({
        label: TIER_LABEL_HE[slug],
        value: slug,
      })),
      defaultValue: DEFAULT_TIER,
      access: {
        create: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
        update: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
      },
      admin: {
        position: 'sidebar',
        description:
          'Subscription tier. Set manually by admin OR by the subscription webhook/cron via extendTierSubscription. See ../TIERS.md for the full gating contract.',
      },
    },
    // Provenance of the current tier grant. Lets the gate distinguish
    //   - 'subscription' — paid-and-renewing (Tranzilla cron / PayPal webhook)
    //   - 'legacy_one_time' — one-time PayPal buyer from before recurring was
    //     wired. Grandfathered; indefinite access.
    //   - 'manual' — admin set the tier by hand (comp, trial, support case).
    //   - 'b2b' — granted by the user's school. Written by Web's /join
    //     sign-in (alongside onboardingType='b2b'); never by a payment.
    //
    // Backfilled on cold boot by `backfillTierGrantSource` migration for
    // existing non-free users. Written by extendTierSubscription on each
    // successful subscription charge. Admins can edit this freely.
    {
      name: 'tierGrantSource',
      type: 'select',
      options: [
        { label: 'Subscription', value: 'subscription' },
        { label: 'Legacy One-Time', value: 'legacy_one_time' },
        { label: 'Manual', value: 'manual' },
        { label: 'School (B2B)', value: 'b2b' },
      ],
      access: {
        create: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
        update: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
      },
      admin: {
        position: 'sidebar',
        description:
          'How the current tier was granted. Null = free user (default) or no record. Written by the subscription path and the legacy backfill migration.',
      },
    },
    // Which Subscription row granted the current tier (if any). Written by
    // promoteUserForTierSub so expireAndDowngrade can scope the downgrade
    // predicate to the exact sub that promoted the user — a user who
    // cancels sub A and re-subscribes via sub B won't be downgraded when
    // sub A's deferred-cancel period lapses.
    {
      name: 'tierGrantSubscriptionId',
      type: 'relationship',
      relationTo: 'subscriptions',
      maxDepth: 0,
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          'Subscription that granted the current tier (null for non-sub grants). Written by extendTierSubscription; read by expireAndDowngrade.',
      },
    },
    {
      name: 'featureEntitlements',
      type: 'array',
      label: 'Feature Entitlements',
      admin: {
        description: 'Standalone feature access granted via payment',
      },
      access: {
        update: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
      },
      fields: [
        {
          name: 'key',
          type: 'text',
          required: true,
          admin: { readOnly: true },
        },
        // value/period/expiresAt are populated by Task B/C grants and may be
        // absent on pre-refactor rows. Defensive reads live in
        // resolveFeatureEntitlement (feature-quota.ts) — keep the typeof
        // guards there even when the schema looks complete.
        {
          name: 'value',
          type: 'number',
          admin: { readOnly: true },
        },
        {
          name: 'period',
          type: 'select',
          options: [
            { label: 'Day', value: 'day' },
            { label: 'Month', value: 'month' },
            { label: 'Lifetime', value: 'lifetime' },
          ],
          admin: { readOnly: true },
        },
        {
          name: 'transactionId',
          type: 'text',
          admin: { readOnly: true },
        },
        {
          name: 'grantedAt',
          type: 'date',
          defaultValue: () => new Date().toISOString(),
          admin: { readOnly: true },
        },
        {
          name: 'expiresAt',
          type: 'date',
          admin: {
            readOnly: true,
            description:
              'When this feature entitlement expires. Mirrors the parent Enrollment expiry when the source product has durationDays; null = lifetime.',
          },
        },
      ],
    },
    // Chat quota fields (rolling window — legacy fallback for users without
    // an `ai-questions` feature entitlement; see feature-quota.ts for the
    // entitlement-driven per-day path).
    {
      name: 'chatQuestionsUsed',
      type: 'number',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
        description: 'Questions used in current window',
      },
    },
    {
      name: 'chatWindowStart',
      type: 'date',
      admin: {
        position: 'sidebar',
        description: 'When the current chat quota window started',
      },
    },
    // LLM token accounting (month-boundary reset). Written by A-Guy-Web via
    // the raw MongoDB driver ($inc). Declared here so Payload's full-doc save
    // on admin edits does not wipe the counters.
    {
      name: 'llmTokensUsed',
      type: 'number',
      defaultValue: 0,
      // Server-only: written by A-Guy-Web via raw MongoDB $inc. Blocking REST/
      // GraphQL create+update prevents signup POSTs from seeding a negative
      // starting balance and PATCHes from resetting the counter.
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        description: 'LLM tokens consumed in the current reset window',
      },
    },
    {
      name: 'llmTokensLimit',
      type: 'number',
      // 1.5M = free-tier monthly cap. New users land on tier=free with this
      // limit; admins override per-user for custom caps or set null to lift
      // the cap entirely (e.g. premium / fair-use).
      defaultValue: 1_500_000,
      // Admin-only for both create and update: managers set per-user caps.
      // Without the create guard, `create: anyone` at the collection level
      // would let a signup POST inject an unbounded limit.
      access: {
        create: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
        update: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
      },
      admin: {
        description: 'Per-window token cap. Null / undefined = no limit.',
      },
    },
    {
      name: 'llmTokensResetAt',
      type: 'date',
      // Server-only: rolled forward by Web on first increment of a new month.
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        description:
          'When llmTokensUsed rolls back to 0. Web sets this to first-of-next-month on first increment of a new month.',
      },
    },
    // Daily LLM token accounting. Mirrors the monthly block above but on a
    // 24h window. Written by A-Guy-Web via the raw MongoDB driver ($inc).
    // Declared here so Payload's full-doc save on admin edits does not wipe
    // the counters. Introduced alongside Web PR #1405 (daily cap).
    {
      name: 'llmTokensUsedToday',
      type: 'number',
      defaultValue: 0,
      // Server-only: written by A-Guy-Web via raw MongoDB $inc. Blocking REST/
      // GraphQL create+update prevents signup POSTs from seeding a negative
      // starting balance and PATCHes from resetting the counter.
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        description:
          'Tokens consumed in the current daily window. Reset by Web on the first increment after llmTokensDailyResetAt.',
      },
    },
    {
      name: 'llmTokensDailyLimit',
      type: 'number',
      // 100k = default daily cap stamped on every user create (admin UI,
      // Payload Local API, A-Guy-Web OAuth / email signup REST writes).
      // Web's "seed from TIER_LLM_TOKEN_CAP_DAILY on login iff never set"
      // path short-circuits once a value is present, so this becomes the
      // authoritative starting cap; admins can still edit per-user, and
      // null still means "no daily cap" if deliberately cleared.
      defaultValue: 100_000,
      // Admin-only for both create and update: managers set per-user caps.
      // Without the create guard, `create: anyone` at the collection level
      // would let a signup POST inject an unbounded limit.
      access: {
        create: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
        update: ({ req: { user } }) =>
          isUsersCollectionUser(user) && user.role === AccountRole.Admin,
      },
      admin: {
        description:
          'Daily token cap. Defaults to 100k on create. Null = no daily cap. Web seeds from tier (TIER_LLM_TOKEN_CAP_DAILY) on login only if never set; admin-set values are never auto-overwritten.',
      },
    },
    {
      name: 'llmTokensDailyResetAt',
      type: 'date',
      // Server-only: stamped by Web when the daily counter resets.
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        description:
          'First moment of the next daily window — stamped by Web when the counter resets.',
      },
    },
    // Feature-quota counters (Asia/Jerusalem calendar day). One bucket pair
    // per enforceable feature key. Bucket strings are YYYY-MM-DD in IL time;
    // counter resets when the bucket changes.
    {
      name: 'aiQuestionsUsedDay',
      type: 'number',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
        description: 'AI questions used in the current Asia/Jerusalem day',
        readOnly: true,
      },
    },
    {
      name: 'aiQuestionsBucketDay',
      type: 'text',
      admin: {
        position: 'sidebar',
        description: 'YYYY-MM-DD bucket (Asia/Jerusalem) for aiQuestionsUsedDay',
        readOnly: true,
      },
    },
    {
      name: 'chatLimitUsedDay',
      type: 'number',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
        description: 'Chat messages used in the current Asia/Jerusalem day (silent cap)',
        readOnly: true,
      },
    },
    {
      name: 'chatLimitBucketDay',
      type: 'text',
      admin: {
        position: 'sidebar',
        description: 'YYYY-MM-DD bucket (Asia/Jerusalem) for chatLimitUsedDay',
        readOnly: true,
      },
    },
    // Current course the user is working on. Single value (users can only be
    // on one course at a time). Written server-side by the Web app via
    // PATCH /api/users/me/course-state on login and lesson open. Blocked from
    // client-side create/update so the admin-panel and unauthenticated signup
    // POSTs can't reset it.
    {
      name: 'currentCourse',
      type: 'relationship',
      relationTo: 'courses',
      // Same rationale as courseEntitlements[].course above: capping to ID
      // avoids a cascading courses.read (and its nested tenant read) on
      // every users.read. The only consumer accesses it as `.id` and
      // handles both forms — see update-course-state.ts:110-112.
      maxDepth: 0,
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        description:
          'Course the user is currently on. Written by Web via /api/users/me/course-state.',
      },
    },
    // Last time the user was seen active. Written server-side by the Web app
    // via PATCH /api/users/me/course-state (on login and lesson open).
    {
      name: 'lastLoginAt',
      type: 'date',
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        description: 'Last time the user logged in or opened a lesson.',
      },
    },
    {
      name: 'oauthLoginSecretEnc',
      type: 'text',
      // Encrypted secret for payload.login() - required for OAuth users
      // Server-side reads allowed via overrideAccess in callback
      access: {
        read: () => false, // Never exposed to client
        create: () => true, // Set during OAuth user creation
        update: () => false, // Never updatable after creation
      },
      admin: {
        hidden: true,
      },
    },
  ],
  hooks: {
    // Prevent demoting the last admin
    beforeChange: [preventLastAdminDemotion],
    // Audit trail for role changes
    afterChange: [auditRoleChange, createUserSettings],
    // attachUserSegment (admin reads): B2B/B2C + schools. Must stay first —
    // it batches ids across a find() page.
    // attachActiveSubscription: enrich /api/users/me with the caller's active
    // subscription summary. Self-reads only (see hook).
    afterRead: [attachUserSegment, attachActiveSubscription],
  },
  timestamps: true,
}
