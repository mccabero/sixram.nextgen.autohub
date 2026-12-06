ALTER TABLE "VehicleModels" ADD COLUMN "SizeCategory" VARCHAR(5) NULL;

UPDATE "VehicleModels" vm
SET "SizeCategory" = CASE p."Code"
  WHEN 'HATCH'  THEN 'S'
  WHEN 'SEDAN'  THEN 'M'
  WHEN 'COUPE'  THEN 'M'
  WHEN 'CONV'   THEN 'M'
  WHEN 'CROSS'  THEN 'M'
  WHEN 'WAGON'  THEN 'M'
  WHEN 'MPV'    THEN 'L'
  WHEN 'SUV'    THEN 'L'
  WHEN 'PICKUP' THEN 'XL'
  WHEN 'VAN'    THEN 'XXL'
  ELSE NULL
END
FROM "Parameters" p
WHERE vm."BodyParameterId" = p."Id";
