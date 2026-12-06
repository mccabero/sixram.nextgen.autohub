-- Add CONVERTED job status (used when an inspection is linked to an availment)
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'CONVERTED', 'Inspection has been converted to an availment', 0, NOW(), 0, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'CONVERTED');
