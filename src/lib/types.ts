/** Row shapes for the Supabase schema (see supabase/migrations). */

export type AppRole = "admin" | "participant" | "guest";
export type AccountStatus = "active" | "deactivated";
export type EventStatus = "planning" | "drawn" | "completed" | "archived";
export type ParticipantStatus = "pending" | "joined" | "declined";
export type InvitationStatus = "pending" | "sent" | "accepted" | "revoked" | "failed";

export type Profile = {
  id: string;
  full_name: string;
  username: string | null;
  email: string | null;
  avatar_url: string | null;
  bio: string | null;
  status: AccountStatus;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
};

export type EventRow = {
  id: string;
  name: string;
  description: string | null;
  rules: string | null;
  organizer_id: string | null;
  organizer_name: string;
  exchange_at: string;
  timezone: string;
  budget_min: number;
  budget_max: number;
  currency: string;
  invite_code: string;
  registration_open: boolean;
  status: EventStatus;
  assignments_locked: boolean;
  drawn_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ParticipantRow = {
  id: string;
  event_id: string;
  user_id: string | null;
  display_name: string;
  status: ParticipantStatus;
  is_organizer: boolean;
  joined_at: string | null;
  revealed_at: string | null;
  created_at: string;
};

export type InvitationRow = {
  id: string;
  event_id: string;
  participant_id: string;
  email: string | null;
  token: string;
  status: InvitationStatus;
  send_count: number;
  last_sent_at: string | null;
  accepted_at: string | null;
  last_error: string | null;
  expires_at: string;
};

export type ExclusionRow = {
  id: string;
  event_id: string;
  participant_a: string;
  participant_b: string;
};

export type AssignmentRow = {
  id: string;
  event_id: string;
  giver_id: string;
  receiver_id: string;
  draft_receiver_id: string | null;
  draft_reason: string | null;
  draft_at: string | null;
  locked: boolean;
  updated_at: string;
};

export type AssignmentHistoryRow = {
  id: number;
  event_id: string;
  giver_name: string | null;
  previous_receiver_name: string | null;
  new_receiver_name: string | null;
  change_type: string;
  published: boolean;
  reason: string | null;
  actor_id: string | null;
  created_at: string;
};

export type Sizes = Partial<Record<"top" | "bottom" | "dress" | "shoe" | "ring" | "hat" | "gloves" | "other", string>>;

export type Wishlist = {
  id: string;
  user_id: string;
  headline: string | null;
  interests: string[];
  favorite_colors: string | null;
  dislikes: string | null;
  allergies: string | null;
  notes: string | null;
  sizes: Sizes;
};

export type WishlistItem = {
  id: string;
  wishlist_id: string;
  title: string;
  description: string | null;
  url: string | null;
  image_path: string | null;
  priority: 1 | 2 | 3;
  position: number;
  created_at?: string;
};

export type AuditLogRow = {
  id: number;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  event_id: string | null;
  details: Record<string, unknown>;
  reason: string | null;
  ip_address: string | null;
  created_at: string;
};

/** Payload returned by get_my_assignment / reveal_my_assignment. */
export type RecipientPayload = {
  participant_id: string;
  display_name: string;
  has_account: boolean;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  wishlist: {
    headline: string | null;
    interests: string[] | null;
    favorite_colors: string | null;
    dislikes: string | null;
    allergies: string | null;
    notes: string | null;
    sizes: Sizes | null;
    items: (Omit<WishlistItem, "wishlist_id" | "position"> & { image_url?: string | null })[];
  } | null;
};

export type MyAssignment =
  | { state: "not_member" | "not_drawn" | "ready" }
  | { state: "not_joined"; seat_status: ParticipantStatus }
  | { state: "revealed"; revealed_at: string; recipient: RecipientPayload };

export type AdminStats = {
  registered_users: number;
  guest_accounts: number;
  administrators: number;
  deactivated_accounts: number;
  events_total: number;
  events_active: number;
  events_archived: number;
  participants_total: number;
  assignments_total: number;
  assignments_revealed: number;
  events_drawn: number;
  pending_invitations: number;
  staged_overrides: number;
  upcoming: { id: string; name: string; exchange_at: string; status: EventStatus; currency: string; budget_max: number; participants: number }[];
};
