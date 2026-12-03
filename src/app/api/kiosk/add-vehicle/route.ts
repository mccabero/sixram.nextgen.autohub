import { readJsonRecord } from "@/server/api/body";
import { badRequest, serverError } from "@/server/api/errors";
import { legacyJson } from "@/server/api/legacy-json";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

function readInt(body: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const v = Number(body[key]);
    if (Number.isInteger(v) && v > 0) return v;
  }
  return 0;
}

async function getDefaultParameterId() {
  const p = await prisma.parameter.findFirst({
    orderBy: { Id: "asc" },
    select: { Id: true },
  });
  return p?.Id ?? 1;
}

export async function POST(request: Request) {
  const body = await readJsonRecord(request);
  if (!body) return badRequest("Request body is required.");

  const customerId = readInt(body, "customerId");
  const plateNo = typeof body.plateNo === "string" ? body.plateNo.trim() : null;

  if (!customerId) return badRequest("customerId is required.");
  if (!plateNo)    return badRequest("plateNo is required.");

  const customer = await prisma.customer.findUnique({
    where: { Id: customerId },
    select: { Id: true },
  });
  if (!customer) return badRequest("Customer not found.");

  const existingPlate = await prisma.vehicle.findFirst({
    where: { PlateNo: { equals: plateNo, mode: "insensitive" } },
    select: { Id: true },
  });
  if (existingPlate) return badRequest("This plate number is already registered. Please go back and search for it.");

  try {
    const now = new Date();
    const defaultParamId = await getDefaultParameterId();
    const vehicleModelId = readInt(body, "vehicleModelId");
    const yearModel = readInt(body, "yearModel", "year");

    const resolvedModelId = vehicleModelId > 0
      ? vehicleModelId
      : ((await prisma.vehicleModel.findFirst({ orderBy: { Id: "asc" }, select: { Id: true } }))?.Id ?? 1);

    const vehicle = await prisma.vehicle.create({
      data: {
        PlateNo: plateNo,
        CustomerId: customerId,
        VehicleModelId: resolvedModelId,
        YearModel: yearModel,
        IsChangan: false,
        OdometerParameterId: defaultParamId,
        EngineSizeParameterId: defaultParamId,
        EngineTypeParameterId: defaultParamId,
        CreatedById: 1,
        CreatedDateTime: now,
        UpdatedById: 1,
        UpdatedDateTime: now,
      },
      select: { Id: true },
    });

    return legacyJson({ vehicleId: vehicle.Id }, { status: 201 });
  } catch {
    return serverError("Failed to add vehicle.");
  }
}
