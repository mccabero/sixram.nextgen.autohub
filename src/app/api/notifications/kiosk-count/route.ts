import { legacyJson } from "@/server/api/legacy-json";
import { authorizeApiRequest } from "@/server/auth/guard";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const authorization = await authorizeApiRequest(request);
  if (!authorization.authorized) return authorization.response;

  const firstStatus = await prisma.jobStatus.findFirst({
    orderBy: { Id: "asc" },
    select: { Id: true },
  });

  if (!firstStatus) return legacyJson({ count: 0, items: [] });

  const rows = await prisma.estimate.findMany({
    where: {
      Summary: "Walk-in via kiosk",
      JobStatusId: firstStatus.Id,
    },
    orderBy: { CreatedDateTime: "desc" },
    take: 20,
    select: {
      Id: true,
      ReferenceNo: true,
      CreatedDateTime: true,
      Customer: { select: { FirstName: true, LastName: true } },
      Vehicle: { select: { PlateNo: true, VehicleModel: { select: { Name: true } } } },
    },
  });

  const items = rows.map((row) => ({
    id: row.Id,
    referenceNo: row.ReferenceNo,
    createdDateTime: row.CreatedDateTime,
    customerName: `${row.Customer?.FirstName ?? ""} ${row.Customer?.LastName ?? ""}`.trim(),
    plate: row.Vehicle?.PlateNo ?? "",
    vehicleModel: row.Vehicle?.VehicleModel?.Name ?? "",
  }));

  return legacyJson({ count: items.length, items });
}
