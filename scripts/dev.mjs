import { spawn } from "node:child_process";
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const children = ["server", "client"].map((w) =>
  spawn(npm, ["run", "dev", "-w", w], {
    stdio: "inherit",
    shell: process.platform === "win32",
  }),
);
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, () => {
    children.forEach((c) => c.kill());
    process.exit(0);
  });
