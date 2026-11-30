const prisma = require("../config/prisma");
const activityUser = {
  select: { id: true, name: true, profilePicture: true, bio: true, isPrivate: true },
};

const serializeActivity = (activity, viewerId, friendIds) => {
  const publicUser = (user) => {
    if (!user) return user;
    const hidden = user.isPrivate && user.id !== viewerId &&
      viewerId !== activity.organizerId && !friendIds.has(user.id);
    return {
      id: user.id,
      name: hidden ? "Private player" : user.name,
      profilePicture: hidden ? null : user.profilePicture,
      bio: hidden ? null : user.bio,
    };
  };
  return {
    ...activity,
    organizer: publicUser(activity.organizer),
    acceptedParticipantCount: activity.participants.filter((participant) => participant.status === "ACCEPTED").length,
    participants: activity.participants
      .filter((participant) => (
        (participant.status === "ACCEPTED" &&
          (!participant.user.isPrivate || participant.userId === viewerId ||
            activity.organizerId === viewerId || friendIds.has(participant.userId))) ||
        participant.userId === viewerId ||
        activity.organizerId === viewerId
      ))
      .map((participant) => ({ ...participant, user: publicUser(participant.user) })),
  };
};

const getFriendIds = async (viewerId) => {
  if (!viewerId) return new Set();
  const friendships = await prisma.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [{ lowUserId: viewerId }, { highUserId: viewerId }],
    },
    select: { lowUserId: true, highUserId: true },
  });
  return new Set(friendships.map(({ lowUserId, highUserId }) => (
    lowUserId === viewerId ? highUserId : lowUserId
  )));
};

const createActivity = async (req, res) => {
  try {
    const {
      activityTypeId,
      locationId,
      title,
      description,
      date,
      startTime,
      endTime,
      maxParticipants,
    } = req.body ?? {};

    const organizerId = req.user.id;

    if (
      typeof activityTypeId !== "string" ||
      typeof locationId !== "string" ||
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 120 ||
      !date ||
      !startTime
    ) {
      return res.status(400).json({
        message:
          "activityTypeId, locationId, title, date, and startTime are required",
      });
    }

    const organizer = await prisma.user.findUnique({
      where: { id: organizerId },
    });

    if (!organizer) {
      return res.status(404).json({
        message: "Organizer not found",
      });
    }

    const activityType = await prisma.activityType.findUnique({
      where: { id: activityTypeId },
    });

    if (!activityType) {
      return res.status(404).json({
        message: "Activity type not found",
      });
    }

    const location = await prisma.location.findUnique({
      where: { id: locationId },
    });

    if (!location) {
      return res.status(404).json({
        message: "Location not found",
      });
    }

    const parsedDate = new Date(date);
    const parsedStart = new Date(startTime);
    const parsedEnd = endTime ? new Date(endTime) : null;
    const capacity = maxParticipants == null ? null : Number(maxParticipants);
    if (
      Number.isNaN(parsedDate.getTime()) ||
      Number.isNaN(parsedStart.getTime()) ||
      (parsedEnd && Number.isNaN(parsedEnd.getTime())) ||
      parsedStart <= new Date() ||
      (parsedEnd && parsedEnd <= parsedStart) ||
      (description != null && (typeof description !== "string" || description.length > 1000)) ||
      (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100))
    ) {
      return res.status(400).json({ message: "Activity date, time, or capacity is invalid" });
    }

    const activity = await prisma.activity.create({
      data: {
        organizerId,
        activityTypeId,
        locationId,
        title: title.trim(),
        description: description?.trim() || null,
        date: parsedDate,
        startTime: parsedStart,
        endTime: parsedEnd,
        maxParticipants: capacity,
        status: "CONFIRMED",
      },
      include: {
        organizer: activityUser,
        activityType: true,
        location: true,
        participants: { include: { user: activityUser } },
      },
    });

    res.status(201).json({
      message: "Activity created successfully",
      activity: serializeActivity(activity, organizerId, new Set()),
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to create activity",
    });
  }
};

const getActivities = async (req, res) => {
  try {
    const activities = await prisma.activity.findMany({
      include: {
        organizer: activityUser,
        activityType: true,
        location: true,
        bookingProof: true,
        participants: {
          include: {
            user: activityUser,
          },
        },
      },
      orderBy: {
        date: "asc",
      },
    });

    const friendIds = await getFriendIds(req.user?.id);
    res.json(activities.map((activity) => serializeActivity(activity, req.user?.id, friendIds)));
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to fetch activities",
    });
  }
};

const getActivityById = async (req, res) => {
  try {
    const { activityId } = req.params;

    const activity = await prisma.activity.findUnique({
      where: {
        id: activityId,
      },
      include: {
        organizer: activityUser,
        activityType: true,
        location: {
          include: {
            facilityDetails: true,
          },
        },
        bookingProof: true,
        participants: {
          include: {
            user: activityUser,
          },
        },
      },
    });

    if (!activity) {
      return res.status(404).json({
        message: "Activity not found",
      });
    }

    const friendIds = await getFriendIds(req.user?.id);
    res.json(serializeActivity(activity, req.user?.id, friendIds));
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to fetch activity",
    });
  }
};

module.exports = {
  createActivity,
  getActivities,
  getActivityById,
};