import { organizationCapabilities, toLocalDateTimeInputValue, type WhatsAppSenderOption } from "@popapost/core";
import { getCurrentPostContext } from "./context";
import type { PublishingChannelOption } from "./types";

interface ScheduledPostRow {
  id: string;
  title: string | null;
  caption: string | null;
  status: string;
  created_by: string;
  sender_id: string | null;
  updated_at: string;
}

interface PostChannelRow {
  id: string;
  channel_id: string;
  scheduled_at: string;
}

export interface ScheduledPostEditData {
  postId: string;
  title: string;
  caption: string;
  expectedUpdatedAt: string;
  scheduledLocal: string;
  selectedChannelIds: string[];
  channels: PublishingChannelOption[];
  unavailableDestinationCount: number;
  timezone: string;
  senderId: string;
  senders: WhatsAppSenderOption[];
}

export type GetScheduledPostEditResult =
  | { success: true; data: ScheduledPostEditData }
  | { success: false; error: string };

export async function getScheduledPostEdit(
  postId: string
): Promise<GetScheduledPostEditResult> {
  const current = await getCurrentPostContext();
  if (!current.success) return current;

  const { context, supabase } = current;
  const { data: postData, error: postError } = await supabase
    .from("posts")
    .select("id, title, caption, status, created_by, updated_at, sender_id")
    .eq("id", postId)
    .eq("org_id", context.orgId)
    .maybeSingle();
  const post = postData as ScheduledPostRow | null;

  if (postError || !post) {
    console.error("Scheduled post edit lookup failed", { code: postError?.code });
    return { success: false, error: "The scheduled post could not be found." };
  }

  const canEdit = organizationCapabilities(context.role).canPublish;
  if (!canEdit || post.status !== "scheduled") {
    return { success: false, error: "This post is not available for editing." };
  }

  const { data: destinationData, error: destinationError } = await supabase
    .from("post_channels")
    .select("id, channel_id, scheduled_at")
    .eq("post_id", post.id)
    .eq("org_id", context.orgId);
  const destinations = (destinationData ?? []) as PostChannelRow[];

  if (destinationError || destinations.length === 0) {
    console.error("Scheduled post destinations lookup failed", {
      code: destinationError?.code,
    });
    return { success: false, error: "The post destinations could not be loaded." };
  }

  const destinationIds = destinations.map((destination) => destination.id);
  const [{ data: channelData, error: channelError }, { data: deliveryData, error: deliveryError }] =
    await Promise.all([
      supabase
        .from("channels")
        .select("id, name, metadata, sender_id")
        .eq("org_id", context.orgId)
        .eq("platform", "whatsapp")
        .eq("is_active", true)
        .eq("is_selected", true)
        .order("name", { ascending: true }),
      supabase
        .from("deliveries")
        .select("id")
        .eq("org_id", context.orgId)
        .in("post_channel_id", destinationIds)
        .limit(1),
    ]);

  if (channelError) {
    console.error("Edit publishing channels lookup failed", { code: channelError.code });
    return { success: false, error: "Publishing groups could not be loaded." };
  }

  if (deliveryError) {
    console.error("Edit delivery guard lookup failed", { code: deliveryError.code });
    return { success: false, error: "The post edit state could not be checked." };
  }

  if ((deliveryData ?? []).length > 0) {
    return {
      success: false,
      error: "Delivery processing has started, so this post can no longer be edited.",
    };
  }

  const schedules = new Set(destinations.map((destination) => destination.scheduled_at));
  if (schedules.size !== 1) {
    return {
      success: false,
      error: "This post has destination-specific schedules and cannot be edited here.",
    };
  }

  const scheduledAt = destinations[0]?.scheduled_at;
  const scheduledLocal = scheduledAt
    ? toLocalDateTimeInputValue(scheduledAt, context.timezone)
    : null;
  if (!scheduledLocal) {
    return { success: false, error: "The current schedule could not be loaded." };
  }

  const senderResult = await supabase.from("whatsapp_senders").select("id,label,state,enabled")
    .eq("org_id",context.orgId).eq("enabled",true).order("label").limit(10);
  if (senderResult.error) return { success:false,error:"WhatsApp senders could not be loaded." };
  const senders = (senderResult.data ?? []) as WhatsAppSenderOption[];
  const activeSenderIds = new Set(senders.map(sender=>sender.id));
  const channels: PublishingChannelOption[] = (channelData ?? []).filter(channel=>activeSenderIds.has(channel.sender_id)).map((channel) => ({
    id: channel.id,
    senderId: channel.sender_id,
    name: channel.name,
    participantCount:
      typeof channel.metadata?.participant_count === "number"
        ? channel.metadata.participant_count
        : null,
  }));
  const availableChannelIds = new Set(channels.map((channel) => channel.id));
  const currentChannelIds = destinations.map((destination) => destination.channel_id);
  const selectedChannelIds = currentChannelIds.filter((id) => availableChannelIds.has(id));

  return {
    success: true,
    data: {
      postId: post.id,
      title: post.title ?? "",
      caption: post.caption ?? "",
      expectedUpdatedAt: post.updated_at,
      scheduledLocal,
      selectedChannelIds,
      channels,
      unavailableDestinationCount:
        currentChannelIds.length - selectedChannelIds.length,
      timezone: context.timezone,
      senderId:post.sender_id ?? "",
      senders,
    },
  };
}
