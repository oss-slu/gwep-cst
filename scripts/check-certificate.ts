// Checks the HTTPS certificate of a deployed copy of the site (README,
// "Site monitoring"). Fails when it is not trusted (the connection is
// refused) or expires within WARNING_DAYS days.
// Usage: node scripts/check-certificate.ts https://gwep-cst.<subdomain>.workers.dev
import { connect } from "node:tls";
import { deploymentOrigin } from "./deployment-checks.ts";
import {
  certificateProblem,
  daysLeft,
  WARNING_DAYS,
} from "./monitor/certificate.ts";

const TIMEOUT_MS = 15_000;

const origin = deploymentOrigin(process.argv[2] ?? "");
if (origin?.startsWith("https://") !== true) {
  console.error(
    "Usage: node scripts/check-certificate.ts https://gwep-cst.<subdomain>.workers.dev",
  );
  process.exit(2);
}
const host = new URL(origin).hostname;

/**
 * The certificate's expiry date. Validation stays on: an untrusted or
 * expired certificate fails the connection, and Node's error says why.
 */
function certificateExpiry(): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect({
      host,
      port: 443,
      servername: host,
      timeout: TIMEOUT_MS,
    });
    socket.once("secureConnect", () => {
      resolve(socket.getPeerCertificate().valid_to);
      socket.end();
    });
    socket.once("timeout", () => {
      socket.destroy();
      reject(
        new Error(
          `no answer from ${host} within ${String(TIMEOUT_MS / 1000)} s`,
        ),
      );
    });
    socket.once("error", reject);
  });
}

try {
  const validTo = await certificateExpiry();
  const now = new Date();
  const problem = certificateProblem(validTo, now);
  if (problem !== undefined) {
    console.error(`check-certificate: ${host}: ${problem}.`);
    process.exit(1);
  }
  console.log(
    `check-certificate: ${host}: trusted, ${String(daysLeft(new Date(validTo), now))} days left (warning at ${String(WARNING_DAYS)}).`,
  );
} catch (error) {
  console.error(
    `check-certificate: ${host}: could not check the certificate: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}
