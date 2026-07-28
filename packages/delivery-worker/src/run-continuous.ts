import {
  readDeliveryWorkerEnvironment,
  readPollIntervalMilliseconds,
  runDeliveryWorkerOnce,
} from "./runner";

const environment = readDeliveryWorkerEnvironment(process.env);
const intervalMilliseconds = readPollIntervalMilliseconds(process.env);
let stopping = false;
let wakeFromPoll: (() => void) | null = null;

function requestStop() {
  stopping = true;
  wakeFromPoll?.();
}

process.once("SIGINT", requestStop);
process.once("SIGTERM", requestStop);

async function main() {
  do {
    const startedAt = new Date().toISOString();

    try {
      const summary = await runDeliveryWorkerOnce(environment);
      console.log(
        JSON.stringify({
          event: "delivery_worker_completed",
          mode: "continuous",
          startedAt,
          ...summary,
        })
      );
    } catch (error) {
      const code =
        error instanceof Error &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : "delivery_worker_failed";
      console.error(
        JSON.stringify({
          event: "delivery_worker_failed",
          mode: "continuous",
          startedAt,
          code,
        })
      );
    }

    if (!stopping) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, intervalMilliseconds);
        wakeFromPoll = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wakeFromPoll = null;
    }
  } while (!stopping);
}

void main();