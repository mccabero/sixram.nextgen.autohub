import { readJsonRecord } from "@/server/api/body";
import { badRequest } from "@/server/api/errors";
import { legacyJson } from "@/server/api/legacy-json";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

type ServiceLine = { serviceId: number; name: string; rate: number };
type PackageLine = { packageId: number; name: string; amount: number };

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

function readPackageLines(body: Record<string, unknown>): PackageLine[] {
  const raw = body["packages"] ?? body["Packages"];
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const obj = item as Record<string, unknown>;
    const packageId = Number(obj["packageId"] ?? obj["id"]);
    const name = String(obj["name"] ?? "");
    const amount = Number(obj["amount"] ?? obj["totalAmount"] ?? 0);
    if (!Number.isInteger(packageId) || packageId <= 0) return [];
    return [{ packageId, name, amount }];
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
  const packageLines = readPackageLines(body);

  if (!customerId) return badRequest("customerId is required.");
  if (!vehicleId) return badRequest("vehicleId is required.");
  if (services.length === 0 && packageLines.length === 0)
    return badRequest("At least one service or package is required.");

  const kioskUserId = Number(process.env.KIOSK_SYSTEM_USER_ID ?? 1)

  // Expand packages into their service lines
  type ExpandedPkgService = {
    packageId: number;
    serviceId: number;
    rate: number;
    hours: number;
    amount: number;
  };
  let expandedPackageServices: ExpandedPkgService[] = [];
  if (packageLines.length > 0) {
    const packageIds = packageLines.map((p) => p.packageId);
    const pkgServices = await prisma.packageService.findMany({
      where: { PackageId: { in: packageIds } },
      select: {
        PackageId: true,
        ServiceId: true,
        Rate: true,
        Hours: true,
        Amount: true,
      },
    });
    expandedPackageServices = pkgServices.map((ps) => ({
      packageId: ps.PackageId,
      serviceId: ps.ServiceId,
      rate: Number(ps.Rate ?? 0),
      hours: Number(ps.Hours ?? 1),
      amount: Number(ps.Amount ?? 0),
    }));
  }

  try {
    const firstStatus = await prisma.jobStatus.findFirst({
      orderBy: { Id: "asc" },
      select: { Id: true },
    });
    const jobStatusId = firstStatus?.Id ?? 1;

    const referenceNo = await getNextAvailmentReferenceNo();
    const now = new Date();
    const availmentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const servicesSubTotal = services.reduce((sum, s) => sum + s.rate, 0);
    const packagesSubTotal = packageLines.reduce((sum, p) => sum + p.amount, 0);
    const subTotal = servicesSubTotal + packagesSubTotal;
    const hasPackages = packageLines.length > 0;

    const availment = await prisma.$transaction(async (tx) => {
      const row = await tx.estimate.create({
        data: {
          IsChangan: false,
          IsPackage: hasPackages,
          IsCustomerApproved: false,
          InspectionId: null,
          ReferenceNo: referenceNo,
          TransactionDate: now,
          AvailmentTime: availmentTime,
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
          AdditionalDiscount: 0,
          TotalAmount: subTotal,
          CreatedById: kioskUserId,
          CreatedDateTime: now,
          UpdatedById: kioskUserId,
          UpdatedDateTime: now,
        },
        select: { Id: true, ReferenceNo: true },
      });

      // Individual services
      if (services.length > 0) {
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
            CreatedById: kioskUserId,
            CreatedDateTime: now,
            UpdatedById: kioskUserId,
            UpdatedDateTime: now,
          })),
        });
      }

      // Package service lines
      if (expandedPackageServices.length > 0) {
        await tx.estimateService.createMany({
          data: expandedPackageServices.map((ps) => ({
            IsPackage: true,
            IsRequired: true,
            IsAdditional: false,
            PackageId: ps.packageId,
            EstimateId: row.Id,
            ServiceId: ps.serviceId,
            Rate: ps.rate,
            Hours: ps.hours,
            Amount: ps.amount,
            CreatedById: kioskUserId,
            CreatedDateTime: now,
            UpdatedById: kioskUserId,
            UpdatedDateTime: now,
          })),
        });
      }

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
