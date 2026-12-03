/** Organization — a non-profit tenant */
export interface Organization {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  created_at: string;
  updated_at: string;
}

/** Membership — user belongs to org with a role */
export interface Membership {
  user_id: string;
  org_id: string;
  role: MembershipRole;
}

export type MembershipRole = "owner" | "admin" | "member" | "developer";

export type ChannelPlatform = "whatsapp" | "instagram" | "facebook" | "website";

/** Channel — a discovered provider destination and its business approval state. */
export interface Channel {
  id: string;
  org_id: string;
  platform: ChannelPlatform;
  label: string | null;
  name: string;
  external_id: string | null;
  metadata: Record<string, unknown>;
  is_active: boolean;
  is_selected: boolean;
  created_at: string;
  updated_at: string;
}

export type PostStatus = "draft" | "scheduled" | "sent" | "canceled";

/** Post — channel-neutral publication intent. */
export interface Post {
  id: string;
  org_id: string;
  title: string | null;
  caption: string | null;
  image_path: string | null;
  status: PostStatus;
  submission_key: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** PostChannel — one scheduled destination for a post. */
export interface PostChannel {
  id: string;
  org_id: string;
  post_id: string;
  channel_id: string;
  scheduled_at: string | null;
}

/** Delivery — individual send attempt to a channel */
export interface Delivery {
  id: string;
  org_id: string;
  post_channel_id: string;
  status: DeliveryStatus;
  message_id: string | null;
  error: string | null;
  claimed_at: string | null;
  submitted_at: string | null;
  delivered_at: string | null;
  failed_at: string | null;
  created_at: string;
}

export type DeliveryStatus =
  | "scheduled"
  | "claimed"
  | "submitted"
  | "delivered"
  | "failed";
