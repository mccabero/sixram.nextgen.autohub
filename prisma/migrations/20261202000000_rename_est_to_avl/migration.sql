-- Rename all Estimate reference numbers from EST prefix to AVL prefix
UPDATE "Estimates"
SET "ReferenceNo" = 'AVL' || SUBSTRING("ReferenceNo" FROM 4)
WHERE "ReferenceNo" LIKE 'EST%';
