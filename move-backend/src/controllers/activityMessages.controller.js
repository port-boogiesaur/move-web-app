const prisma = require("../config/prisma");

const accessibleActivity = async (activityId, userId) => {
  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
    select: { id: true, organizerId: true, status: true },
  });
  if (!activity || activity.status !== "CONFIRMED") return null;
  if (activity.organizerId === userId) return activity;
  const participation = await prisma.activityParticipant.findUnique({
    where: { activityId_userId: { activityId, userId } },
    select: { status: true },
  });
  return participation?.status === "ACCEPTED" ? activity : null;
};

const listMessages = async (req, res) => {
  try {
    if (!await accessibleActivity(req.params.activityId, req.user.id)) {
      return res.status(404).json({ message: "Activity chat not found" });
    }
    const messages = await prisma.activityMessage.findMany({
      where: { activityId: req.params.activityId },
      include: { sender: { select: { id: true, name: true, profilePicture: true } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch activity messages" });
  }
};

const listRooms = async (req, res) => {
  try {
    const activities = await prisma.activity.findMany({
      where: {
        status: "CONFIRMED",
        OR: [
          { organizerId: req.user.id },
          { participants: { some: { userId: req.user.id, status: "ACCEPTED" } } },
        ],
      },
      include: {
        organizer: { select: { id: true, name: true, profilePicture: true } },
        activityType: true,
        location: true,
        participants: {
          where: { status: "ACCEPTED" },
          include: { user: { select: { id: true, name: true, profilePicture: true } } },
        },
        messages: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          include: { sender: { select: { id: true, name: true, profilePicture: true } } },
        },
      },
      orderBy: { startTime: "asc" },
    });
    res.json(activities.map((activity) => ({
      activity,
      lastMessage: activity.messages[0] ?? null,
    })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch activity chats" });
  }
};

const sendMessage = async (req, res) => {
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content || content.length > 500) {
    return res.status(400).json({ message: "Message must be between 1 and 500 characters" });
  }
  try {
    if (!await accessibleActivity(req.params.activityId, req.user.id)) {
      return res.status(404).json({ message: "Activity chat not found" });
    }
    const message = await prisma.activityMessage.create({
      data: { activityId: req.params.activityId, senderId: req.user.id, content },
      include: { sender: { select: { id: true, name: true, profilePicture: true } } },
    });
    res.status(201).json(message);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to send activity message" });
  }
};

module.exports = { listMessages, listRooms, sendMessage };
