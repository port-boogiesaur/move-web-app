const prisma = require("../config/prisma");

const tournamentInclude = {
  location: { select: { id: true, name: true } },
  activityType: { select: { id: true, name: true } },
  organizer: { select: { id: true, name: true } },
  registrations: {
    include: { user: { select: { id: true, name: true, isPrivate: true } } },
    orderBy: { createdAt: "asc" },
  },
};

const gameFormatsBySport = {
  pickleball: ["Singles", "Doubles", "Mixed Doubles"],
  badminton: ["Singles", "Doubles", "Mixed Doubles"],
  padel: ["Singles", "Doubles", "Mixed Doubles"],
  tennis: ["Singles", "Doubles", "Mixed Doubles"],
  basketball: ["3 vs 3", "5 vs 5"],
};

const listTournaments = async (req, res) => {
  try {
    const tournaments = await prisma.tournament.findMany({
      include: tournamentInclude,
      orderBy: { date: "asc" },
    });
    res.json(tournaments.map((tournament) => ({
      ...tournament,
      registrations: tournament.registrations.map((registration) => ({
        id: registration.id,
        userId: registration.userId,
        name: registration.user.isPrivate && registration.userId !== req.user?.id
          ? "Private player"
          : registration.user.name,
      })),
    })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch tournaments" });
  }
};

const createTournament = async (req, res) => {
  const {
    name,
    activityTypeId,
    locationId,
    date,
    registrationDeadline,
    entryFee,
    slots,
    gameFormat,
    description,
    externalRegistrationUrl,
  } = req.body ?? {};
  const parsedDate = typeof date === "string" ? new Date(date) : null;
  const parsedDeadline = registrationDeadline == null || registrationDeadline === ""
    ? null
    : typeof registrationDeadline === "string" ? new Date(registrationDeadline) : null;
  const fee = Number(entryFee);
  const capacity = Number(slots);
  const cleanDescription = typeof description === "string" ? description.trim() : null;
  const cleanExternalUrl = externalRegistrationUrl == null || externalRegistrationUrl === ""
    ? null
    : typeof externalRegistrationUrl === "string" ? externalRegistrationUrl.trim() : false;
  let validExternalUrl = cleanExternalUrl === null;
  if (typeof cleanExternalUrl === "string" && cleanExternalUrl.length <= 2048) {
    try {
      const parsedUrl = new URL(cleanExternalUrl);
      validExternalUrl = ["http:", "https:"].includes(parsedUrl.protocol) && Boolean(parsedUrl.hostname);
    } catch {
      validExternalUrl = false;
    }
  }

  if (typeof name !== "string" || !name.trim() || name.trim().length > 120 ||
    !activityTypeId || !locationId || !parsedDate || Number.isNaN(parsedDate.getTime()) ||
    (registrationDeadline != null && registrationDeadline !== "" &&
      (!parsedDeadline || Number.isNaN(parsedDeadline.getTime()))) ||
    (description != null && (typeof description !== "string" || description.length > 5000)) ||
    !validExternalUrl ||
    !Number.isInteger(fee) || fee < 0 || !Number.isInteger(capacity) || capacity < 2 || capacity > 1000) {
    return res.status(400).json({ message: "Tournament details are invalid" });
  }

  try {
    const [activityType, location] = await Promise.all([
      prisma.activityType.findUnique({ where: { id: activityTypeId }, select: { id: true, name: true } }),
      prisma.location.findUnique({ where: { id: locationId }, select: { id: true } }),
    ]);
    if (!activityType || !location) return res.status(404).json({ message: "Venue or sport was not found" });
    const formats = gameFormatsBySport[activityType.name.trim().toLowerCase()];
    const selectedFormat = gameFormat == null
      ? formats?.[0]
      : typeof gameFormat === "string" ? gameFormat.trim() : null;
    if (!formats || !formats.includes(selectedFormat)) {
      return res.status(400).json({ message: "Game format is invalid for this sport" });
    }

    const tournament = await prisma.tournament.create({
      data: {
        organizerId: req.user.id,
        name: name.trim(),
        description: cleanDescription || null,
        gameFormat: selectedFormat,
        activityTypeId,
        locationId,
        date: parsedDate,
        registrationDeadline: parsedDeadline,
        externalRegistrationUrl: cleanExternalUrl,
        entryFee: fee,
        slots: capacity,
      },
      include: tournamentInclude,
    });
    res.status(201).json(tournament);
  } catch (error) {
    if (error.code === "P2003" || error.code === "P2025") {
      return res.status(404).json({ message: "Venue or sport was not found" });
    }
    console.error(error);
    res.status(500).json({ message: "Failed to create tournament" });
  }
};

const trackTournament = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const tournament = await tx.tournament.findUnique({ where: { id: req.params.tournamentId }, select: { id: true } });
      if (!tournament) return { error: "not_found" };
      const existing = await tx.tournamentRegistration.findUnique({
        where: { tournamentId_userId: { tournamentId: tournament.id, userId: req.user.id } },
      });
      if (existing) return { error: "already_registered" };
      const registration = await tx.tournamentRegistration.create({
        data: { tournamentId: tournament.id, userId: req.user.id },
      });
      return { registration };
    }, { isolationLevel: "Serializable" });

    if (result.error === "not_found") return res.status(404).json({ message: "Tournament not found" });
    if (result.error === "already_registered") return res.status(409).json({ message: "Tournament is already tracked" });
    res.status(201).json(result.registration);
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2034") {
      return res.status(409).json({ message: "Tournament tracking could not be completed; refresh and try again" });
    }
    console.error(error);
    res.status(500).json({ message: "Failed to track tournament" });
  }
};

const untrackTournament = async (req, res) => {
  try {
    const result = await prisma.tournamentRegistration.deleteMany({
      where: { tournamentId: req.params.tournamentId, userId: req.user.id },
    });
    if (!result.count) return res.status(404).json({ message: "Tournament tracking not found" });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to remove tournament tracking" });
  }
};

module.exports = {
  listTournaments,
  createTournament,
  trackTournament,
  untrackTournament,
  registerForTournament: trackTournament,
  withdrawFromTournament: untrackTournament,
};
