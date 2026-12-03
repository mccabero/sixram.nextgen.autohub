import { legacyJson } from "@/server/api/legacy-json";
import { getQueryParam } from "@/server/api/params";
import { badRequest } from "@/server/api/errors";
import { getVehicleByPlate } from "@/server/vehicles/service";

export const runtime = "nodejs";

/** Generate plate format candidates to handle spaces (e.g. "NFF2536" ↔ "NFF 2536"). */
function plateCandidates(plate: string): string[] {
  const upper = plate.toUpperCase().trim();
  const stripped = upper.replace(/\s+/g, "");
  const candidates = new Set([upper, stripped]);
  // PH plate: leading letters + digits (e.g. ABC1234 → ABC 1234)
  const m = stripped.match(/^([A-Z]+)(\d+[A-Z]*)$/);
  if (m) candidates.add(`${m[1]} ${m[2]}`);
  return [...candidates];
}

export async function GET(request: Request) {
  const plate = getQueryParam(request, "plate")?.trim();

  if (!plate) {
    return badRequest("plate is required");
  }

  let vehicle: Awaited<ReturnType<typeof getVehicleByPlate>> = null;
  for (const candidate of plateCandidates(plate)) {
    vehicle = await getVehicleByPlate(candidate);
    if (vehicle) break;
  }

  if (!vehicle) {
    return legacyJson({ found: false });
  }

  return legacyJson({
    found: true,
    vehicle: {
      id: vehicle.id,
      plateNo: vehicle.plateNo,
      year: vehicle.year,
      vehicle: vehicle.vehicle,
      vehicleModelId: vehicle.vehicleModelId,
    },
    customer: {
      id: vehicle.customer.id,
      firstName: vehicle.customer.firstName,
      lastName: vehicle.customer.lastName,
      mobileNumber: vehicle.customer.mobileNumber,
      email: vehicle.customer.email,
    },
  });
}
