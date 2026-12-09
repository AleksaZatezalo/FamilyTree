-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "RelationshipType" AS ENUM ('PARENT_CHILD', 'PARTNERSHIP');

-- CreateEnum
CREATE TYPE "ParentalType" AS ENUM ('BIOLOGICAL', 'ADOPTIVE', 'STEP', 'FOSTER');

-- CreateEnum
CREATE TYPE "PartnerStatus" AS ENUM ('MARRIED', 'PARTNERED', 'DIVORCED', 'SEPARATED');

-- CreateTable
CREATE TABLE "families" (
    "id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "families_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "members" (
    "id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100),
    "maiden_name" VARCHAR(100),
    "gender" "Gender" NOT NULL DEFAULT 'UNKNOWN',
    "birth_date" DATE,
    "birth_place" VARCHAR(200),
    "death_date" DATE,
    "death_place" VARCHAR(200),
    "is_living" BOOLEAN NOT NULL DEFAULT true,
    "notes" VARCHAR(5000),
    "is_founder" BOOLEAN NOT NULL DEFAULT false,
    "is_placeholder" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relationships" (
    "id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "type" "RelationshipType" NOT NULL,
    "from_id" UUID NOT NULL,
    "to_id" UUID NOT NULL,
    "parental_type" "ParentalType",
    "partner_status" "PartnerStatus",
    "start_date" DATE,
    "end_date" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "relationships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "members_family_id_idx" ON "members"("family_id");

-- CreateIndex
CREATE INDEX "members_family_id_last_name_first_name_idx" ON "members"("family_id", "last_name", "first_name");

-- CreateIndex
CREATE INDEX "relationships_family_id_idx" ON "relationships"("family_id");

-- CreateIndex
CREATE INDEX "relationships_from_id_idx" ON "relationships"("from_id");

-- CreateIndex
CREATE INDEX "relationships_to_id_idx" ON "relationships"("to_id");

-- CreateIndex
CREATE UNIQUE INDEX "relationships_type_from_id_to_id_key" ON "relationships"("type", "from_id", "to_id");

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_from_id_fkey" FOREIGN KEY ("from_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_to_id_fkey" FOREIGN KEY ("to_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data-integrity rules that the Prisma schema language cannot express.
-- The API validates these first and returns friendly errors; the database is the backstop.

-- A member cannot be related to itself.
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_distinct_members" CHECK ("from_id" <> "to_id");

-- Partnerships are unordered pairs, stored once with the smaller id first.
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_partnership_order" CHECK ("type" <> 'PARTNERSHIP' OR "from_id" < "to_id");

-- Each relationship type carries only its own detail columns.
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_details_match_type" CHECK (
    ("type" = 'PARENT_CHILD' AND "parental_type" IS NOT NULL AND "partner_status" IS NULL AND "start_date" IS NULL AND "end_date" IS NULL)
    OR ("type" = 'PARTNERSHIP' AND "partner_status" IS NOT NULL AND "parental_type" IS NULL)
);

ALTER TABLE "relationships" ADD CONSTRAINT "relationships_dates_ordered" CHECK ("start_date" IS NULL OR "end_date" IS NULL OR "end_date" >= "start_date");

-- Life events must be consistent.
ALTER TABLE "members" ADD CONSTRAINT "members_dates_ordered" CHECK ("birth_date" IS NULL OR "death_date" IS NULL OR "death_date" >= "birth_date");

ALTER TABLE "members" ADD CONSTRAINT "members_living_has_no_death_date" CHECK (NOT ("is_living" AND "death_date" IS NOT NULL));
