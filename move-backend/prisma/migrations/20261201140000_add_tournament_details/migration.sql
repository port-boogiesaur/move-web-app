ALTER TABLE "Tournament"
    ADD COLUMN "description" TEXT,
    ADD COLUMN "gameFormat" TEXT NOT NULL DEFAULT 'Singles',
    ADD COLUMN "registrationDeadline" TIMESTAMP(3),
    ADD COLUMN "externalRegistrationUrl" TEXT;
