import type { JsonRecord } from "@/server/api/body";
import { prisma } from "@/server/db/prisma";
import { OperationServiceError } from "@/server/operations/inspections";

const defaultJobOrderReference = "JO0000001";

const jobOrderListSelect = {
  Id: true,
  EstimateId: true,
  InvoiceId: true,
  CustomerId: true,
  VehicleId: true,
  IsChangan: true,
  IsPackage: true,
  ReferenceNo: true,
  TransactionDate: true,
  CreatedDateTime: true,
  Customer: {
    select: {
      FirstName: true,
      LastName: true,
    },
  },
  Vehicle: {
    select: {
      PlateNo: true,
      VehicleModel: {
        select: {
          Name: true,
          VehicleMake: {
            select: {
              Name: true,
            },
          },
        },
      },
    },
  },
  JobStatus: {
    select: {
      Name: true,
    },
  },
} as const;

const userSummarySelect = {
  Id: true,
  Firstname: true,
  LastName: true,
  Role: {
    select: {
      Name: true,
    },
  },
} as const;

const jobOrderDetailSelect = {
  Id: true,
  IsChangan: true,
  IsPackage: true,
  IsPaid: true,
  EstimateId: true,
  ReferenceNo: true,
  TransactionDate: true,
  AvailmentTime: true,
  JobStatusId: true,
  CustomerId: true,
  VehicleId: true,
  AdvisorUserId: true,
  EstimatorUserId: true,
  ApproverUserId: true,
  ServiceGroupId: true,
  Odometer: true,
  NextOdometerReminder: true,
  InvoiceId: true,
  CustomerPO: true,
  Summary: true,
  SubTotal: true,
  VAT12: true,
  LaborDiscount: true,
  AdditionalDiscount: true,
  TotalAmount: true,
  CreatedById: true,
  CreatedDateTime: true,
  UpdatedById: true,
  UpdatedDateTime: true,
  JobStatus: {
    select: {
      Id: true,
      Name: true,
      Description: true,
    },
  },
  ServiceGroup: {
    select: {
      Id: true,
      Name: true,
      Description: true,
    },
  },
  Vehicle: {
    select: {
      Id: true,
      PlateNo: true,
      VehicleModelId: true,
      VehicleModel: {
        select: {
          Id: true,
          Name: true,
          Description: true,
          VehicleMake: {
            select: {
              Id: true,
              Name: true,
              Description: true,
            },
          },
        },
      },
    },
  },
  Customer: {
    select: {
      Id: true,
      FirstName: true,
      LastName: true,
      CompanyName: true,
    },
  },
  AdvisorUser: {
    select: userSummarySelect,
  },
  EstimatorUser: {
    select: userSummarySelect,
  },
  ApproverUser: {
    select: userSummarySelect,
  },
} as const;

export async function listJobOrders() {
  const rows = await prisma.jobOrder.findMany({
    orderBy: { Id: "asc" },
    select: jobOrderListSelect,
  });

  return rows.map((row) => ({
    id: row.Id,
    estimateId: row.EstimateId,
    invoiceId: row.InvoiceId,
    customerId: row.CustomerId,
    vehicleId: row.VehicleId,
    isChangan: row.IsChangan,
    referenceNo: row.ReferenceNo ?? "",
    transactionDate: row.TransactionDate,
    createdDate: row.CreatedDateTime,
    customerName: customerName(row.Customer),
    vehicle: vehicleName(row.Vehicle),
    plateNo: row.Vehicle?.PlateNo ?? "",
    jobStatus: row.JobStatus?.Name ?? "",
    isPackage: row.IsPackage,
  }));
}

export async function listJobOrderSummary() {
  const rows = await prisma.jobOrder.findMany({
    orderBy: { Id: "desc" },
    select: jobOrderListSelect,
  });
  const jobOrderIds = rows.map((row) => row.Id);

  const [packageLinks, serviceLinks] = await Promise.all([
    prisma.jobOrderPackage.findMany({
      where: { JobOrderId: { in: jobOrderIds } },
      select: { JobOrderId: true, PackageId: true },
    }),
    prisma.jobOrderService.findMany({
      where: { JobOrderId: { in: jobOrderIds } },
      select: {
        JobOrderId: true,
        ServiceId: true,
        PackageId: true,
        Service: {
          select: {
            Name: true,
          },
        },
      },
    }),
  ]);

  const packageIdsByJobOrder = new Map<number, number[]>();
  for (const link of packageLinks) {
    pushUnique(packageIdsByJobOrder, link.JobOrderId, link.PackageId);
  }
  for (const link of serviceLinks) {
    if (link.PackageId) {
      pushUnique(packageIdsByJobOrder, link.JobOrderId, link.PackageId);
    }
  }

  const serviceIdsByJobOrder = new Map<number, number[]>();
  const serviceNamesByJobOrder = new Map<number, string[]>();
  for (const link of serviceLinks) {
    pushUnique(serviceIdsByJobOrder, link.JobOrderId, link.ServiceId);
    const serviceName = link.Service?.Name?.trim();
    if (serviceName) {
      pushUnique(serviceNamesByJobOrder, link.JobOrderId, serviceName);
    }
  }

  const allPackageIds = distinct(
    [...packageIdsByJobOrder.values()].flat().filter((id) => id > 0),
  );
  const [packageSummaries, packageServiceLinks] = await Promise.all([
    allPackageIds.length === 0
      ? []
      : prisma.package.findMany({
          where: { Id: { in: allPackageIds } },
          select: {
            Id: true,
            Name: true,
            Code: true,
            Summary: true,
          },
        }),
    allPackageIds.length === 0
      ? []
      : prisma.packageService.findMany({
          where: { PackageId: { in: allPackageIds } },
          select: {
            PackageId: true,
            Service: {
              select: {
                Name: true,
              },
            },
          },
        }),
  ]);
  const packageNamesById = new Map(
    packageSummaries.map((item) => [item.Id, item.Name ?? ""]),
  );
  const packageSearchTextsById = new Map(
    packageSummaries.map((item) => [
      item.Id,
      [item.Name, item.Code, item.Summary]
        .map((value) => value?.trim())
        .filter(Boolean)
        .join(" "),
    ]),
  );
  const serviceNamesByPackageId = new Map<number, string[]>();
  for (const link of packageServiceLinks) {
    const serviceName = link.Service?.Name?.trim();
    if (serviceName) {
      pushUnique(serviceNamesByPackageId, link.PackageId, serviceName);
    }
  }

  return rows.map((row) => {
    const packageIds = packageIdsByJobOrder.get(row.Id) ?? [];

    return {
      id: row.Id,
      estimateId: row.EstimateId,
      invoiceId: row.InvoiceId,
      customerId: row.CustomerId,
      vehicleId: row.VehicleId,
      isChangan: row.IsChangan,
      referenceNo: row.ReferenceNo ?? "",
      transactionDate: row.TransactionDate,
      createdDate: row.CreatedDateTime,
      customer: customerName(row.Customer),
      vehicle: vehicleName(row.Vehicle),
      plateNo: row.Vehicle?.PlateNo ?? "",
      isPackage: row.IsPackage,
      status: row.JobStatus?.Name ?? "",
      packageIds,
      packageNames: packageIds
        .map((packageId) => packageNamesById.get(packageId) ?? "")
        .filter(Boolean),
      packageSearchTexts: packageIds
        .map((packageId) => packageSearchTextsById.get(packageId) ?? "")
        .filter(Boolean),
      packageServiceNames: distinct(
        packageIds.flatMap(
          (packageId) => serviceNamesByPackageId.get(packageId) ?? [],
        ),
      ),
      serviceIds: serviceIdsByJobOrder.get(row.Id) ?? [],
      serviceNames: serviceNamesByJobOrder.get(row.Id) ?? [],
    };
  });
}

export async function getNextJobOrderReferenceNo() {
  const latestRef = await prisma.jobOrder.findFirst({
    where: {
      ReferenceNo: {
        not: "",
      },
    },
    orderBy: { Id: "desc" },
    select: { ReferenceNo: true },
  });

  return {
    referenceNo: nextReferenceValue(latestRef?.ReferenceNo ?? ""),
  };
}

export async function listJobOrdersByService(serviceId: number) {
  const links = await prisma.jobOrderService.findMany({
    where: { ServiceId: serviceId },
    distinct: ["JobOrderId"],
    select: { JobOrderId: true },
  });
  const jobOrderIds = links.map((link) => link.JobOrderId);

  if (jobOrderIds.length === 0) return [];

  return listJobOrderLookup(jobOrderIds);
}

export async function listJobOrdersByProduct(_productId: number) {
  return [];
}

export async function getJobOrder(id: number) {
  const row = await prisma.jobOrder.findUnique({
    where: { Id: id },
    select: jobOrderDetailSelect,
  });

  if (!row) return null;

  const [jobOrderServices, jobOrderPackages, jobOrderTechs] =
    await Promise.all([
      getJobOrderServices(id),
      getJobOrderPackages(id),
      getJobOrderTechnicians(id),
    ]);

  const [services, packages, technicians] =
    row.EstimateId != null && row.EstimateId > 0
      ? await Promise.all([
          jobOrderServices.length > 0
            ? jobOrderServices
            : getEstimateServices(row.EstimateId, id),
          jobOrderPackages.length > 0
            ? jobOrderPackages
            : getEstimatePackages(row.EstimateId),
          jobOrderTechs.length > 0
            ? jobOrderTechs
            : getEstimateTechnicians(row.EstimateId),
        ])
      : [jobOrderServices, jobOrderPackages, jobOrderTechs];

  return {
    id: row.Id,
    isChangan: row.IsChangan,
    isPackage: row.IsPackage,
    isPaid: row.IsPaid,
    estimateId: row.EstimateId,
    referenceNo: row.ReferenceNo,
    transactionDate: row.TransactionDate,
    availmentTime: row.AvailmentTime,
    jobStatusId: row.JobStatusId,
    customerId: row.CustomerId,
    vehicleId: row.VehicleId,
    advisorUserId: row.AdvisorUserId,
    estimatorUserId: row.EstimatorUserId,
    approverUserId: row.ApproverUserId,
    serviceGroupId: row.ServiceGroupId,
    odometer: row.Odometer,
    nextOdometerReminder: row.NextOdometerReminder,
    invoiceId: row.InvoiceId,
    customerPO: row.CustomerPO,
    summary: row.Summary,
    subTotal: row.SubTotal,
    vat12: row.VAT12,
    laborDiscount: row.LaborDiscount,
    additionalDiscount: row.AdditionalDiscount,
    totalAmount: row.TotalAmount,
    createdById: row.CreatedById,
    createdDateTime: row.CreatedDateTime,
    updatedById: row.UpdatedById,
    updatedDateTime: row.UpdatedDateTime,
    jobStatus: row.JobStatus
      ? {
          id: row.JobStatus.Id,
          name: row.JobStatus.Name ?? "",
          description: row.JobStatus.Description ?? "",
        }
      : null,
    serviceGroup: row.ServiceGroup
      ? {
          id: row.ServiceGroup.Id,
          name: row.ServiceGroup.Name ?? "",
          description: row.ServiceGroup.Description ?? "",
        }
      : null,
    vehicle: row.Vehicle
      ? {
          id: row.Vehicle.Id,
          plateNo: row.Vehicle.PlateNo ?? "",
          vehicleModelId: row.Vehicle.VehicleModelId,
          vehicleModel: row.Vehicle.VehicleModel
            ? {
                id: row.Vehicle.VehicleModel.Id,
                name: row.Vehicle.VehicleModel.Name ?? "",
                description: row.Vehicle.VehicleModel.Description ?? "",
                vehicleMake: row.Vehicle.VehicleModel.VehicleMake
                  ? {
                      id: row.Vehicle.VehicleModel.VehicleMake.Id,
                      name: row.Vehicle.VehicleModel.VehicleMake.Name ?? "",
                      description:
                        row.Vehicle.VehicleModel.VehicleMake.Description ?? "",
                    }
                  : null,
              }
            : null,
        }
      : null,
    customer: row.Customer
      ? {
          id: row.Customer.Id,
          firstName: row.Customer.FirstName ?? "",
          lastName: row.Customer.LastName ?? "",
          companyName: row.Customer.CompanyName ?? "",
        }
      : null,
    advisorUser: mapUser(row.AdvisorUser),
    estimatorUser: mapUser(row.EstimatorUser),
    approverUser: mapUser(row.ApproverUser),
    technicians,
    packages,
    services,
  };
}

export async function createJobOrder(body: JsonRecord, actorUserId: number) {
  const estimateId = readInteger(body, "estimateId", "EstimateId") ?? 0;

  if (estimateId > 0) {
    const existingJobOrder = await prisma.jobOrder.findFirst({
      where: { EstimateId: estimateId },
      orderBy: { Id: "desc" },
      select: { Id: true, ReferenceNo: true },
    });

    if (existingJobOrder) {
      throw new OperationServiceError(
        `Estimate is already linked to job order ${existingJobOrder.ReferenceNo ?? ""}.`,
        409,
        {
          message: `Estimate is already linked to job order ${existingJobOrder.ReferenceNo ?? ""}.`,
          id: existingJobOrder.Id,
          jobOrderId: existingJobOrder.Id,
          referenceNo: existingJobOrder.ReferenceNo ?? "",
        },
      );
    }
  }

  const now = new Date();
  const createdById =
    readPositiveInteger(body, "createdById", "CreatedById") ??
    (actorUserId > 0 ? actorUserId : 0);
  const updatedById =
    readPositiveInteger(body, "updatedById", "UpdatedById") || createdById;
  const packages = readPackageLines(body);
  const services = readServiceLines(body);
  const technicians = readTechnicianLines(body);
  const summary = readString(body, "summary", "Summary") ?? "";
  const laborDiscount = readDecimal(body, "laborDiscount", "LaborDiscount");
  const additionalDiscount = readDecimal(
    body,
    "additionalDiscount",
    "AdditionalDiscount",
  );
  const requestedJobStatusId = readPositiveInteger(body, "jobStatusId", "JobStatusId") ?? 0;
  const jobStatusId = await resolveJobStatusIdOrDefault(requestedJobStatusId, "OPEN");
  if (!jobStatusId) {
    throw new OperationServiceError(
      "At least one job status is required before saving job orders.",
    );
  }
  const referenceNo =
    readString(body, "referenceNo", "ReferenceNo")?.trim() ||
    (await getNextJobOrderReferenceNo()).referenceNo;
  const isPackage = deriveIsPackage(
    packages,
    services,
    readBoolean(body, "isPackage", "IsPackage") ?? false,
  );

  validateDiscountRemarks(
    summary,
    laborDiscount,
    additionalDiscount,
  );
  await validateJobOrderLines(packages, services, technicians);

  const tagContext =
    estimateId > 0 ? await buildLinkedEstimateLineTagContext(estimateId) : null;
  const taggedPackages = packages.map((line) => ({
    line,
    isAdditional: shouldTagPackageAdditional(line, tagContext),
  }));
  const taggedServices = services.map((line) => ({
    line,
    isAdditional: shouldTagServiceAdditional(line, tagContext),
  }));

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.jobOrder.create({
        data: {
          IsChangan: readBoolean(body, "isChangan", "IsChangan") ?? false,
          IsPackage: isPackage,
          IsPaid: readBoolean(body, "isPaid", "IsPaid") ?? false,
          EstimateId: estimateId,
          ReferenceNo: referenceNo,
          TransactionDate: readDate(body, "transactionDate", "TransactionDate"),
          AvailmentTime: readString(body, "availmentTime", "AvailmentTime"),
          JobStatusId: jobStatusId,
          CustomerId: readInteger(body, "customerId", "CustomerId") ?? 0,
          VehicleId: readInteger(body, "vehicleId", "VehicleId") ?? 0,
          AdvisorUserId: readPositiveInteger(body, "advisorUserId", "AdvisorUserId"),
          EstimatorUserId: readPositiveInteger(body, "estimatorUserId", "EstimatorUserId"),
          ApproverUserId: readPositiveInteger(body, "approverUserId", "ApproverUserId"),
          ServiceGroupId: readPositiveInteger(body, "serviceGroupId", "ServiceGroupId"),
          Odometer: readInteger(body, "odometer", "Odometer"),
          NextOdometerReminder: readInteger(
            body,
            "nextOdometerReminder",
            "NextOdometerReminder",
          ),
          InvoiceId: readInteger(body, "invoiceId", "InvoiceId"),
          CustomerPO: readString(body, "customerPO", "CustomerPO") ?? "",
          Summary: summary,
          SubTotal: readDecimal(body, "subTotal", "SubTotal"),
          VAT12: readDecimal(body, "vat12", "VAT12"),
          LaborDiscount: laborDiscount,
          AdditionalDiscount: additionalDiscount,
          TotalAmount: readDecimal(body, "totalAmount", "TotalAmount"),
          CreatedById: createdById,
          CreatedDateTime: now,
          UpdatedById: updatedById,
          UpdatedDateTime: now,
        },
        select: { Id: true },
      });

      await writeJobOrderLines(tx, row.Id, {
        taggedPackages,
        taggedServices,
        technicians,
        createdById,
        updatedById,
        now,
      });
      await syncLinkedEstimateAdditionalLines(tx, {
        jobOrderId: row.Id,
        estimateId,
        isPackage,
        subTotal: readDecimal(body, "subTotal", "SubTotal"),
        vat12: readDecimal(body, "vat12", "VAT12"),
        laborDiscount,
        additionalDiscount,
        totalAmount: readDecimal(body, "totalAmount", "TotalAmount"),
        taggedPackages,
        taggedServices,
        updaterId: updatedById,
        now,
      });

      return row;
    });

    return { id: created.Id };
  } catch (error) {
    throw normalizePrismaError(error, "job order");
  }
}

export async function updateJobOrder(
  id: number,
  body: JsonRecord,
  actorUserId: number,
) {
  const existing = await prisma.jobOrder.findUnique({
    where: { Id: id },
    select: {
      Id: true,
      EstimateId: true,
      IsPackage: true,
      Summary: true,
      LaborDiscount: true,
      AdditionalDiscount: true,
      SubTotal: true,
      VAT12: true,
      TotalAmount: true,
      JobStatusId: true,
      UpdatedById: true,
    },
  });

  if (!existing) return false;

  const packages = hasField(body, "packages", "Packages")
    ? readPackageLines(body)
    : null;
  const services = hasField(body, "services", "Services")
    ? readServiceLines(body)
    : null;
  const technicians = hasField(body, "technicians", "Technicians")
    ? readTechnicianLines(body)
    : null;
  const data: Record<string, unknown> = {
    UpdatedDateTime: new Date(),
    UpdatedById:
      readPositiveInteger(body, "updatedById", "UpdatedById") ??
      existing.UpdatedById ??
      (actorUserId > 0 ? actorUserId : 0),
  };

  validateDiscountRemarks(
    readString(body, "summary", "Summary") ?? existing.Summary ?? "",
    hasField(body, "laborDiscount", "LaborDiscount")
      ? readDecimal(body, "laborDiscount", "LaborDiscount")
      : numberFromDecimal(existing.LaborDiscount),
    hasField(body, "additionalDiscount", "AdditionalDiscount")
      ? readDecimal(body, "additionalDiscount", "AdditionalDiscount")
      : numberFromDecimal(existing.AdditionalDiscount),
  );

  const requestedJobStatusId = readInteger(body, "jobStatusId", "JobStatusId");
  if (requestedJobStatusId !== null) {
    await rejectReopenTransition(existing.JobStatusId, requestedJobStatusId);
    data.JobStatusId = requestedJobStatusId;
  }

  await validateJobOrderLines(
    packages ?? [],
    services ?? [],
    technicians ?? [],
  );

  if (packages || services) {
    data.IsPackage = deriveIsPackage(packages ?? [], services ?? [], false);
  } else {
    setIfProvided(data, "IsPackage", body, readBoolean, "isPackage", "IsPackage");
  }

  setIfProvided(data, "IsChangan", body, readBoolean, "isChangan", "IsChangan");
  setIfProvided(data, "IsPaid", body, readBoolean, "isPaid", "IsPaid");
  setIfProvided(data, "EstimateId", body, readInteger, "estimateId", "EstimateId");
  setIfProvided(data, "ReferenceNo", body, readString, "referenceNo", "ReferenceNo");
  setIfProvided(
    data,
    "TransactionDate",
    body,
    readDate,
    "transactionDate",
    "TransactionDate",
  );
  setIfProvided(
    data,
    "AvailmentTime",
    body,
    readString,
    "availmentTime",
    "AvailmentTime",
  );
  setIfProvided(data, "CustomerId", body, readInteger, "customerId", "CustomerId");
  setIfProvided(data, "VehicleId", body, readInteger, "vehicleId", "VehicleId");
  setIfProvided(
    data,
    "AdvisorUserId",
    body,
    readInteger,
    "advisorUserId",
    "AdvisorUserId",
  );
  setIfProvided(
    data,
    "EstimatorUserId",
    body,
    readInteger,
    "estimatorUserId",
    "EstimatorUserId",
  );
  setIfProvided(
    data,
    "ApproverUserId",
    body,
    readInteger,
    "approverUserId",
    "ApproverUserId",
  );
  setIfProvided(
    data,
    "ServiceGroupId",
    body,
    readInteger,
    "serviceGroupId",
    "ServiceGroupId",
  );
  setIfProvided(data, "Odometer", body, readInteger, "odometer", "Odometer");
  setIfProvided(
    data,
    "NextOdometerReminder",
    body,
    readInteger,
    "nextOdometerReminder",
    "NextOdometerReminder",
  );
  setIfProvided(data, "InvoiceId", body, readInteger, "invoiceId", "InvoiceId");
  setIfProvided(data, "CustomerPO", body, readString, "customerPO", "CustomerPO");
  setIfProvided(data, "Summary", body, readString, "summary", "Summary");
  setIfProvided(data, "SubTotal", body, readDecimal, "subTotal", "SubTotal");
  setIfProvided(data, "VAT12", body, readDecimal, "vat12", "VAT12");
  setIfProvided(
    data,
    "LaborDiscount",
    body,
    readDecimal,
    "laborDiscount",
    "LaborDiscount",
  );
  setIfProvided(
    data,
    "AdditionalDiscount",
    body,
    readDecimal,
    "additionalDiscount",
    "AdditionalDiscount",
  );
  setIfProvided(data, "TotalAmount", body, readDecimal, "totalAmount", "TotalAmount");

  const nextEstimateId =
    (data.EstimateId as number | undefined) ?? existing.EstimateId ?? 0;
  const tagContext =
    nextEstimateId > 0 && (packages || services)
      ? await buildLinkedEstimateLineTagContext(nextEstimateId)
      : null;
  const taggedPackages = packages?.map((line) => ({
    line,
    isAdditional: shouldTagPackageAdditional(line, tagContext),
  }));
  const taggedServices = services?.map((line) => ({
    line,
    isAdditional: shouldTagServiceAdditional(line, tagContext),
  }));
  const updaterId =
    readPositiveInteger(body, "updatedById", "UpdatedById") ??
    existing.UpdatedById ??
    (actorUserId > 0 ? actorUserId : 0);
  const now = new Date();

  try {
    await prisma.$transaction(async (tx) => {
      await tx.jobOrder.update({ where: { Id: id }, data });

      if (taggedPackages) {
        await tx.jobOrderPackage.deleteMany({ where: { JobOrderId: id } });
        await createJobOrderPackages(tx, id, taggedPackages, updaterId, updaterId, now);
      }

      if (taggedServices) {
        await tx.jobOrderService.deleteMany({ where: { JobOrderId: id } });
        await createJobOrderServices(tx, id, taggedServices, updaterId, updaterId, now);
      }

      if (technicians) {
        await tx.jobOrderTechnician.deleteMany({ where: { JobOrderId: id } });
        await createJobOrderTechnicians(tx, id, technicians, updaterId, updaterId, now);
      }

      await syncLinkedEstimateAdditionalLines(tx, {
        jobOrderId: id,
        estimateId: nextEstimateId,
        isPackage: (data.IsPackage as boolean | undefined) ?? existing.IsPackage,
        subTotal:
          (data.SubTotal as number | undefined) ??
          numberFromDecimal(existing.SubTotal),
        vat12:
          (data.VAT12 as number | undefined) ?? numberFromDecimal(existing.VAT12),
        laborDiscount:
          (data.LaborDiscount as number | undefined) ??
          numberFromDecimal(existing.LaborDiscount),
        additionalDiscount:
          (data.AdditionalDiscount as number | undefined) ??
          numberFromDecimal(existing.AdditionalDiscount),
        totalAmount:
          (data.TotalAmount as number | undefined) ??
          numberFromDecimal(existing.TotalAmount),
        taggedPackages,
        taggedServices,
        updaterId,
        now,
      });
    });
  } catch (error) {
    throw normalizePrismaError(error, "job order");
  }

  return true;
}

export async function deleteJobOrder(id: number, actorUserId: number) {
  const existing = await prisma.jobOrder.findUnique({
    where: { Id: id },
    select: { Id: true },
  });

  if (!existing) return null;

  const deletedStatusId = await getOrCreateDeletedJobStatusId(actorUserId);
  await prisma.jobOrder.update({
    where: { Id: id },
    data: {
      JobStatusId: deletedStatusId,
      UpdatedById: actorUserId > 0 ? actorUserId : 0,
      UpdatedDateTime: new Date(),
    },
  });

  return {
    id,
    jobStatusId: deletedStatusId,
    status: "DELETED",
  };
}

async function listJobOrderLookup(jobOrderIds: number[]) {
  const rows = await prisma.jobOrder.findMany({
    where: { Id: { in: jobOrderIds } },
    orderBy: { Id: "asc" },
    select: jobOrderListSelect,
  });

  return rows.map((row) => ({
    id: row.Id,
    customerId: row.CustomerId,
    vehicleId: row.VehicleId,
    isChangan: row.IsChangan,
    referenceNo: row.ReferenceNo ?? "",
    transactionDate: row.TransactionDate,
    createdDate: row.CreatedDateTime,
    customer: customerName(row.Customer),
    vehicle: vehicleName(row.Vehicle),
    plateNo: row.Vehicle?.PlateNo ?? "",
    isPackage: row.IsPackage,
    status: row.JobStatus?.Name ?? "",
  }));
}

async function getJobOrderServices(jobOrderId: number) {
  const rows = await prisma.jobOrderService.findMany({
    where: { JobOrderId: jobOrderId },
    orderBy: { Id: "asc" },
    select: serviceLineSelect,
  });

  return rows.map((row) => mapServiceLine(row, row.JobOrderId));
}

async function getEstimateServices(estimateId: number, jobOrderId: number) {
  const rows = await prisma.estimateService.findMany({
    where: { EstimateId: estimateId },
    orderBy: { Id: "asc" },
    select: {
      Id: true,
      IsPackage: true,
      IsRequired: true,
      IsAdditional: true,
      PackageId: true,
      ServiceId: true,
      Rate: true,
      Hours: true,
      Amount: true,
      Service: {
        select: {
          Id: true,
          Name: true,
          Code: true,
        },
      },
    },
  });

  return rows.map((row) => mapServiceLine(row, jobOrderId));
}


async function getJobOrderPackages(jobOrderId: number) {
  const rows = await prisma.jobOrderPackage.findMany({
    where: { JobOrderId: jobOrderId },
    orderBy: { Id: "asc" },
    select: packageLineSelect,
  });

  return rows.map(mapPackageLine);
}

async function getEstimatePackages(estimateId: number) {
  const rows = await prisma.estimatePackage.findMany({
    where: { EstimateId: estimateId },
    orderBy: { Id: "asc" },
    select: packageLineSelect,
  });

  return rows.map(mapPackageLine);
}

async function getJobOrderTechnicians(jobOrderId: number) {
  const rows = await prisma.jobOrderTechnician.findMany({
    where: { JobOrderId: jobOrderId },
    orderBy: { Id: "asc" },
    select: technicianLineSelect,
  });

  return rows.map(mapTechnicianLine);
}

async function getEstimateTechnicians(estimateId: number) {
  const rows = await prisma.estimateTechnician.findMany({
    where: { EstimateId: estimateId },
    orderBy: { Id: "asc" },
    select: technicianLineSelect,
  });

  return rows.map(mapTechnicianLine);
}

const packageLineSelect = {
  PackageId: true,
  IsAdditional: true,
  IncentiveSA: true,
  IncentiveTech: true,
  Package: {
    select: {
      Name: true,
      Code: true,
    },
  },
} as const;

const serviceLineSelect = {
  Id: true,
  IsPackage: true,
  IsRequired: true,
  IsAdditional: true,
  PackageId: true,
  JobOrderId: true,
  ServiceId: true,
  Rate: true,
  Hours: true,
  Amount: true,
  Service: {
    select: {
      Id: true,
      Name: true,
      Code: true,
    },
  },
} as const;


const technicianLineSelect = {
  Id: true,
  TechnicianUserId: true,
  TechnicianUser: {
    select: {
      Id: true,
      Firstname: true,
      LastName: true,
      MobileNumber: true,
      Role: {
        select: {
          Name: true,
        },
      },
    },
  },
} as const;

function mapPackageLine(row: {
  PackageId: number;
  IsAdditional: boolean;
  IncentiveSA: unknown;
  IncentiveTech: unknown;
  Package: { Name: string; Code: string } | null;
}) {
  return {
    id: row.PackageId,
    name: row.Package?.Name ?? "",
    code: row.Package?.Code ?? "",
    isAdditional: row.IsAdditional,
    incentiveSA: row.IncentiveSA,
    incentiveTech: row.IncentiveTech,
  };
}

function mapServiceLine(
  row: {
    Id: number;
    IsPackage: boolean;
    IsRequired: boolean;
    IsAdditional: boolean;
    PackageId: number | null;
    ServiceId: number;
    Rate: unknown;
    Hours: unknown;
    Amount: unknown;
    Service: { Id: number; Name: string; Code: string } | null;
  },
  jobOrderId: number,
) {
  return {
    id: row.Id,
    isPackage: row.IsPackage,
    isRequired: row.IsRequired,
    isAdditional: row.IsAdditional,
    packageId: row.PackageId,
    jobOrderId,
    serviceId: row.ServiceId,
    rate: row.Rate,
    hours: row.Hours,
    amount: row.Amount,
    service: row.Service
      ? {
          id: row.Service.Id,
          name: row.Service.Name ?? "",
          code: row.Service.Code ?? "",
        }
      : null,
  };
}


function mapTechnicianLine(row: {
  Id: number;
  TechnicianUserId: number;
  TechnicianUser: {
    Id: number;
    Firstname: string;
    LastName: string;
    MobileNumber: string | null;
    Role: { Name: string } | null;
  } | null;
}) {
  return {
    id: row.Id,
    technicianUserId: row.TechnicianUserId,
    technicianUser: row.TechnicianUser
      ? {
          id: row.TechnicianUser.Id,
          firstName: row.TechnicianUser.Firstname ?? "",
          lastName: row.TechnicianUser.LastName ?? "",
          mobileNumber: row.TechnicianUser.MobileNumber ?? "",
          role: row.TechnicianUser.Role?.Name ?? "",
        }
      : null,
  };
}

function mapUser(
  user: {
    Id: number;
    Firstname: string;
    LastName: string;
    Role: { Name: string } | null;
  } | null,
) {
  return user
    ? {
        id: user.Id,
        firstName: user.Firstname ?? "",
        lastName: user.LastName ?? "",
        role: user.Role?.Name ?? "",
      }
    : null;
}

function nextReferenceValue(latestRef: string) {
  if (!latestRef) return defaultJobOrderReference;

  const match = /^([A-Za-z]*)(\d+)$/.exec(latestRef);
  if (!match) return latestRef;

  const [, prefix, numericValue] = match;
  const parsed = Number(numericValue);
  if (!Number.isSafeInteger(parsed)) return latestRef;

  return `${prefix}${String(parsed + 1).padStart(numericValue.length, "0")}`;
}

function customerName(customer: { FirstName: string; LastName: string } | null) {
  if (!customer) return "";
  return [customer.FirstName, customer.LastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

function vehicleName(
  vehicle: {
    VehicleModel: {
      Name: string;
      VehicleMake: { Name: string } | null;
    };
  } | null,
) {
  if (!vehicle?.VehicleModel) return "";
  return [vehicle.VehicleModel.VehicleMake?.Name, vehicle.VehicleModel.Name]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

function pushUnique<T>(map: Map<number, T[]>, key: number, value: T) {
  const values = map.get(key) ?? [];
  if (!values.includes(value)) {
    values.push(value);
  }
  map.set(key, values);
}

function distinct<T>(values: T[]) {
  return values.filter((value, index, source) => source.indexOf(value) === index);
}

type JobOrderPackageLine = {
  packageId: number;
  isAdditional: boolean;
  incentiveSA: number;
  incentiveTech: number;
};

type JobOrderServiceLine = {
  isPackage: boolean;
  isRequired: boolean;
  isAdditional: boolean;
  packageId: number | null;
  serviceId: number;
  rate: number;
  hours: number;
  amount: number;
};

type JobOrderTechnicianLine = {
  technicianUserId: number;
};

type TaggedPackageLine = {
  line: JobOrderPackageLine;
  isAdditional: boolean;
};

type TaggedServiceLine = {
  line: JobOrderServiceLine;
  isAdditional: boolean;
};

type LineTagContext = {
  originalPackages: Set<string>;
  originalServices: Set<string>;
};

type JobOrderTransaction = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];

type JobOrderLineWriteContext = {
  taggedPackages: TaggedPackageLine[];
  taggedServices: TaggedServiceLine[];
  technicians: JobOrderTechnicianLine[];
  createdById: number;
  updatedById: number;
  now: Date;
};

type SyncEstimateContext = {
  jobOrderId: number;
  estimateId: number;
  isPackage: boolean;
  subTotal: number;
  vat12: number;
  laborDiscount: number;
  additionalDiscount: number;
  totalAmount: number;
  taggedPackages?: TaggedPackageLine[] | null;
  taggedServices?: TaggedServiceLine[] | null;
  updaterId: number;
  now: Date;
};

async function writeJobOrderLines(
  tx: JobOrderTransaction,
  jobOrderId: number,
  context: JobOrderLineWriteContext,
) {
  await createJobOrderPackages(
    tx,
    jobOrderId,
    context.taggedPackages,
    context.createdById,
    context.updatedById,
    context.now,
  );
  await createJobOrderServices(
    tx,
    jobOrderId,
    context.taggedServices,
    context.createdById,
    context.updatedById,
    context.now,
  );
  await createJobOrderTechnicians(
    tx,
    jobOrderId,
    context.technicians,
    context.createdById,
    context.updatedById,
    context.now,
  );
}

async function createJobOrderPackages(
  tx: JobOrderTransaction,
  jobOrderId: number,
  packages: TaggedPackageLine[],
  createdById: number,
  updatedById: number,
  now = new Date(),
) {
  if (packages.length === 0) return;

  await tx.jobOrderPackage.createMany({
    data: packages.map((tagged) => ({
      JobOrderId: jobOrderId,
      PackageId: tagged.line.packageId,
      IsAdditional: tagged.isAdditional,
      IncentiveSA: tagged.line.incentiveSA,
      IncentiveTech: tagged.line.incentiveTech,
      CreatedById: createdById,
      CreatedDateTime: now,
      UpdatedById: updatedById,
      UpdatedDateTime: now,
    })),
  });
}


async function createJobOrderServices(
  tx: JobOrderTransaction,
  jobOrderId: number,
  services: TaggedServiceLine[],
  createdById: number,
  updatedById: number,
  now = new Date(),
) {
  if (services.length === 0) return;

  await tx.jobOrderService.createMany({
    data: services.map((tagged) => ({
      JobOrderId: jobOrderId,
      IsPackage: tagged.line.isPackage,
      IsRequired: tagged.line.isRequired,
      IsAdditional: tagged.isAdditional,
      PackageId: tagged.line.packageId,
      ServiceId: tagged.line.serviceId,
      Rate: tagged.line.rate,
      Hours: tagged.line.hours,
      Amount: tagged.line.amount,
      CreatedById: createdById,
      CreatedDateTime: now,
      UpdatedById: updatedById,
      UpdatedDateTime: now,
    })),
  });
}

async function createJobOrderTechnicians(
  tx: JobOrderTransaction,
  jobOrderId: number,
  technicians: JobOrderTechnicianLine[],
  createdById: number,
  updatedById: number,
  now = new Date(),
) {
  if (technicians.length === 0) return;

  await tx.jobOrderTechnician.createMany({
    data: technicians.map((technician) => ({
      JobOrderId: jobOrderId,
      TechnicianUserId: technician.technicianUserId,
      CreatedById: createdById,
      CreatedDateTime: now,
      UpdatedById: updatedById,
      UpdatedDateTime: now,
    })),
  });
}

async function syncLinkedEstimateAdditionalLines(
  tx: JobOrderTransaction,
  context: SyncEstimateContext,
) {
  if (
    context.estimateId <= 0 ||
    (!context.taggedPackages && !context.taggedServices)
  ) {
    return;
  }

  const estimate = await tx.estimate.findUnique({
    where: { Id: context.estimateId },
    select: { Id: true },
  });

  if (!estimate) return;

  if (context.taggedPackages) {
    await tx.estimatePackage.deleteMany({
      where: { EstimateId: context.estimateId, IsAdditional: true },
    });

    const additionalPackages = context.taggedPackages.filter(
      (line) => line.isAdditional,
    );
    if (additionalPackages.length > 0) {
      await tx.estimatePackage.createMany({
        data: additionalPackages.map((tagged) => ({
          EstimateId: context.estimateId,
          PackageId: tagged.line.packageId,
          IsAdditional: true,
          IncentiveSA: tagged.line.incentiveSA,
          IncentiveTech: tagged.line.incentiveTech,
          CreatedById: context.updaterId,
          CreatedDateTime: context.now,
          UpdatedById: context.updaterId,
          UpdatedDateTime: context.now,
        })),
      });
    }
  }

  if (context.taggedServices) {
    await tx.estimateService.deleteMany({
      where: { EstimateId: context.estimateId, IsAdditional: true },
    });

    const additionalServices = context.taggedServices.filter(
      (line) => line.isAdditional,
    );
    if (additionalServices.length > 0) {
      await tx.estimateService.createMany({
        data: additionalServices.map((tagged) => ({
          EstimateId: context.estimateId,
          IsPackage: tagged.line.isPackage,
          IsRequired: tagged.line.isRequired,
          IsAdditional: true,
          PackageId: tagged.line.packageId,
          ServiceId: tagged.line.serviceId,
          Rate: tagged.line.rate,
          Hours: tagged.line.hours,
          Amount: tagged.line.amount,
          CreatedById: context.updaterId,
          CreatedDateTime: context.now,
          UpdatedById: context.updaterId,
          UpdatedDateTime: context.now,
        })),
      });
    }
  }

  await tx.estimate.update({
    where: { Id: context.estimateId },
    data: {
      IsPackage: context.isPackage,
      SubTotal: context.subTotal,
      VAT12: context.vat12,
      LaborDiscount: context.laborDiscount,
      AdditionalDiscount: context.additionalDiscount,
      TotalAmount: context.totalAmount,
      UpdatedById: context.updaterId,
      UpdatedDateTime: context.now,
    },
  });
}

async function buildLinkedEstimateLineTagContext(
  estimateId: number,
): Promise<LineTagContext | null> {
  if (estimateId <= 0) return null;

  const [packages, services] = await Promise.all([
    prisma.estimatePackage.findMany({
      where: { EstimateId: estimateId, IsAdditional: false },
      select: { PackageId: true },
    }),
    prisma.estimateService.findMany({
      where: { EstimateId: estimateId, IsAdditional: false },
      select: { ServiceId: true, PackageId: true, IsPackage: true },
    }),
  ]);

  return {
    originalPackages: new Set(packages.map((line) => packageKey(line.PackageId))),
    originalServices: new Set(
      services.map((line) =>
        serviceKey(line.ServiceId, line.PackageId, line.IsPackage),
      ),
    ),
  };
}

function shouldTagPackageAdditional(
  line: JobOrderPackageLine,
  context: LineTagContext | null,
) {
  return (
    line.isAdditional ||
    (context !== null && !context.originalPackages.has(packageKey(line.packageId)))
  );
}

function shouldTagServiceAdditional(
  line: JobOrderServiceLine,
  context: LineTagContext | null,
) {
  return (
    line.isAdditional ||
    (context !== null &&
      !context.originalServices.has(
        serviceKey(line.serviceId, line.packageId, line.isPackage),
      ))
  );
}

function packageKey(packageId: number) {
  return String(packageId);
}

function serviceKey(serviceId: number, packageId: number | null, isPackage: boolean) {
  return `${serviceId}:${packageId ?? ""}:${isPackage}`;
}

async function validateJobOrderLines(
  packages: JobOrderPackageLine[],
  services: JobOrderServiceLine[],
  technicians: JobOrderTechnicianLine[],
) {
  await Promise.all([
    validatePackageIds([
      ...packages.map((line) => line.packageId),
      ...services
        .map((line) => line.packageId)
        .filter((packageId): packageId is number => !!packageId),
    ]),
    validateServiceIds(services.map((line) => line.serviceId)),
    validateTechnicianIds(technicians.map((line) => line.technicianUserId)),
  ]);
}

async function validatePackageIds(ids: number[]) {
  const uniqueIds = distinctPositiveIds(ids);
  if (uniqueIds.length === 0) return;

  const count = await prisma.package.count({ where: { Id: { in: uniqueIds } } });
  if (count !== uniqueIds.length) {
    throw new OperationServiceError("One or more package ids are invalid.");
  }
}


async function validateServiceIds(ids: number[]) {
  const uniqueIds = distinctPositiveIds(ids);
  if (uniqueIds.length === 0) return;

  const count = await prisma.service.count({ where: { Id: { in: uniqueIds } } });
  if (count !== uniqueIds.length) {
    throw new OperationServiceError("One or more service ids are invalid.");
  }
}

async function validateTechnicianIds(ids: number[]) {
  const uniqueIds = distinctPositiveIds(ids);
  if (uniqueIds.length === 0) return;

  const count = await prisma.user.count({ where: { Id: { in: uniqueIds } } });
  if (count !== uniqueIds.length) {
    throw new OperationServiceError("One or more technician user ids are invalid.");
  }
}


async function rejectReopenTransition(
  currentJobStatusId: number,
  requestedJobStatusId: number,
) {
  if (requestedJobStatusId <= 0) return;
  if (!(await isOpenJobStatus(requestedJobStatusId))) return;

  if (currentJobStatusId > 0 && !(await isOpenJobStatus(currentJobStatusId))) {
    throw new OperationServiceError(
      "Re-opening operation records is no longer supported.",
    );
  }
}

async function isOpenJobStatus(jobStatusId: number) {
  const status = await prisma.jobStatus.findFirst({
    where: {
      Id: jobStatusId,
      Name: { equals: "OPEN", mode: "insensitive" },
    },
    select: { Id: true },
  });

  return !!status;
}

async function getOrCreateDeletedJobStatusId(actorUserId: number) {
  const existing = await prisma.jobStatus.findFirst({
    where: { Name: { equals: "DELETED", mode: "insensitive" } },
    select: { Id: true },
  });

  if (existing) return existing.Id;

  const now = new Date();
  const actorId = actorUserId > 0 ? actorUserId : 0;
  const created = await prisma.jobStatus.create({
    data: {
      Name: "DELETED",
      Description: "Soft-deleted operation record",
      CreatedById: actorId,
      CreatedDateTime: now,
      UpdatedById: actorId,
      UpdatedDateTime: now,
    },
    select: { Id: true },
  });

  return created.Id;
}

function deriveIsPackage(
  packages: JobOrderPackageLine[],
  services: JobOrderServiceLine[],
  fallback: boolean,
) {
  return (
    packages.some((line) => line.packageId > 0) ||
    services.some((line) => line.isPackage || !!line.packageId) ||
    fallback
  );
}

function validateDiscountRemarks(
  remarks: string,
  laborDiscount: number,
  additionalDiscount: number,
) {
  if (
    (laborDiscount > 0 || additionalDiscount > 0) &&
    !remarks.trim()
  ) {
    throw new OperationServiceError(
      "Remarks are required when any discount is greater than 0.",
    );
  }
}

function readPackageLines(body: JsonRecord) {
  return readRecordArray(body, "packages", "Packages")
    .map((item) => ({
      packageId:
        readInteger(item, "packageId", "PackageId") ??
        readInteger(item, "id", "Id") ??
        0,
      isAdditional:
        readBoolean(item, "isAdditional", "IsAdditional") ?? false,
      incentiveSA: readDecimal(item, "incentiveSA", "IncentiveSA"),
      incentiveTech: readDecimal(item, "incentiveTech", "IncentiveTech"),
    }))
    .filter((item) => item.packageId > 0);
}


function readServiceLines(body: JsonRecord) {
  return readRecordArray(body, "services", "Services")
    .map((item) => ({
      isPackage: readBoolean(item, "isPackage", "IsPackage") ?? false,
      isRequired: readBoolean(item, "isRequired", "IsRequired") ?? false,
      isAdditional:
        readBoolean(item, "isAdditional", "IsAdditional") ?? false,
      packageId: readInteger(item, "packageId", "PackageId"),
      serviceId: readInteger(item, "serviceId", "ServiceId") ?? 0,
      rate: readDecimal(item, "rate", "Rate"),
      hours: readDecimal(item, "hours", "Hours"),
      amount: readDecimal(item, "amount", "Amount"),
    }))
    .filter((item) => item.serviceId > 0);
}

function readTechnicianLines(body: JsonRecord) {
  return readRecordArray(body, "technicians", "Technicians")
    .map(
      (item) =>
        readInteger(item, "technicianUserId", "TechnicianUserId") ??
        readInteger(item, "userId", "UserId") ??
        0,
    )
    .filter((technicianUserId) => technicianUserId > 0)
    .map((technicianUserId) => ({ technicianUserId }));
}

function readRecordArray(body: JsonRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = body[key];
    if (Array.isArray(value)) {
      return value.filter(isJsonRecord);
    }
  }

  return [];
}

function readString(body: JsonRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = body[key];
    if (value === null) return null;
    if (typeof value === "string") return value;
  }

  return null;
}

function readInteger(body: JsonRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = body[key];
    const numberValue =
      typeof value === "number" || typeof value === "string"
        ? Number(value)
        : Number.NaN;

    if (Number.isInteger(numberValue)) return numberValue;
  }

  return null;
}

function readPositiveInteger(body: JsonRecord, ...keys: string[]) {
  const value = readInteger(body, ...keys);
  return value && value > 0 ? value : null;
}

function readDecimal(body: JsonRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = body[key];
    const numberValue =
      typeof value === "number" || typeof value === "string"
        ? Number(value)
        : Number.NaN;

    if (Number.isFinite(numberValue)) return numberValue;
  }

  return 0;
}

function readBoolean(body: JsonRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (["true", "1", "yes", "y"].includes(normalized)) return true;
      if (["false", "0", "no", "n"].includes(normalized)) return false;
    }
  }

  return null;
}

function readDate(body: JsonRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = body[key];
    if (value === null || value === "") return null;
    if (typeof value === "string" || typeof value === "number") {
      const date = new Date(value);
      if (!Number.isNaN(date.valueOf())) return date;
    }
  }

  return null;
}

function setIfProvided<T>(
  data: Record<string, unknown>,
  field: string,
  body: JsonRecord,
  reader: (body: JsonRecord, ...keys: string[]) => T,
  ...keys: string[]
) {
  if (hasField(body, ...keys)) {
    const value = reader(body, ...keys);
    if (value !== null) {
      data[field] = value;
    }
  }
}

function hasField(body: JsonRecord, ...keys: string[]) {
  return keys.some((key) => Object.hasOwn(body, key));
}

function distinctPositiveIds(values: number[]) {
  return values
    .filter((value) => value > 0)
    .filter((value, index, source) => source.indexOf(value) === index);
}

function numberFromDecimal(value: { toString: () => string } | number) {
  return typeof value === "number" ? value : Number(value.toString());
}


async function resolveJobStatusIdOrDefault(
  requestedJobStatusId: number,
  ...fallbackStatusNames: string[]
) {
  if (requestedJobStatusId > 0) {
    const exists = await prisma.jobStatus.findUnique({
      where: { Id: requestedJobStatusId },
      select: { Id: true },
    });
    return exists ? requestedJobStatusId : null;
  }

  const normalized = fallbackStatusNames.map((s) => s.toUpperCase());
  if (normalized.length > 0) {
    const fallback = await prisma.jobStatus.findFirst({
      where: {
        OR: normalized.map((s) => ({
          Name: { equals: s, mode: "insensitive" as const },
        })),
      },
      select: { Id: true },
    });
    if (fallback) return fallback.Id;
  }

  const firstStatus = await prisma.jobStatus.findFirst({
    orderBy: { Id: "asc" },
    select: { Id: true },
  });
  return firstStatus?.Id ?? null;
}

function normalizePrismaError(error: unknown, entityName: string) {
  if (error instanceof OperationServiceError) return error;

  if (isPrismaError(error)) {
    if (error.code === "P2025") {
      return new OperationServiceError(`${entityName} not found`, 404);
    }

    if (error.code === "P2003") {
      return new OperationServiceError(
        `Invalid linked record for this ${entityName}.`,
      );
    }
  }

  return error;
}

function isPrismaError(error: unknown): error is { code: string } {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string"
  );
}

function isJsonRecord(value: unknown): value is JsonRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
