ALTER TABLE "User"
    ADD COLUMN "skillLevel" TEXT,
    ADD COLUMN "area" TEXT,
    ADD COLUMN "sport" TEXT,
    ADD COLUMN "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "achievements" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Location"
    ADD COLUMN "sports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "courtCount" INTEGER,
    ADD COLUMN "surface" TEXT,
    ADD COLUMN "createdById" TEXT;

CREATE INDEX "Location_createdById_idx" ON "Location"("createdById");

CREATE TABLE "ActivityMessage" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "content" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ActivityMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ActivityMessage_nonempty_content_check" CHECK (char_length(btrim("content")) > 0)
);

CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "text" TEXT,
    "surface" TEXT,
    "photos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Review_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Review_rating_check" CHECK ("rating" BETWEEN 1 AND 5)
);

CREATE TABLE "Favorite" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Favorite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Tournament" (
    "id" TEXT NOT NULL,
    "organizerId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "activityTypeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "entryFee" INTEGER NOT NULL DEFAULT 0,
    "slots" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Tournament_slots_check" CHECK ("slots" > 0),
    CONSTRAINT "Tournament_entryFee_check" CHECK ("entryFee" >= 0)
);

CREATE TABLE "TournamentRegistration" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TournamentRegistration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlayLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sport" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "activityId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlayLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Review_locationId_userId_key" ON "Review"("locationId", "userId");
CREATE INDEX "Review_locationId_createdAt_idx" ON "Review"("locationId", "createdAt");
CREATE UNIQUE INDEX "Favorite_locationId_userId_key" ON "Favorite"("locationId", "userId");
CREATE INDEX "Favorite_userId_idx" ON "Favorite"("userId");
CREATE INDEX "Tournament_date_idx" ON "Tournament"("date");
CREATE INDEX "Tournament_organizerId_idx" ON "Tournament"("organizerId");
CREATE UNIQUE INDEX "TournamentRegistration_tournamentId_userId_key"
    ON "TournamentRegistration"("tournamentId", "userId");
CREATE INDEX "TournamentRegistration_userId_idx" ON "TournamentRegistration"("userId");
CREATE UNIQUE INDEX "PlayLog_userId_activityId_key" ON "PlayLog"("userId", "activityId");
CREATE INDEX "PlayLog_userId_date_idx" ON "PlayLog"("userId", "date");
CREATE INDEX "ActivityMessage_activityId_createdAt_idx" ON "ActivityMessage"("activityId", "createdAt");

ALTER TABLE "Location" ADD CONSTRAINT "Location_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ActivityMessage" ADD CONSTRAINT "ActivityMessage_activityId_fkey"
    FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActivityMessage" ADD CONSTRAINT "ActivityMessage_senderId_fkey"
    FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_locationId_fkey"
    FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_locationId_fkey"
    FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_organizerId_fkey"
    FOREIGN KEY ("organizerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_locationId_fkey"
    FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_activityTypeId_fkey"
    FOREIGN KEY ("activityTypeId") REFERENCES "ActivityType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TournamentRegistration" ADD CONSTRAINT "TournamentRegistration_tournamentId_fkey"
    FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TournamentRegistration" ADD CONSTRAINT "TournamentRegistration_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlayLog" ADD CONSTRAINT "PlayLog_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlayLog" ADD CONSTRAINT "PlayLog_activityId_fkey"
    FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
