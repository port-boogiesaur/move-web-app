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
  const { name, activityTypeId, locationId, date, entryFee, slots } = req.body ?? {};
  const parsedDate = typeof date === "string" ? new Date(date) : null;
  const fee = Number(entryFee);
  const capacity = Number(slots);
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120 ||
    !activityTypeId || !locationId || !parsedDate || Number.isNaN(parsedDate.getTime()) ||
    !Number.isInteger(fee) || fee < 0 || !Number.isInteger(capacity) || capacity < 2 || capacity > 1000) {
    return res.status(400).json({ message: "Tournament details are invalid" });
  }

  try {
    const tournament = await prisma.tournament.create({
      data: {
        organizerId: req.user.id,
        name: name.trim(),
        activityTypeId,
        locationId,
        date: parsedDate,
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

const registerForTournament = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const tournament = await tx.tournament.findUnique({
        where: { id: req.params.tournamentId },
        include: { _count: { select: { registrations: true } } },
      });
      if (!tournament) return { error: "not_found" };
      const existing = await tx.tournamentRegistration.findUnique({
        where: { tournamentId_userId: { tournamentId: tournament.id, userId: req.user.id } },
      });
      if (existing) return { error: "already_registered" };
      if (tournament._count.registrations >= tournament.slots) return { error: "full" };
      const registration = await tx.tournamentRegistration.create({
        data: { tournamentId: tournament.id, userId: req.user.id },
      });
      return { registration };
    }, { isolationLevel: "Serializable" });

    if (result.error === "not_found") return res.status(404).json({ message: "Tournament not found" });
    if (result.error === "already_registered") return res.status(409).json({ message: "Already registered" });
    if (result.error === "full") return res.status(409).json({ message: "Tournament is full" });
    res.status(201).json(result.registration);
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2034") {
      return res.status(409).json({ message: "Registration could not be completed; refresh and try again" });
    }
    console.error(error);
    res.status(500).json({ message: "Failed to register for tournament" });
  }
};

const withdrawFromTournament = async (req, res) => {
  try {
    const result = await prisma.tournamentRegistration.deleteMany({
      where: { tournamentId: req.params.tournamentId, userId: req.user.id },
    });
    if (!result.count) return res.status(404).json({ message: "Registration not found" });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to withdraw from tournament" });
  }
};

module.exports = { listTournaments, createTournament, registerForTournament, withdrawFromTournament };
