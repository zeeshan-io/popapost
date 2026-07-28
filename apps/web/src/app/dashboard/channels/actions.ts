"use server";

import { revalidatePath } from "next/cache";
import { setWhatsAppChannelSelected } from "@/lib/channels/set-whatsapp-channel-selected";
import { syncWhatsAppGroups } from "@/lib/channels/sync-whatsapp-groups";

export async function syncChannelsAction() {
  const result = await syncWhatsAppGroups();
  if (result.success) {
    revalidatePath("/dashboard/channels");
  }
  return result;
}

export async function setChannelSelectedAction(channelId: string, selected: boolean) {
  const result = await setWhatsAppChannelSelected(channelId, selected);
  if (result.success) {
    revalidatePath("/dashboard/channels");
    revalidatePath("/dashboard/posts/new");
  }
  return result;
}
