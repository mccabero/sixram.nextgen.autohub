import { readJsonRecord } from "@/server/api/body";
import { badRequest, legacyError } from "@/server/api/errors";
import { legacyJson } from "@/server/api/legacy-json";
import { authorizeApiRequest } from "@/server/auth/guard";
import {
  createInspection,
  listInspections,
  OperationServiceError,
} from "@/server/operations/inspections";
import { operationErrorResponse } from "@/server/operations/route-helpers";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const authorization = await authorizeApiRequest(request);

  if (!authorization.authorized) {
    return authorization.response;
  }

  return legacyJson(await listInspections());
}

export async function POST(request: Request) {
  const authorization = await authorizeApiRequest(request);

  if (!authorization.authorized) {
    return authorization.response;
  }

  const body = await readJsonRecord(request);

  if (!body) {
    return badRequest("Request is required.");
  }

  try {
    return legacyJson(
      await createInspection(body, authorization.user.userId),
      { status: 201 },
    );
  } catch (error) {
    if (!(error instanceof OperationServiceError) && process.env.NODE_ENV !== 'production') {
      console.error('[POST /api/operations/inspections]', error);
      const msg = error instanceof Error ? error.message : String(error);
      return legacyError(msg, 500);
    }
    return operationErrorResponse(error);
  }
}
