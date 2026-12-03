import {
  FINALIZED_POST_STATUSES,
  organizationCapabilities,
  isFinalizedPostStatus,
  summarizeDeliveryAggregate,
  summarizePostSchedules,
  type DeliveryAggregate,
  type DeliveryStatus,
  type FinalizedPostStatus,
  type PostScheduleSummary,
} from "@popapost/core";
import { getCurrentPostContext } from "./context";

export const POSTS_PAGE_SIZE = 20;
const MAX_POSTS_PAGE = 1_000;

type SearchParam = string | string[] | undefined;

export interface PostListQueryInput {
  status?: SearchParam;
  page?: SearchParam;
}

export interface NormalizedPostListQuery {
  status: FinalizedPostStatus | null;
  page: number;
}

export interface PostListItem extends PostScheduleSummary {
  id: string;
  title: string | null;
  caption: string | null;
  status: FinalizedPostStatus;
  displayState: DeliveryAggregate | "canceled";
  canEdit: boolean;
  senderLabel: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PostListPage {
  posts: PostListItem[];
  status: FinalizedPostStatus | null;
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  outOfRange: boolean;
  timezone: string;
}

export type ListPostsResult =
  | { success: true; value: PostListPage }
  | { success: false; error: string };

interface PostRow {
  id: string;
  title: string | null;
  caption: string | null;
  status: string;
  created_by: string;
  sender_id: string | null;
  sender: {label:string;enabled:boolean} | null;
  created_at: string;
  updated_at: string;
}

interface PostChannelRow {
  id: string;
  post_id: string;
  scheduled_at: string | null;
  hold_reason: string | null;
}

interface DeliveryRow {
  post_channel_id: string;
  status: DeliveryStatus;
}

function singleValue(value: SearchParam): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function normalizePostListQuery(
  input: PostListQueryInput
): NormalizedPostListQuery {
  const requestedStatus = singleValue(input.status);
  const pageValue = singleValue(input.page);
  const requestedPage = pageValue && /^\d+$/.test(pageValue)
    ? Number.parseInt(pageValue, 10)
    : 1;

  return {
    status: isFinalizedPostStatus(requestedStatus) ? requestedStatus : null,
    page:
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? Math.min(requestedPage, MAX_POSTS_PAGE)
        : 1,
  };
}

export async function listPosts(
  input: PostListQueryInput
): Promise<ListPostsResult> {
  const current = await getCurrentPostContext();
  if (!current.success) return current;

  const query = normalizePostListQuery(input);
  const { context, supabase } = current;
  const from = (query.page - 1) * POSTS_PAGE_SIZE;
  const to = from + POSTS_PAGE_SIZE - 1;

  let postsQuery = supabase
    .from("posts")
    .select("id, title, caption, status, created_by, created_at, updated_at, sender_id, sender:whatsapp_senders(label,enabled)", {
      count: "exact",
    })
    .eq("org_id", context.orgId)
    .in("status", [...FINALIZED_POST_STATUSES]);

  if (query.status) {
    postsQuery = postsQuery.eq("status", query.status);
  }

  const {
    data: postsData,
    error: postsError,
    count,
  } = await postsQuery
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (postsError?.code === "PGRST103" && query.page > 1) {
    return {
      success: true,
      value: {
        posts: [],
        status: query.status,
        page: query.page,
        pageSize: POSTS_PAGE_SIZE,
        totalCount: 0,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false,
        outOfRange: true,
        timezone: context.timezone,
      },
    };
  }

  if (postsError) {
    console.error("Posts list query failed", { code: postsError.code });
    return { success: false, error: "Posts could not be loaded." };
  }

  const rows = (postsData ?? []) as unknown as PostRow[];
  const postIds = rows.map((post) => post.id);
  let destinationRows: PostChannelRow[] = [];

  if (postIds.length > 0) {
    const { data, error } = await supabase
      .from("post_channels")
      .select("id, post_id, scheduled_at, hold_reason")
      .eq("org_id", context.orgId)
      .in("post_id", postIds);

    if (error) {
      console.error("Post destination summary query failed", { code: error.code });
      return { success: false, error: "Post schedules could not be loaded." };
    }

    destinationRows = (data ?? []) as PostChannelRow[];
  }

  const destinationsByPost = new Map<string, PostChannelRow[]>();
  for (const destination of destinationRows) {
    const destinations = destinationsByPost.get(destination.post_id) ?? [];
    destinations.push(destination);
    destinationsByPost.set(destination.post_id, destinations);
  }

  const destinationIds = destinationRows.map((destination) => destination.id);
  let deliveryRows: DeliveryRow[] = [];

  if (destinationIds.length > 0) {
    const { data, error } = await supabase
      .from("deliveries")
      .select("post_channel_id, status")
      .eq("org_id", context.orgId)
      .in("post_channel_id", destinationIds);

    if (error) {
      console.error("Post delivery summary query failed", { code: error.code });
      return { success: false, error: "Post delivery status could not be loaded." };
    }

    deliveryRows = (data ?? []) as DeliveryRow[];
  }

  const deliveryStatusesByDestination = new Map<string, DeliveryStatus>();
  for (const delivery of deliveryRows) {
    deliveryStatusesByDestination.set(delivery.post_channel_id, delivery.status);
  }

  const posts = rows.flatMap((post): PostListItem[] => {
    if (!isFinalizedPostStatus(post.status)) return [];

    const destinations = destinationsByPost.get(post.id) ?? [];
    const deliveryStatuses = destinations.flatMap((destination) => {
      const status = deliveryStatusesByDestination.get(destination.id);
      return status ? [status] : [];
    });
    const aggregateStatuses = destinations.map(
      (destination) =>
        deliveryStatusesByDestination.get(destination.id) ?? "scheduled"
    );

    return [
      {
        id: post.id,
        title: post.title,
        caption: post.caption,
        status: post.status,
        displayState:
          post.status === "canceled"
            ? "canceled"
            : post.status === "scheduled" && (!post.sender?.enabled || destinations.some(destination=>destination.hold_reason)) ? "attention_required" : summarizeDeliveryAggregate(aggregateStatuses),
        senderLabel: post.sender?.label ?? null,
        canEdit:
          post.status === "scheduled" &&
          deliveryStatuses.length === 0 &&
          organizationCapabilities(context.role).canPublish,
        createdAt: post.created_at,
        updatedAt: post.updated_at,
        ...summarizePostSchedules(destinations),
      },
    ];
  });

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / POSTS_PAGE_SIZE));

  return {
    success: true,
    value: {
      posts,
      status: query.status,
      page: query.page,
      pageSize: POSTS_PAGE_SIZE,
      totalCount,
      totalPages,
      hasPreviousPage: query.page > 1 && query.page <= totalPages,
      hasNextPage: query.page < totalPages,
      outOfRange: query.page > totalPages,
      timezone: context.timezone,
    },
  };
}
