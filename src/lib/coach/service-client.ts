import { createServiceClient } from "@/lib/supabase/service";

/** Use only after the route authenticates the owner with its session client. */
export const createCoachServiceClient = createServiceClient;
