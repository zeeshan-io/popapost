import {
  readDeliveryWorkerEnvironment,
  runDeliveryWorkerOnce,
} from "./runner";

async function main() {
  try {
    const summary = await runDeliveryWorkerOnce(
      readDeliveryWorkerEnvironment(process.env)
    );
    console.log(
      JSON.stringify({ event: "delivery_worker_completed", ...summary })
    );
  } catch (error) {
    const code =
      error instanceof Error && "code" in error && typeof error.code === "string"
        ? error.code
        : "delivery_worker_failed";
    console.error(JSON.stringify({ event: "delivery_worker_failed", code }));
    process.exitCode = 1;
  }
}

void main();