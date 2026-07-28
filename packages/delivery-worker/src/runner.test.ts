import { describe, expect, it } from "vitest";
import {
  readDeliveryWorkerEnvironment,
  readPollIntervalMilliseconds,
} from "./runner";

describe("delivery worker environment", () => {
  it("reads required secrets and applies bounded defaults", () => {
    expect(
      readDeliveryWorkerEnvironment({
        SUPABASE_URL: "https://project.test",
        SUPABASE_SERVICE_ROLE_KEY: "service-key",
        WAHA_BASE_URL: "http://127.0.0.1:8888",
        WAHA_API_KEY: "waha-key",
      })
    ).toEqual({
      supabaseUrl: "https://project.test",
      serviceRoleKey: "service-key",
      wahaBaseUrl: "http://127.0.0.1:8888",
      wahaApiKey: "waha-key",
      workerId: "local-worker",
      sessionRef: "default",
      batchSize: 10,
    });
  });

  it("rejects missing secrets and invalid batch sizes", () => {
    expect(() => readDeliveryWorkerEnvironment({})).toThrow(
      "SUPABASE_URL is required"
    );
    expect(() =>
      readDeliveryWorkerEnvironment({
        SUPABASE_URL: "https://project.test",
        SUPABASE_SERVICE_ROLE_KEY: "service-key",
        WAHA_BASE_URL: "http://127.0.0.1:8888",
        WAHA_API_KEY: "waha-key",
        DELIVERY_BATCH_SIZE: "26",
      })
    ).toThrow("DELIVERY_BATCH_SIZE");
  });

  it("uses a bounded polling interval for continuous mode", () => {
    expect(readPollIntervalMilliseconds({})).toBe(15_000);
    expect(
      readPollIntervalMilliseconds({ DELIVERY_POLL_INTERVAL_SECONDS: "30" })
    ).toBe(30_000);

    for (const value of ["4", "301", "1.5", "invalid"]) {
      expect(() =>
        readPollIntervalMilliseconds({
          DELIVERY_POLL_INTERVAL_SECONDS: value,
        })
      ).toThrow("DELIVERY_POLL_INTERVAL_SECONDS");
    }
  });
});