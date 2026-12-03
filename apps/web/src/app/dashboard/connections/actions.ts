"use server";

import { revalidatePath } from "next/cache";
import { addConnection, refreshConnection, restartConnection, disconnectConnection, connectionQr, connectionCode,
  discoverConnectionGroups, approveConnectionGroup, recoverConnectionPost, cancelConnectionPost, renameConnection, enableConnectionGroupDiscovery } from "@/lib/connections/server";
function refresh() { revalidatePath("/dashboard/connections"); revalidatePath("/dashboard/channels"); revalidatePath("/dashboard"); revalidatePath("/dashboard/schedule"); }
export async function createConnection(input: Parameters<typeof addConnection>[0]) { const result=await addConnection(input); if(result.success)refresh();return result; }
// Status polling returns only the observed state; revalidating whole routes here
// makes each poll rebuild the page and queues work ahead of pairing requests.
export async function checkConnection(id:string) { return refreshConnection(id); }
export async function startConnection(id:string) { const result=await restartConnection(id);if(result.success)refresh();return result; }
export async function removeConnection(id:string) { const result=await disconnectConnection(id);if(result.success)refresh();return result; }
export async function updateNumberLabel(id:string,label:string,expectedLabel:string) { const result=await renameConnection(id,label,expectedLabel);if(result.success)refresh();return result; }
export async function fetchQr(id:string) { return connectionQr(id); }
export async function fetchCode(id:string,phone:string) { return connectionCode(id,phone); }
export async function fetchGroups(id:string) { return discoverConnectionGroups(id); }
export async function enableGroupDiscovery(id:string,policy:string) { const result=await enableConnectionGroupDiscovery(id,policy);if(result.success)refresh();return result; }
export async function approveGroup(id:string,token:string) { const result=await approveConnectionGroup(id,token);if(result.success)refresh();return result; }
export async function rescheduleHeldPost(id:string,localTime:string) { const result=await recoverConnectionPost(id,localTime);if(result.success)refresh();return result; }
export async function cancelHeldPost(id:string) { const result=await cancelConnectionPost(id);if(result.success)refresh();return result; }
