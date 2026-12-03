import { readJsonRecord } from "@/server/api/body";
import { badRequest } from "@/server/api/errors";
import { legacyJson } from "@/server/api/legacy-json";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

type ServiceLine = { serviceId: number; name: string; rate: number };

function readInt(body: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const v = Number(body[key]);
    if (Number.isInteger(v) && v > 0) return v;
  }
  return 0;
}

function readServiceLines(body: Record<string, unknown>): ServiceLine[] {
  const raw = body["services"] ?? body["Services"];
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const obj = item as Record<string, unknown>;
    const serviceId = Number(obj["serviceId"] ?? obj["id"]);
    const name = String(obj["name"] ?? "");
    const rate = Number(obj["rate"] ?? obj["standardRate"] ?? 0);
    if (!Number.isInteger(serviceId) || serviceId <= 0) return [];
    return [{ serviceId, name, rate }];
  });
}

async function getNextAvailmentReferenceNo(): Promise<string> {
  const last = await prisma.estimate.findFirst({
    where: { ReferenceNo: { not: "" } },
    orderBy: { Id: "desc" },
    select: { ReferenceNo: true },
  });

  const latestRef = last?.ReferenceNo ?? "";
  if (!latestRef) return "AVL0000001";

  const match = /^([A-Za-z]*)(\d+)$/.exec(latestRef);
  if (!match) return "AVL0000001";

  const [, prefix, numericPart] = match;
  const next = Number(numericPart) + 1;
  return `${prefix}${String(next).padStart(numericPart.length, "0")}`;
}

export async function POST(request: Request) {
  const body = await readJsonRecord(request);

  if (!body) return badRequest("Request body is required.");

  const customerId = readInt(body, "customerId");
  const vehicleId = readInt(body, "vehicleId");
  const services = readServiceLines(body);

  if (!customerId) return badRequest("customerId is required.");
  if (!vehicleId) return badRequest("vehicleId is required.");
  if (services.length === 0) return badRequest("At least one service is required.");

  try {
    const firstStatus = await prisma.jobStatus.findFirst({
      orderBy: { Id: "asc" },
      select: { Id: true },
    });
    const jobStatusId = firstStatus?.Id ?? 1;

    const referenceNo = await getNextAvailmentReferenceNo();
    const now = new Date();
    const subTotal = services.reduce((sum, s) => sum + s.rate, 0);

    const availment = await prisma.$transaction(async (tx) => {
      const row = await tx.estimate.create({
        data: {
          IsChangan: false,
          IsPackage: false,
          IsCustomerApproved: false,
          InspectionId: null,
          ReferenceNo: referenceNo,
          TransactionDate: now,
          EstimatedDays: 0,
          JobStatusId: jobStatusId,
          CustomerId: customerId,
          VehicleId: vehicleId,
          AdvisorUserId: null,
          ServiceGroupId: null,
          Summary: "Walk-in via kiosk",
          SubTotal: subTotal,
          VAT12: 0,
          LaborDiscount: 0,
          ProductDiscount: 0,
          AdditionalDiscount: 0,
          TotalAmount: subTotal,
          CreatedById: 1,
          CreatedDateTime: now,
          UpdatedById: 1,
          UpdatedDateTime: now,
        },
        select: { Id: true, ReferenceNo: true },
      });

      await tx.estimateService.createMany({
        data: services.map((s) => ({
          IsPackage: false,
          IsRequired: true,
          IsAdditional: false,
          PackageId: null,
          EstimateId: row.Id,
          ServiceId: s.serviceId,
          Rate: s.rate,
          Hours: 1,
          Amount: s.rate,
          CreatedById: 1,
          CreatedDateTime: now,
          UpdatedById: 1,
          UpdatedDateTime: now,
        })),
      });

      return row;
    });

    return legacyJson(
      { availmentId: availment.Id, referenceNo: availment.ReferenceNo },
      { status: 201 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[kiosk/submit]", err);
    return legacyJson({ error: message }, { status: 500 });
  }
}
