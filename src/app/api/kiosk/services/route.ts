import { legacyJson } from "@/server/api/legacy-json";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

export async function GET() {
  const rows = await prisma.service.findMany({
    orderBy: { Id: "asc" },
    select: {
      Id: true,
      Name: true,
      Code: true,
      StandardRate: true,
      StandardHours: true,
      ServiceGroup: { select: { Id: true, Name: true } },
    },
  });

  return legacyJson(
    rows.map((row) => ({
      id: row.Id,
      name: row.Name,
      code: row.Code,
      standardRate: row.StandardRate,
      standardHours: row.StandardHours,
      serviceGroup: row.ServiceGroup
        ? { id: row.ServiceGroup.Id, name: row.ServiceGroup.Name }
        : null,
    })),
  );
}
