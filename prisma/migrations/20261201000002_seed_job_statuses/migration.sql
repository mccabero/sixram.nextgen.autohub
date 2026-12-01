-- Seed standard job statuses (safe – skips any name that already exists)
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'OPEN',        'Default status for new records',       0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'OPEN');
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'PENDING',     'Awaiting action or approval',          0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'PENDING');
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'IN PROGRESS', 'Work is currently in progress',        0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'IN PROGRESS');
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'COMPLETED',   'Work has been completed',              0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'COMPLETED');
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'CLOSED',      'Record is closed',                     0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'CLOSED');
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'CANCELLED',   'Record has been cancelled',            0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'CANCELLED');
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'VOID',        'Voided operation record',              0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'VOID');
INSERT INTO "JobStatuses" ("Name", "Description", "CreatedById", "CreatedDateTime", "UpdatedById", "UpdatedDateTime")
SELECT 'DELETED',     'Soft-deleted operation record',        0, NOW(), 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM "JobStatuses" WHERE UPPER("Name") = 'DELETED');
