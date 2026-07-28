import { createClient } from "@/lib/supabase/server";

export interface SetChannelSelectedResult {
  error?: string;
  success?: string;
}

export async function setWhatsAppChannelSelected(
  channelId: string,
  selected: boolean
): Promise<SetChannelSelectedResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(channelId)) {
    return { error: "The selected channel is invalid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Your session expired. Sign in and try again." };
  }

  const { error } = await supabase.rpc("set_whatsapp_channel_selected", {
    target_channel_id: channelId,
    selected,
  });

  if (error) {
    console.error("WhatsApp channel selection failed", {
      code: error.code,
      selected,
    });
    return {
      error: selected
        ? "This group could not be added. Refresh and try again."
        : "This group could not be removed. Refresh and try again.",
    };
  }

  return {
    success: selected ? "WhatsApp group added." : "WhatsApp group removed.",
  };
}
