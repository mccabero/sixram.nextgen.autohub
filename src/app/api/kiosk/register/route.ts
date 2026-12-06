import { readJsonRecord } from "@/server/api/body";
import { badRequest, serverError } from "@/server/api/errors";
import { legacyJson } from "@/server/api/legacy-json";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

function readStr(body: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const v = body[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

function readInt(body: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const v = Number(body[key]);
    if (Number.isInteger(v) && v >= 0) return v;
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

  if (!body) {
    return badRequest("Request body is required.");
  }

  const firstName = readStr(body, "firstName");
  const lastName = readStr(body, "lastName");
  const mobileNumber = readStr(body, "mobileNumber", "mobile");
  const plateNo = readStr(body, "plateNo", "plateNumber", "plate");

  if (!firstName) return badRequest("firstName is required.");
  if (!lastName) return badRequest("lastName is required.");
  if (!mobileNumber) return badRequest("mobileNumber is required.");
  if (!plateNo) return badRequest("plateNo is required.");

  const vehicleModelId = readInt(body, "vehicleModelId");
  const yearModel = readInt(body, "yearModel", "year");
  const kioskUserId = Number(process.env.KIOSK_SYSTEM_USER_ID ?? 1)

  try {
    const now = new Date();

    // Reject if plate is already registered
    const existingPlate = await prisma.vehicle.findFirst({
      where: { PlateNo: { equals: plateNo, mode: "insensitive" } },
      select: { Id: true },
    });
    if (existingPlate) {
      return badRequest("This plate number is already registered. Please go back and search for it.");
    }

    // Reuse existing customer if first + last name match (case-insensitive)
    const existingCustomer = await prisma.customer.findFirst({
      where: {
        FirstName: { equals: firstName, mode: "insensitive" },
        LastName:  { equals: lastName,  mode: "insensitive" },
      },
      orderBy: { Id: "asc" },
      select: { Id: true },
    });

    let customerId: number;
    if (existingCustomer) {
      customerId = existingCustomer.Id;
    } else {
      const created = await prisma.customer.create({
        data: {
          FirstName: firstName,
          LastName: lastName,
          MobileNumber: mobileNumber,
          Email: readStr(body, "email") ?? null,
          HomeAddress: readStr(body, "address", "homeAddress") ?? null,
          IsChangan: false,
          IsActive: true,
          Gender: 0,
          LaborDiscountRate: 0,
          ProductDiscountRate: 0,
          IsVATExempt: false,
          IsAllowWithholidingTax: false,
          CreatedById: kioskUserId,
          CreatedDateTime: now,
          UpdatedById: kioskUserId,
          UpdatedDateTime: now,
        },
        select: { Id: true },
      });
      customerId = created.Id;
      await prisma.customer.update({
        where: { Id: customerId },
        data: { CustomerCode: `CUST-${String(customerId).padStart(3, "0")}` },
      });
    }

    const defaultParamId = await getDefaultParameterId();
    const resolvedModelId =
      vehicleModelId > 0
        ? vehicleModelId
        : (
            await prisma.vehicleModel.findFirst({
              orderBy: { Id: "asc" },
              select: { Id: true },
            })
          )?.Id ?? 1;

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

    return legacyJson(
      { customerId, vehicleId: vehicle.Id },
      { status: 201 },
    );
  } catch {
    return serverError("Failed to register customer.");
  }
}
