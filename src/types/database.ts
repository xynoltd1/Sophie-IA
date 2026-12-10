/**
 * Types de la base de donnees.
 *
 * A regenerer apres chaque migration :
 *   npx supabase gen types typescript --project-id <ref> > src/types/database.ts
 *
 * Le fichier est maintenu a la main tant que le projet Supabase n'est pas cree,
 * afin que le typecheck reste utile des la Phase 0.
 */

export type MemberRole = "OWNER" | "ADMIN" | "MEMBER";
export type MemberStatus = "INVITED" | "ACTIVE" | "SUSPENDED";
export type OnboardingStep =
  | "ORGANIZATION"
  | "PROFESSION"
  | "SERVICES"
  | "SCHEDULE"
  | "CALENDAR"
  | "SOPHIE"
  | "PHONE"
  | "DONE";

export type ActorKind = "USER" | "SOPHIE" | "SYSTEM" | "CUSTOMER";

export interface ProfileRow {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  locale: string;
  is_platform_admin: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  country_code: string;
  country_calling_code: string;
  timezone: string;
  locale: string;
  currency: string;
  onboarding_step: OnboardingStep;
  onboarding_completed_at: string | null;
  /**
   * Enregistrement audio des appels. Mis a vrai a l inscription, quand
   * l artisan accepte les conditions (ADR-062). Le defaut de colonne reste
   * faux : une contrainte en base interdit vrai sans acceptation datee.
   */
  recording_enabled: boolean;
  /** Conservation de l'audio original, en jours. 30 par defaut, 180 au plus. */
  audio_retention_days: number;
  recording_notice_required: boolean;
  recording_notice_text: string | null;
  recording_policy_accepted_at: string | null;
  /** Organisation d'essai : seule elle peut produire des appels de test. */
  is_test_organization: boolean;
  test_mode_enabled_by: string | null;
  test_mode_enabled_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface OrganizationMemberRow {
  id: string;
  organization_id: string;
  user_id: string;
  role: MemberRole;
  status: MemberStatus;
  job_title: string | null;
  invited_by: string | null;
  joined_at: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityRow {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  actor_kind: ActorKind;
  type: string;
  subject_type: string | null;
  subject_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  correlation_id: string | null;
  occurred_at: string;
  created_at: string;
}

/** Ligne renvoyee par la fonction public.my_organizations(). */
export interface MyOrganizationRow {
  organization_id: string;
  name: string;
  slug: string;
  role: MemberRole;
  onboarding_step: OnboardingStep;
  onboarding_completed_at: string | null;
  /**
   * Enregistrement audio des appels. Mis a vrai a l inscription, quand
   * l artisan accepte les conditions (ADR-062). Le defaut de colonne reste
   * faux : une contrainte en base interdit vrai sans acceptation datee.
   */
  recording_enabled: boolean;
  /** Conservation de l'audio original, en jours. 30 par defaut, 180 au plus. */
  audio_retention_days: number;
  recording_notice_required: boolean;
  recording_notice_text: string | null;
  recording_policy_accepted_at: string | null;
  /** Organisation d'essai : seule elle peut produire des appels de test. */
  is_test_organization: boolean;
  test_mode_enabled_by: string | null;
  test_mode_enabled_at: string | null;
}

export type ServiceSource = "TEMPLATE" | "CUSTOM";
export type ZeliStyle = "CHALEUREUX" | "NEUTRE" | "DIRECT";
export type ZeliAnswerMode = "OFF" | "ALWAYS" | "WHEN_UNAVAILABLE" | "SCHEDULE";
export type KnowledgeKind = "FAQ" | "INSTRUCTION" | "FACT";
export type AbsenceKind = "VACATION" | "ABSENCE" | "HOLIDAY";

export interface SuggestedService {
  name: string;
  duration_minutes?: number;
  is_urgent?: boolean;
  collect?: string[];
}

export interface ProfessionTemplateRow {
  id: string;
  slug: string;
  label: string;
  locale: string;
  is_published: boolean;
  sort_order: number;
  /** Vrai pour « Autre métier » : une précision libre est alors exigée. */
  allows_custom_label: boolean;
  suggested_services: SuggestedService[];
  qualification_questions: string[];
  urgency_categories: string[];
  vocabulary: Record<string, string>;
  default_appointment_minutes: number;
  default_buffer_minutes: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessProfileRow {
  organization_id: string;
  profession_template_id: string | null;
  custom_profession_label: string | null;
  legal_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_phone_e164: string | null;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  city: string | null;
  service_area_description: string | null;
  service_area_radius_km: number | null;
  website: string | null;
  default_appointment_minutes: number;
  buffer_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface ServiceRow {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  is_urgent: boolean;
  is_active: boolean;
  /** Texte libre : Zeli l'énonce tel quel et ne calcule jamais un prix. */
  price_indication: string | null;
  collect_fields: string[];
  source: ServiceSource;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface BusinessHourRow {
  id: string;
  organization_id: string;
  member_id: string | null;
  /** 1 = lundi … 7 = dimanche (ISO 8601). */
  weekday: number;
  is_open: boolean;
  opens_at: string | null;
  closes_at: string | null;
}

export interface ZeliConfigurationRow {
  organization_id: string;
  assistant_name: string;
  language: string;
  voice_id: string | null;
  style: ZeliStyle;
  greeting: string | null;
  behavior_notes: string | null;
  disclose_ai: boolean;
  answer_mode: ZeliAnswerMode;
  transfer_number: string | null;
  transfer_number_e164: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BusinessKnowledgeRow {
  id: string;
  organization_id: string;
  kind: KnowledgeKind;
  question: string | null;
  answer: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type LeadStatus =
  | "NEW"
  | "QUALIFIED"
  | "APPOINTMENT"
  | "CUSTOMER"
  | "WON"
  | "LOST";

export type LeadPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";
export type TaskStatus = "OPEN" | "DONE" | "CANCELLED";
export type EntitySource = "MANUAL" | "SOPHIE" | "SYSTEM";

/** Provenance d'un numéro (migration 0021). `NETWORK` est certain. */
export type PhoneOrigin = "NETWORK" | "DICTATED" | "MANUAL";

export interface ContactRow {
  id: string;
  organization_id: string;
  full_name: string | null;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  /** Clé de déduplication, calculée en base. */
  phone_e164: string | null;
  address_line1: string | null;
  postal_code: string | null;
  city: string | null;
  notes: string | null;
  source: EntitySource;
  /** Créé pendant un appel, avant d'avoir un nom. */
  is_provisional: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  phone_origin: PhoneOrigin | null;
}

export interface LeadRow {
  id: string;
  organization_id: string;
  contact_id: string | null;
  service_id: string | null;
  title: string;
  description: string | null;
  status: LeadStatus;
  priority: LeadPriority;
  address_line1: string | null;
  postal_code: string | null;
  city: string | null;
  requested_at: string | null;
  source: EntitySource;
  closed_at: string | null;
  close_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskRow {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  contact_id: string | null;
  lead_id: string | null;
  due_at: string | null;
  priority: LeadPriority;
  status: TaskStatus;
  source: EntitySource;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Ligne renvoyée par public.dashboard_counts(). */
export interface DashboardCounts {
  urgent_leads: number;
  new_leads: number;
  overdue_tasks: number;
  tasks_today: number;
  open_leads: number;
  contacts_total: number;
  /** Rendez-vous provisoires qui attendent une décision du professionnel. */
  pending_appointments: number;
  /** Appels terminés des 7 derniers jours dont rien n'est sorti (migration 0022). */
  calls_no_followup: number;
  /** Appels échoués ou manqués des 7 derniers jours. */
  calls_failed: number;
}

/** Ligne renvoyée par public.search_crm(). */
export interface SearchResultRow {
  kind: "contact" | "lead";
  id: string;
  title: string;
  subtitle: string | null;
  status: string;
  updated_at: string;
}

export type AppointmentStatus =
  | "HELD"
  | "PENDING_APPROVAL"
  | "CONFIRMED"
  | "CHANGE_PROPOSED"
  | "REJECTED"
  | "CANCELLED"
  | "COMPLETED"
  | "NO_SHOW";

export interface AppointmentRow {
  id: string;
  organization_id: string;
  contact_id: string | null;
  lead_id: string | null;
  service_id: string | null;
  assigned_member_id: string | null;
  title: string;
  notes: string | null;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  hold_expires_at: string | null;
  address_line1: string | null;
  postal_code: string | null;
  city: string | null;
  external_event_id: string | null;
  external_provider: string | null;
  source: EntitySource;
  created_at: string;
  updated_at: string;
}

/** Ligne renvoyée par public.appointments_for_day(). */
export interface DayAppointmentRow {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  contact_name: string | null;
  city: string | null;
}

/* ---------------------------------------------------------------------------
 * Appels (migration 0019)
 * ------------------------------------------------------------------------- */

export type CallStatus =
  | "RINGING"
  | "ANSWERED"
  | "COMPLETED"
  | "MISSED"
  | "FAILED"
  | "TRANSFERRED";

export type CallDirection = "INBOUND" | "OUTBOUND";

/**
 * Cycle de vie des trois traitements post-appel.
 *
 * `NOT_APPLICABLE` n'est pas un échec : c'est le cas d'un appel dont
 * l'enregistrement était désactivé, ou d'une transcription jamais demandée.
 * Le confondre avec `FAILED` ferait réessayer indéfiniment un travail que
 * personne n'a demandé.
 */
export type ProcessingStatus =
  | "NOT_APPLICABLE"
  | "PENDING"
  | "RUNNING"
  | "DONE"
  | "FAILED";

export interface PhoneNumberRow {
  id: string;
  organization_id: string;
  e164: string;
  label: string | null;
  provider: string;
  provider_number_id: string | null;
  assistant_external_id: string | null;
  is_test: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CallRow {
  id: string;
  organization_id: string;
  phone_number_id: string | null;
  provider: string;
  provider_call_id: string;
  direction: CallDirection;
  from_e164: string | null;
  to_e164: string | null;
  contact_id: string | null;
  status: CallStatus;
  recording_status: ProcessingStatus;
  transcription_status: ProcessingStatus;
  summary_status: ProcessingStatus;
  recording_path: string | null;
  recording_expires_at: string | null;
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  ended_reason: string | null;
  is_test: boolean;
  correlation_id: string;
  /** Résumé lisible produit après l'appel. Null tant qu'il n'existe pas. */
  summary: string | null;
  /** Champs extraits de la conversation (section 15). */
  structured_data: Record<string, unknown> | null;
  /** Nombre de tentatives de resume. */
  summary_attempts: number;
  /** Pourquoi la derniere tentative a echoue. */
  summary_error: string | null;
  /** Qui a produit le resume : nom du fournisseur, VAPI, ou MOCK. */
  summary_source: string | null;
  summary_generated_at: string | null;
  /** Mise a la corbeille : la ligne reste 30 jours avant purge definitive. */
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Un tour de parole dans la transcription d'un appel (migration 0023). */
export interface TranscriptSegmentRow {
  id: string;
  organization_id: string;
  call_id: string;
  ordinal: number;
  speaker: "SOPHIE" | "CLIENT" | "SYSTEME";
  content: string;
  started_ms: number | null;
  ended_ms: number | null;
  created_at: string;
}

/** Résultat de `organization_for_number()`. */
export interface NumberOwnerRow {
  organization_id: string;
  phone_number_id: string;
  is_test: boolean;
}
