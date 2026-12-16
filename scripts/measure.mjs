// Runs `nuxt generate` and samples /proc (Linux only) for the peak reserved memory.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

const read = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
};
const kB = (text, key) => Number(text.match(new RegExp(`${key}:\\s+(\\d+) kB`))?.[1] ?? 0);
const GiB = (value) => `${(value / 1024 / 1024).toFixed(2)} GiB`;

const peak = { committedAs: 0, vmData: 0, largestMap: 0 };
const baseline = kB(read("/proc/meminfo"), "Committed_AS");

const sample = () => {
  peak.committedAs = Math.max(peak.committedAs, kB(read("/proc/meminfo"), "Committed_AS"));
  for (const pid of readdirSync("/proc").filter((name) => /^\d+$/.test(name))) {
    if (Number(pid) === process.pid) continue;
    peak.vmData = Math.max(peak.vmData, kB(read(`/proc/${pid}/status`), "VmData"));
    for (const line of read(`/proc/${pid}/maps`).split("\n")) {
      const [range, perms] = line.split(" ");
      if (!perms?.startsWith("rw")) continue;
      const [start, end] = range.split("-").map((hex) => BigInt(`0x${hex}`));
      peak.largestMap = Math.max(peak.largestMap, Number((end - start) / 1024n));
    }
  }
};

const child = spawn("pnpm", ["exec", "nuxt", "generate"], { stdio: "inherit" });
const timer = setInterval(sample, 100);
child.on("exit", (code) => {
  clearInterval(timer);
  console.log("\n--- peak values during `nuxt generate` ---");
  console.log(`Committed_AS (system):        ${GiB(baseline)} -> ${GiB(peak.committedAs)}`);
  console.log(`VmData (largest process):      ${GiB(peak.vmData)}`);
  console.log(`largest writable mapping:      ${GiB(peak.largestMap)}`);
  process.exit(code ?? 1);
});
