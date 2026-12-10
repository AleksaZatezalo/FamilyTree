-- A full date and a year describe the same event: only one of them is recorded.
ALTER TABLE "members" ADD CONSTRAINT "members_birth_date_or_year" CHECK ("birth_date" IS NULL OR "birth_year" IS NULL);
ALTER TABLE "members" ADD CONSTRAINT "members_death_date_or_year" CHECK ("death_date" IS NULL OR "death_year" IS NULL);

-- A living member has no death year either.
ALTER TABLE "members" ADD CONSTRAINT "members_living_has_no_death_year" CHECK (NOT ("is_living" AND "death_year" IS NOT NULL));

-- A death is not before the birth when one of the two is only a year.
ALTER TABLE "members" ADD CONSTRAINT "members_birth_year_before_death_date" CHECK ("birth_year" IS NULL OR "death_date" IS NULL OR EXTRACT(YEAR FROM "death_date") >= "birth_year");
ALTER TABLE "members" ADD CONSTRAINT "members_birth_date_before_death_year" CHECK ("birth_date" IS NULL OR "death_year" IS NULL OR "death_year" >= EXTRACT(YEAR FROM "birth_date"));
