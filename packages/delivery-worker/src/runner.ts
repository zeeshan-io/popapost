import { createClient } from "@supabase/supabase-js";
import {
  createSupabaseDeliveryStore,
  createSupabasePrivateMediaStore,
  createWahaSender,
} from "./ports";
import { dispatchDeliveries, type DeliveryWorkerSummary } from "./index";

export interface DeliveryWorkerEnvironment {
  supabaseUrl: string;
  serviceRoleKey: string;
  wahaBaseUrl: string;
  wahaApiKey: string;
  workerId: string;
  sessionRef: string;
  batchSize: number;
}

export function readDeliveryWorkerEnvironment(
  environment: NodeJS.ProcessEnv
): DeliveryWorkerEnvironment {
  const supabaseUrl = requireValue(environment.SUPABASE_URL, "SUPABASE_URL");
  const serviceRoleKey = requireValue(
    environment.SUPABASE_SERVICE_ROLE_KEY,
    "SUPABASE_SERVICE_ROLE_KEY"
  );
  const wahaBaseUrl = requireValue(environment.WAHA_BASE_URL, "WAHA_BASE_URL");
  const wahaApiKey = requireValue(environment.WAHA_API_KEY, "WAHA_API_KEY");
  const workerId = environment.DELIVERY_WORKER_ID?.trim() || "local-worker";
  const sessionRef = environment.WAHA_SESSION?.trim() || "default";
  const batchSize = Number(environment.DELIVERY_BATCH_SIZE ?? "10");

  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 25) {
    throw new Error("DELIVERY_BATCH_SIZE must be an integer from 1 to 25");
  }

  if (workerId.length > 120 || sessionRef.length > 120) {
    throw new Error("Worker and session identifiers must be 120 characters or fewer");
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    wahaBaseUrl,
    wahaApiKey,
    workerId,
    sessionRef,
    batchSize,
  };
}

export async function runDeliveryWorkerOnce(
  environment: DeliveryWorkerEnvironment
): Promise<DeliveryWorkerSummary> {
  const supabase = createClient(
    environment.supabaseUrl,
    environment.serviceRoleKey,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );

  return dispatchDeliveries(
    {
      deliveries: createSupabaseDeliveryStore(supabase, {
        workerId: environment.workerId,
        sessionRef: environment.sessionRef,
      }),
      media: createSupabasePrivateMediaStore(supabase),
      whatsapp: createWahaSender({
        baseUrl: environment.wahaBaseUrl,
        apiKey: environment.wahaApiKey,
      }),
    },
    environment.batchSize
  );
}

function requireValue(value: string | undefined, name: string): string {
  const normalized = value?.trim();
  if (!normalized) throw new Error(`${name} is required`);
  return normalized;
}

export const DEFAULT_POLL_INTERVAL_SECONDS = 15;

export function readPollIntervalMilliseconds(
  environment: NodeJS.ProcessEnv
): number {
  const seconds = Number(
    environment.DELIVERY_POLL_INTERVAL_SECONDS ??
      String(DEFAULT_POLL_INTERVAL_SECONDS)
  );

  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 300) {
    throw new Error(
      "DELIVERY_POLL_INTERVAL_SECONDS must be an integer from 5 to 300"
    );
  }

  return seconds * 1_000;
}