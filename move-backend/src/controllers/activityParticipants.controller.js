const prisma = require("../config/prisma");

const safeUser = require("../config/safeUser");

const joinActivity = async (req, res) => {
  try {
    const { activityId } = req.params;
    const userId = req.user.id;
    const result = await prisma.$transaction(async (transaction) => {
      const activity = await transaction.activity.findUnique({
        where: { id: activityId },
        select: { id: true, organizerId: true, status: true, maxParticipants: true, startTime: true },
      });
      if (!activity) return { error: "not_found" };
      if (activity.status !== "CONFIRMED") return { error: "not_open" };
      if (activity.startTime <= new Date()) return { error: "started" };
      if (activity.organizerId === userId) return { error: "organizer" };
      const user = await transaction.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!user) return { error: "user_not_found" };

      const existing = await transaction.activityParticipant.findUnique({
        where: { activityId_userId: { activityId, userId } },
      });
      if (existing) return { error: "duplicate" };

      if (activity.maxParticipants) {
        const acceptedCount = await transaction.activityParticipant.count({
          where: { activityId, status: "ACCEPTED" },
        });
        if (acceptedCount >= activity.maxParticipants) return { error: "full" };
      }

      const participation = await transaction.activityParticipant.create({
        data: { activityId, userId, status: "PENDING" },
        include: { user: safeUser, activity: true },
      });
      return { participation };
    }, { isolationLevel: "Serializable" });

    const errors = {
      not_found: [404, "Activity not found"],
      not_open: [400, "This activity is not open for joining"],
      organizer: [400, "Organizer cannot join their own activity"],
      started: [400, "This activity has already started"],
      user_not_found: [404, "User not found"],
      duplicate: [409, "You already have a participation request for this activity"],
      full: [400, "This activity is already full"],
    };
    if (result.error) {
      const [statusCode, message] = errors[result.error];
      return res.status(statusCode).json({ message });
    }

    res.status(201).json({ message: "Join request submitted successfully", participation: result.participation });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ message: "You already have a participation request for this activity" });
    }
    if (error.code === "P2034") {
      return res.status(409).json({ message: "Activity availability changed; refresh and try again" });
    }
    console.error(error);

    res.status(500).json({
      message: "Failed to submit join request",
    });
  }
};

const leaveActivity = async (req, res) => {
  const { activityId } = req.params;
  const userId = req.user.id;

  try {
    const activity = await prisma.activity.findUnique({
      where: { id: activityId },
      select: { id: true, organizerId: true },
    });
    if (!activity) return res.status(404).json({ message: "Activity not found" });
    if (activity.organizerId === userId) {
      return res.status(403).json({ message: "The activity organizer cannot leave their own activity" });
    }

    const result = await prisma.activityParticipant.deleteMany({
      where: { activityId, userId, status: "ACCEPTED" },
    });
    if (!result.count) {
      return res.status(404).json({ message: "Accepted participation not found" });
    }

    res.json({ message: "You left the activity successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to leave activity" });
  }
};

const updateParticipation = async (req, res) => {
  try {
    const { participationId } = req.params;
    const { status } = req.body;
    const organizerId = req.user.id;

    if (!status) {
      return res.status(400).json({
        message: "status is required",
      });
    }

    if (!["ACCEPTED", "DECLINED"].includes(status)) {
      return res.status(400).json({
        message: "status must be ACCEPTED or DECLINED",
      });
    }

    const participation =
      await prisma.activityParticipant.findUnique({
        where: {
          id: participationId,
        },
        include: {
          user: safeUser,
          activity: true,
        },
      });

    if (!participation) {
      return res.status(404).json({
        message: "Participation request not found",
      });
    }

    if (participation.activity.organizerId !== organizerId) {
      return res.status(403).json({
        message: "Only the activity organizer can manage requests",
      });
    }

    if (participation.status !== "PENDING") {
      return res.status(400).json({
        message: "This request has already been processed",
      });
    }
    if (participation.activity.status !== "CONFIRMED" || participation.activity.startTime <= new Date()) {
      return res.status(400).json({ message: "This activity is no longer accepting participants" });
    }

    const updatedParticipation = await prisma.$transaction(async (transaction) => {
      if (status === "ACCEPTED") {
        const acceptedCount = await transaction.activityParticipant.count({
          where: { activityId: participation.activityId, status: "ACCEPTED" },
        });
        if (participation.activity.maxParticipants &&
          acceptedCount >= participation.activity.maxParticipants) {
          return { error: "full" };
        }
      }

      const result = await transaction.activityParticipant.updateMany({
        where: { id: participationId, status: "PENDING" },
        data: { status, joinedAt: status === "ACCEPTED" ? new Date() : null },
      });
      if (!result.count) return { error: "processed" };
      return transaction.activityParticipant.findUnique({
        where: { id: participationId },
        include: { user: safeUser, activity: true },
      });
    }, { isolationLevel: "Serializable" });

    if (updatedParticipation?.error === "full") {
      return res.status(400).json({ message: "This activity is already full" });
    }
    if (updatedParticipation?.error === "processed") {
      return res.status(409).json({ message: "This request has already been processed" });
    }

    res.json({
      message:
        status === "ACCEPTED"
          ? "Participant accepted successfully"
          : "Participant declined successfully",
      participation: updatedParticipation,
    });
  } catch (error) {
    if (error.code === "P2034") {
      return res.status(409).json({ message: "Activity capacity changed; refresh and try again" });
    }
    console.error(error);

    res.status(500).json({
      message: "Failed to update participation",
    });
  }
};

const getActivityParticipants = async (req, res) => {
  try {
    const { activityId } = req.params;

    const activity = await prisma.activity.findUnique({
      where: {
        id: activityId,
      },
    });

    if (!activity) {
      return res.status(404).json({
        message: "Activity not found",
      });
    }
    if (activity.organizerId !== req.user.id) {
      return res.status(403).json({ message: "Only the activity organizer can view pending requests" });
    }

    const participants =
      await prisma.activityParticipant.findMany({
        where: {
          activityId,
        },
        include: {
          user: safeUser,
        },
        orderBy: {
          joinedAt: "asc",
        },
      });

    res.json(participants);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to fetch activity participants",
    });
  }
};

module.exports = {
  joinActivity,
  leaveActivity,
  updateParticipation,
  getActivityParticipants,
};