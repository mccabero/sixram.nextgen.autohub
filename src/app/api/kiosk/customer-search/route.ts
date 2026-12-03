import { legacyJson } from "@/server/api/legacy-json";
import { getQueryParam } from "@/server/api/params";
import { badRequest } from "@/server/api/errors";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const q = getQueryParam(request, "q")?.trim();

  if (!q || q.length < 2) {
    return badRequest("Search term must be at least 2 characters.");
  }

  const customers = await prisma.customer.findMany({
    where: {
      IsActive: true,
      OR: [
        { FirstName: { contains: q, mode: "insensitive" } },
        { LastName:  { contains: q, mode: "insensitive" } },
        { MobileNumber: { contains: q } },
      ],
    },
    select: {
      Id: true,
      FirstName: true,
      LastName: true,
      MobileNumber: true,
      VehiclesAsCustomer: {
        select: { Id: true, PlateNo: true, YearModel: true },
        orderBy: { Id: "desc" },
        take: 5,
      },
    },
    orderBy: { FirstName: "asc" },
    take: 8,
  });

  return legacyJson(
    customers.map(c => ({
      id: c.Id,
      firstName: c.FirstName,
      lastName: c.LastName,
      mobileNumber: c.MobileNumber,
      vehicles: c.VehiclesAsCustomer.map(v => ({
        id: v.Id,
        plateNo: v.PlateNo,
        year: v.YearModel,
      })),
    }))
  );
}
