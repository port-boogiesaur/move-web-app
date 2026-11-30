const prisma = require("../config/prisma");

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const parseDate = (value) => {
  if (typeof value !== "string" || !datePattern.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const listPlays = async (req, res) => {
  try {
    const plays = await prisma.playLog.findMany({
      where: { userId: req.user.id },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    res.json(plays.map((play) => ({ ...play, date: play.date.toISOString().slice(0, 10), matchId: play.activityId })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch game logs" });
  }
};

const createPlay = async (req, res) => {
  const { sport, date: dateValue, activityId } = req.body ?? {};
  const date = parseDate(dateValue);
  if (typeof sport !== "string" || !sport.trim() || sport.length > 40 || !date) {
    return res.status(400).json({ message: "Sport and a valid game date are required" });
  }
  const day = date.toISOString().slice(0, 10);
  if (day > new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ message: "You can only log games that already happened" });
  }
  if (activityId !== undefined && activityId !== null && typeof activityId !== "string") {
    return res.status(400).json({ message: "Activity ID is invalid" });
  }

  try {
    const activityType = await prisma.activityType.findFirst({
      where: { name: { equals: sport.trim(), mode: "insensitive" } },
      select: { name: true },
    });
    if (!activityType) return res.status(400).json({ message: "Unknown sport" });

    if (activityId) {
      const activity = await prisma.activity.findUnique({
        where: { id: activityId },
        include: { activityType: true, participants: { where: { userId: req.user.id } } },
      });
      if (!activity || activity.status !== "CONFIRMED" ||
        activity.startTime > new Date() ||
        (activity.organizerId !== req.user.id && activity.participants[0]?.status !== "ACCEPTED") ||
        activity.activityType.name.toLowerCase() !== activityType.name.toLowerCase()) {
        return res.status(403).json({ message: "You cannot check in to this activity" });
      }
    }

    const play = await prisma.$transaction(async (transaction) => {
      const count = await transaction.playLog.count({ where: { userId: req.user.id, date } });
      if (count >= 3) return { error: "daily_limit" };
      return transaction.playLog.create({
        data: { userId: req.user.id, sport: activityType.name.toLowerCase(), date, activityId: activityId || null },
      });
    }, { isolationLevel: "Serializable" });

    if (play.error === "daily_limit") {
      return res.status(409).json({ message: "You can log up to 3 games per day" });
    }
    res.status(201).json({ ...play, date: play.date.toISOString().slice(0, 10), matchId: play.activityId });
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2034") {
      return res.status(409).json({ message: "This game is already logged or the daily limit was reached" });
    }
    console.error(error);
    res.status(500).json({ message: "Failed to log game" });
  }
};

const deletePlay = async (req, res) => {
  try {
    const result = await prisma.playLog.deleteMany({
      where: { id: req.params.playId, userId: req.user.id },
    });
    if (!result.count) return res.status(404).json({ message: "Game log not found" });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to delete game log" });
  }
};

const getLeaderboard = async (req, res) => {
  const date = parseDate(req.query.weekStart);
  const scope = req.query.scope ?? "everyone";
  if (!date || !["everyone", "friends"].includes(scope)) {
    return res.status(400).json({ message: "Week start or leaderboard scope is invalid" });
  }
  const end = new Date(date);
  end.setUTCDate(end.getUTCDate() + 7);

  try {
    let userIds = null;
    if (scope === "friends") {
      const friendships = await prisma.friendship.findMany({
        where: {
          status: "ACCEPTED",
          OR: [{ lowUserId: req.user.id }, { highUserId: req.user.id }],
        },
        select: { lowUserId: true, highUserId: true },
      });
      userIds = [
        req.user.id,
        ...friendships.map((friendship) => (
          friendship.lowUserId === req.user.id ? friendship.highUserId : friendship.lowUserId
        )),
      ];
    }

    const grouped = await prisma.playLog.groupBy({
      by: ["userId"],
      where: {
        date: { gte: date, lt: end },
        ...(userIds ? { userId: { in: userIds } } : {}),
      },
      _count: { _all: true },
    });
    const counts = new Map(grouped.map((entry) => [entry.userId, entry._count._all]));
    const users = await prisma.user.findMany({
      where: {
        id: { in: [...new Set([req.user.id, ...counts.keys()])] },
        ...(scope === "everyone" ? { OR: [{ isPrivate: false }, { id: req.user.id }] } : {}),
      },
      select: { id: true, name: true, profilePicture: true },
    });
    res.json(users.map((user) => ({
      id: user.id,
      name: user.name,
      avatar: user.profilePicture,
      games: counts.get(user.id) ?? 0,
      isMe: user.id === req.user.id,
    })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch leaderboard" });
  }
};

module.exports = { listPlays, createPlay, deletePlay, getLeaderboard };
