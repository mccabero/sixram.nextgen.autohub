import { legacyJson } from "@/server/api/legacy-json";
import { prisma } from "@/server/db/prisma";

export const runtime = "nodejs";

export async function GET() {
  const makes = await prisma.vehicleMake.findMany({
    orderBy: { Name: "asc" },
    select: {
      Id: true,
      Name: true,
      VehicleModelsAsVehicleMake: {
        orderBy: { Name: "asc" },
        select: { Id: true, Name: true },
      },
    },
  });

  return legacyJson(
    makes.map((make) => ({
      id: make.Id,
      name: make.Name,
      models: make.VehicleModelsAsVehicleMake.map((m) => ({ id: m.Id, name: m.Name })),
    })),
  );
}
