import {
  getScheduleDateForInstant,
  getScheduleWeekRange,
  type ScheduleWeekRange,
  organizationCapabilities,
  getScheduleMonthForInstant,
  getScheduleMonthRange,
  isFinalizedPostStatus,
  summarizeDeliveryAggregate,
  type DeliveryAggregate,
  type DeliveryStatus,
  type FinalizedPostStatus,
  type ScheduleMonthRange,
} from "@popapost/core";
import { getCurrentPostContext } from "@/lib/posts/context";

export const SCHEDULE_DESTINATION_LIMIT = 1000;

type SearchParam = string | string[] | undefined;

export interface ScheduleQueryInput {
  month?: SearchParam;
  view?: SearchParam;
  day?: SearchParam;
}

export interface ScheduleDestination {
  id: string;
  name: string;
}

export interface ScheduleAgendaItem {
  key: string;
  postId: string;
  title: string | null;
  caption: string | null;
  scheduledAt: string;
  destinations: ScheduleDestination[];
  destinationCountComplete: boolean;
  displayState: DeliveryAggregate | "canceled";
  canEdit: boolean;
  senderLabel?: string | null;
}

export interface ScheduleAgenda {
  items: ScheduleAgendaItem[];
  monthRange: ScheduleMonthRange;
  weekRange: ScheduleWeekRange | null;
  timezone: string;
  todayDate: string | null;
  totalDestinationCount: number;
  loadedDestinationCount: number;
  isPartial: boolean;
  normalizedInvalidMonth: boolean;
}

export type ListScheduleResult =
  | { success: true; value: ScheduleAgenda }
  | { success: false; error: string };

interface PostChannelRow {
  id: string;
  post_id: string;
  channel_id: string;
  scheduled_at: string;
  hold_reason: string | null;
}

interface PostRow {
  id: string;
  title: string | null;
  caption: string | null;
  status: string;
  created_by: string;
  sender: {enabled:boolean;label:string}|null;
}

interface ChannelRow {
  id: string;
  name: string;
}

interface DeliveryRow {
  post_channel_id: string;
  status: DeliveryStatus;
}

function singleValue(value: SearchParam): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function safeChannelName(value: string | undefined): string {
  const name = value?.trim();
  return name || "Unavailable group";
}

export async function listSchedule(
  input: ScheduleQueryInput,
  now = new Date().toISOString()
): Promise<ListScheduleResult> {
  const current = await getCurrentPostContext();
  if (!current.success) return current;

  const { context, supabase } = current;
  const requestedMonth = singleValue(input.month) ?? singleValue(input.day)?.slice(0,7);
  const currentMonth = getScheduleMonthForInstant(now, context.timezone);
  const todayDate = getScheduleDateForInstant(now, context.timezone);
  const requestedRange = requestedMonth
    ? getScheduleMonthRange(requestedMonth, context.timezone)
    : null;
  const fallbackRange = currentMonth
    ? getScheduleMonthRange(currentMonth, context.timezone)
    : null;
  const monthRange = requestedRange ?? fallbackRange;

  if (!monthRange) {
    return { success: false, error: "The schedule month could not be resolved." };
  }

  const weekRange=singleValue(input.view)==="week"?getScheduleWeekRange(singleValue(input.day)??(todayDate?.startsWith(monthRange.month)?todayDate:`${monthRange.month}-01`),context.timezone):null;
  const queryRange=weekRange??monthRange;

  const {
    data: destinationData,
    error: destinationError,
    count,
  } = await supabase
    .from("post_channels")
    .select("id, post_id, channel_id, scheduled_at, hold_reason", { count: "exact" })
    .eq("org_id", context.orgId)
    .gte("scheduled_at", queryRange.startInclusive)
    .lt("scheduled_at", queryRange.endExclusive)
    .order("scheduled_at", { ascending: true })
    .order("id", { ascending: true })
    .range(0, SCHEDULE_DESTINATION_LIMIT - 1);

  if (destinationError) {
    console.error("Schedule destination query failed", {
      code: destinationError.code,
    });
    return { success: false, error: "The schedule could not be loaded." };
  }

  const destinationRows = (destinationData ?? []) as PostChannelRow[];
  const totalDestinationCount = count ?? destinationRows.length;
  const isPartial = totalDestinationCount > destinationRows.length;

  if (destinationRows.length === 0) {
    return {
      success: true,
      value: {
        items: [],
        monthRange,
        weekRange,
        timezone: context.timezone,
        todayDate,
        totalDestinationCount,
        loadedDestinationCount: 0,
        isPartial: false,
        normalizedInvalidMonth: requestedMonth !== undefined && !requestedRange,
      },
    };
  }

  const postIds = unique(destinationRows.map((row) => row.post_id));
  const channelIds = unique(destinationRows.map((row) => row.channel_id));
  const destinationIds = destinationRows.map((row) => row.id);

  const [postsResult, channelsResult, deliveriesResult] = await Promise.all([
    chunks(postIds,ids=>supabase.from("posts").select("id,title,caption,status,created_by,sender:whatsapp_senders!posts_sender_org_fk(enabled,label)").eq("org_id",context.orgId).in("id",ids)),
    chunks(channelIds,ids=>supabase.from("channels").select("id,name").eq("org_id",context.orgId).eq("is_selected",true).in("id",ids)),
    chunks(destinationIds,ids=>supabase.from("deliveries").select("post_channel_id,status").eq("org_id",context.orgId).in("post_channel_id",ids)),
  ]);

  if (postsResult.error) {
    console.error("Schedule post query failed", { code: postsResult.error.code });
    return { success: false, error: "Scheduled posts could not be loaded." };
  }
  if (channelsResult.error) {
    console.error("Schedule channel query failed", {
      code: channelsResult.error.code,
    });
    return { success: false, error: "Scheduled groups could not be loaded." };
  }
  if (deliveriesResult.error) {
    console.error("Schedule delivery query failed", {
      code: deliveriesResult.error.code,
    });
    return { success: false, error: "Schedule statuses could not be loaded." };
  }

  const postsById = new Map(
    ((postsResult.data ?? []) as unknown as PostRow[]).map((post) => [post.id, post])
  );
  const channelsById = new Map(
    ((channelsResult.data ?? []) as ChannelRow[]).map((channel) => [
      channel.id,
      channel.name,
    ])
  );
  const deliveryStatusByDestination = new Map(
    ((deliveriesResult.data ?? []) as DeliveryRow[]).map((delivery) => [
      delivery.post_channel_id,
      delivery.status,
    ])
  );
  const finalLoadedRow = destinationRows.at(-1);
  const groupedRows = new Map<string, PostChannelRow[]>();

  for (const row of destinationRows) {
    const key = `${row.post_id}:${row.scheduled_at}`;
    const group = groupedRows.get(key) ?? [];
    group.push(row);
    groupedRows.set(key, group);
  }

  const items = [...groupedRows.entries()].flatMap(
    ([key, rows]): ScheduleAgendaItem[] => {
      const firstRow = rows[0];
      const post = postsById.get(firstRow.post_id);
      if (!post || !isFinalizedPostStatus(post.status)) return [];

      const statuses = rows.map(
        (row) => deliveryStatusByDestination.get(row.id) ?? "scheduled"
      );
      const hasDelivery = rows.some((row) =>
        deliveryStatusByDestination.has(row.id)
      );
      const destinationCountComplete = !(
        isPartial &&
        finalLoadedRow?.post_id === firstRow.post_id &&
        finalLoadedRow.scheduled_at === firstRow.scheduled_at
      );
      const aggregate = summarizeDeliveryAggregate(statuses);

      return [
        {
          key,
          postId: post.id,
          title: post.title,
          senderLabel:post.sender?.label??null,
          caption: post.caption,
          scheduledAt: firstRow.scheduled_at,
          destinations: rows.map((row) => ({
            id: row.id,
            name: safeChannelName(channelsById.get(row.channel_id)),
          })),
          destinationCountComplete,
          displayState:
            post.status === "canceled"
              ? "canceled"
              : post.status === "scheduled" && (!post.sender?.enabled || rows.some(row=>row.hold_reason)) ? "attention_required"
              : !destinationCountComplete && aggregate === "sent"
                ? "sending"
                : aggregate,
          canEdit:
            post.status === "scheduled" &&
            !hasDelivery &&
            organizationCapabilities(context.role).canPublish,
        },
      ];
    }
  );

  return {
    success: true,
    value: {
      items,
      monthRange,
      weekRange,
      timezone: context.timezone,
      todayDate,
      totalDestinationCount,
      loadedDestinationCount: destinationRows.length,
      isPartial,
      normalizedInvalidMonth: requestedMonth !== undefined && !requestedRange,
    },
  };
}

async function chunks<T>(ids:string[],read:(ids:string[])=>PromiseLike<{data:T[]|null;error:{code:string}|null}>){
 const groups=Array.from({length:Math.ceil(ids.length/100)},(_,i)=>ids.slice(i*100,i*100+100));
 const result=await Promise.all(groups.map(read));return {data:result.flatMap(item=>item.data??[]),error:result.find(item=>item.error)?.error??null};
}
