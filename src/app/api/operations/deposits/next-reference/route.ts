import { serverError } from "@/server/api/errors";
import { legacyJson } from "@/server/api/legacy-json";
import { authorizeApiRequest } from "@/server/auth/guard";
import { getNextDepositReferenceNo } from "@/server/operations/deposits";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const authorization = await authorizeApiRequest(request);

  if (!authorization.authorized) {
    return authorization.response;
  }

  try {
    return legacyJson(await getNextDepositReferenceNo());
  } catch (error) {
    console.error("[deposits/next-reference] GET error:", error);
    return serverError();
  }
}
