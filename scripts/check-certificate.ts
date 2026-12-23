// Checks the HTTPS certificate of a deployed copy of the site (README,
// "Site monitoring"). Fails when it is not trusted or expires within
// WARNING_DAYS days.
// Usage: node scripts/check-certificate.ts https://gwep-cst.<subdomain>.workers.dev
import { connect } from "node:tls";
import { deploymentOrigin } from "./deployment-checks.ts";
import {
  certificateProblem,
  daysLeft,
  type PeerCertificate,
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

function peerCertificate(): Promise<PeerCertificate> {
  return new Promise((resolve, reject) => {
    const socket = connect({
      host,
      port: 443,
      servername: host,
      rejectUnauthorized: true,
      timeout: TIMEOUT_MS,
    });
    socket.once("secureConnect", () => {
      const certificate = socket.getPeerCertificate();
      resolve({
        validTo: certificate.valid_to,
        authorized: socket.authorized,
        // Node sets authorizationError only when the certificate was refused.
        ...(socket.authorized
          ? {}
          : { authorizationError: String(socket.authorizationError) }),
      });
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
    socket.once("error", (error) => {
      const authorizationError =
        error instanceof Error ? error.message : String(error);
      resolve({
        validTo: "",
        authorized: false,
        authorizationError,
      });
    });
  });
}

try {
  const certificate = await peerCertificate();
  const now = new Date();
  const problem = certificateProblem(certificate, now);
  if (problem !== undefined) {
    console.error(`check-certificate: ${host}: ${problem}.`);
    process.exit(1);
  }
  console.log(
    `check-certificate: ${host}: trusted, ${String(daysLeft(new Date(certificate.validTo), now))} days left (warning at ${String(WARNING_DAYS)}).`,
  );
} catch (error) {
  console.error(
    `check-certificate: ${host}: could not check the certificate: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}
