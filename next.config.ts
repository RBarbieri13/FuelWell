import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { verifiedBuildSha } from "./tools/release/build-provenance.mjs";

export default function nextConfig(phase: string): NextConfig {
  return {
    // Next inlines this literal into the artifact. Leave local, unbound
    // builds empty so the public endpoint cannot claim a candidate identity.
    env: {
      FUELWELL_COMPILED_GIT_SHA: phase === PHASE_PRODUCTION_BUILD
        ? verifiedBuildSha(process.cwd(), process.env)
        : "",
    },
    ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
    devIndicators: false,
    allowedDevOrigins: ["127.0.0.1"],
  };
}
