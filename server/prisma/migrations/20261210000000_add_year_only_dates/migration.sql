-- Add year-only date fields for cases where only the year is known
ALTER TABLE "members" ADD COLUMN "birth_year" INTEGER;
ALTER TABLE "members" ADD COLUMN "death_year" INTEGER;

-- Add constraint to ensure year is in a reasonable range
ALTER TABLE "members" ADD CONSTRAINT "birth_year_range" CHECK ("birth_year" IS NULL OR ("birth_year" >= 1000 AND "birth_year" <= 9999));
ALTER TABLE "members" ADD CONSTRAINT "death_year_range" CHECK ("death_year" IS NULL OR ("death_year" >= 1000 AND "death_year" <= 9999));

-- Add constraint to ensure birth_year and death_year are consistent
ALTER TABLE "members" ADD CONSTRAINT "year_dates_ordered" CHECK ("birth_year" IS NULL OR "death_year" IS NULL OR "death_year" >= "birth_year");
