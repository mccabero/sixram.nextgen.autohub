import { legacyJson } from "@/server/api/legacy-json";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

const SIZE_SUFFIX: Record<string, string> = {
  S: "SM", M: "MD", L: "LG", XL: "XL", XXL: "XXL",
};
const ALL_SIZE_SUFFIXES = ["-SM", "-MD", "-LG", "-XL", "-XXL"];

function matchesSize(code: string, sizeCategory: string): boolean {
  const suffix = SIZE_SUFFIX[sizeCategory];
  if (!suffix) return true;
  const upper = code.toUpperCase();
  if (upper.includes("-MO")) return false;
  if (!ALL_SIZE_SUFFIXES.some((s) => upper.endsWith(s))) return true; // e.g. ATBR
  return upper.endsWith(`-${suffix}`);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const vehicleId = searchParams.get("vehicleId");

  let sizeCategory: string | null = null;
  if (vehicleId) {
    const vehicle = await prisma.vehicle.findUnique({
      where: { Id: Number(vehicleId) },
      select: { VehicleModel: { select: { SizeCategory: true } } },
    });
    sizeCategory = vehicle?.VehicleModel?.SizeCategory ?? null;
  }

  const rows = await prisma.service.findMany({
    orderBy: { Id: "asc" },
    select: {
      Id: true,
      Name: true,
      Code: true,
      Description: true,
      StandardRate: true,
      StandardHours: true,
      ServiceGroup: { select: { Id: true, Name: true } },
    },
  });

  const mapped = rows.map((row) => ({
    id: row.Id,
    name: row.Name,
    code: row.Code,
    description: row.Description,
    standardRate: row.StandardRate,
    standardHours: row.StandardHours,
    serviceGroup: row.ServiceGroup
      ? { id: row.ServiceGroup.Id, name: row.ServiceGroup.Name }
      : null,
  }));

  if (!sizeCategory) return legacyJson(mapped);

  return legacyJson(mapped.filter((svc) => matchesSize(svc.code, sizeCategory!)));
}
