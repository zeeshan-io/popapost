// Research arithmetic only. No network, credentials, or runtime dependencies.
// Rates/source links and sizing limitations: ../WHATSAPP_HOSTING_COST_RESEARCH.md
// Run: node docs/research/hosting-cost-model.mjs
import assert from "node:assert/strict";

const cadPerUsd = 1.4369; // Bank of Canada, 2026-11-23; not a future/card FX quote.
const hours = 730;
const seconds = hours * 3600;
const rounded = (value) => Math.round(value * 100) / 100;
const usdToCad = (value) => rounded(value * cadPerUsd);

function supabaseUsd(activeMicroProjects) {
  return 25 + Math.max(0, activeMicroProjects * 10 - 10);
}

function cloudflareUsd({ memoryGiB, diskGB, averageActiveVcpu }) {
  return 5
    + Math.max(0, memoryGiB * seconds - 25 * 3600) * 0.0000025
    + Math.max(0, diskGB * seconds - 200 * 3600) * 0.00000007
    + Math.max(0, averageActiveVcpu * seconds - 375 * 60) * 0.000020;
}

function railwayUsd({ averageMemoryGB, averageVcpu, volumeGB, egressGB }) {
  const usage = averageMemoryGB * seconds * 0.00000386
    + averageVcpu * seconds * 0.00000772
    + volumeGB * seconds * 0.00000006
    + egressGB * 0.05;
  return Math.max(20, usage); // Pro's included credit is not charged twice.
}

assert.equal(supabaseUsd(1), 25);
assert.equal(supabaseUsd(2), 35);
assert.equal(railwayUsd({ averageMemoryGB: 0, averageVcpu: 0, volumeGB: 0, egressGB: 0 }), 20);
assert.equal(usdToCad(25) + 7.30, 43.22);

const oneProjectDb = supabaseUsd(1);
const leanPilot = {
  note: "Free Supabase retained; annual VPS offers are advertised and checkout availability is unconfirmed.",
  googleIpv4MonthlyCad: usdToCad((hours - 1) * 0.005),
  racknerdAnnualOffers: [
    { memoryGb: 1, annualUsd: 15.98 },
    { memoryGb: 2.5, annualUsd: 27.98 },
    { memoryGb: 4, annualUsd: 47.98 },
  ].map((offer) => ({
    ...offer,
    annualUpfrontCad: usdToCad(offer.annualUsd),
    averageMonthlyCad: usdToCad(offer.annualUsd / 12),
  })),
  ovhMonthlyCad: 7.30,
  cloudRunHypothesis: {
    dailyBatches: 5,
    secondsPerBatch: 60,
    cpuSecondsPer30Days: 5 * 60 * 30,
    memoryGibSecondsPer30Days: 5 * 60 * 30,
    note: "Illustrative 1-vCPU/1-GiB batches, not measured WAHA runtime; excludes build, image storage, network and other usage.",
  },
};
assert.equal(leanPilot.googleIpv4MonthlyCad, 5.24);
assert.equal(leanPilot.racknerdAnnualOffers[1].annualUpfrontCad, 40.20);
assert.equal(leanPilot.racknerdAnnualOffers[2].averageMonthlyCad, 5.75);
const containerCases = [
  { memoryGiB: 1, diskGB: 4, averageActiveVcpu: 0.02 },
  { memoryGiB: 4, diskGB: 8, averageActiveVcpu: 0.05 },
].map((inputs) => ({
  inputs,
  hostingUsd: rounded(cloudflareUsd(inputs)),
  withDatabaseCad: usdToCad(cloudflareUsd(inputs) + oneProjectDb),
}));

const scaling = [
  { masjids: 1, phones: 2, serverPoolCad: 7.30 },
  { masjids: 5, phones: 10, serverPoolCad: 7.30 },
  { masjids: 20, phones: 40, serverPoolCad: 13.70 },
  { masjids: 50, phones: 100, serverPoolCad: 39.60 },
].map((inputs) => ({
  ...inputs,
  rawBaseCad: rounded(inputs.serverPoolCad + oneProjectDb * cadPerUsd),
  rawPerMasjidCad: rounded((inputs.serverPoolCad + oneProjectDb * cadPerUsd) / inputs.masjids),
}));

console.log(JSON.stringify({
  asOf: "2026-11-23",
  note: "Untested sizing arithmetic; excludes labour, taxes, redundancy, staging, and unlisted usage.",
  cadPerUsd,
  leanPilot,
  monthlyCad: {
    ovhPilot: 7.30,
    ovhStandalonePro: rounded(7.30 + oneProjectDb * cadPerUsd),
    ovhSharedOrgTwoProjects: rounded(7.30 + supabaseUsd(2) * cadPerUsd),
    vercelProPlusOvhPlusDb: rounded(7.30 + (20 + oneProjectDb) * cadPerUsd),
    digitalOcean4GbPlusDb: usdToCad(24 + oneProjectDb),
    digitalOceanWithDailyBackupPlusDb: usdToCad(24 * 1.3 + oneProjectDb),
    lightsail4GbPlusDbBeforeSnapshots: usdToCad(24 + oneProjectDb),
    renderLeanPlusDb: usdToCad(7 * 3 + 1.25 + oneProjectDb),
    renderLargerBridgePlusDb: usdToCad(7 * 2 + 25 + 1.25 + oneProjectDb),
    railwayProFloorPlusDb: usdToCad(20 + oneProjectDb),
    managedTwoPhonesAdvertisedPrice: usdToCad(5 + oneProjectDb + 2 * 29),
    managedTwoPhonesListPrice: usdToCad(5 + oneProjectDb + 2 * 40),
  },
  containerCases,
  scaling,
}, null, 2));
