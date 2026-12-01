const prisma = require("../config/prisma");
const { validateListingImage } = require("../utils/listingImage");
const activityUser = {
  select: { id: true, name: true, profilePicture: true, bio: true, isPrivate: true },
};
const listingImageResource = (record, resource) => record.image?.startsWith("data:image/jpeg;base64,")
  ? `/${resource}/${encodeURIComponent(record.id)}/image`
  : record.image;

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
    image: listingImageResource(activity, "activities") ?? null,
    location: activity.location
      ? { ...activity.location, image: listingImageResource(activity.location, "locations") ?? null }
      : activity.location,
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
      image,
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
    const imageResult = validateListingImage(image);
    if (!imageResult.valid) {
      return res.status(400).json({ message: "Image must be a compressed JPEG or a supported MOVE sample" });
    }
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
        image: imageResult.value ?? null,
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

const updateActivity = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (transaction) => {
      const lockedActivities = await transaction.$queryRaw`
        SELECT "id" FROM "Activity" WHERE "id" = ${req.params.activityId} FOR UPDATE
      `;
      if (!lockedActivities.length) return { status: 404 };

      const activity = await transaction.activity.findUnique({
        where: { id: req.params.activityId },
        select: {
          organizerId: true,
          activityTypeId: true,
          locationId: true,
          title: true,
          description: true,
          date: true,
          startTime: true,
          endTime: true,
          maxParticipants: true,
        },
      });
      if (!activity) return { status: 404 };

      const user = await transaction.user.findUnique({
        where: { id: req.user.id },
        select: { isAdmin: true },
      });
      if (!user) return { status: 401 };
      if (activity.organizerId !== req.user.id && !user.isAdmin) return { status: 403 };

      const body = req.body ?? {};
      const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
      const data = {};
      let nextDate = activity.date;
      let nextStartTime = activity.startTime;
      let nextEndTime = activity.endTime;

      if (has("title")) {
        if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 120) {
          return { status: 400, message: "A valid activity title is required" };
        }
        data.title = body.title.trim();
      }
      if (has("description")) {
        if (body.description != null && (typeof body.description !== "string" || body.description.length > 1000)) {
          return { status: 400, message: "Description must be at most 1000 characters" };
        }
        data.description = typeof body.description === "string" ? body.description.trim() || null : null;
      }
      if (has("activityTypeId")) {
        if (typeof body.activityTypeId !== "string") {
          return { status: 400, message: "Activity type is invalid" };
        }
        const activityType = await transaction.activityType.findUnique({
          where: { id: body.activityTypeId },
          select: { id: true },
        });
        if (!activityType) return { status: 404, message: "Activity type not found" };
        data.activityTypeId = body.activityTypeId;
      }
      if (has("locationId")) {
        if (typeof body.locationId !== "string") {
          return { status: 400, message: "Location is invalid" };
        }
        const location = await transaction.location.findUnique({
          where: { id: body.locationId },
          select: { id: true },
        });
        if (!location) return { status: 404, message: "Location not found" };
        data.locationId = body.locationId;
      }
      if (has("date")) {
        if (typeof body.date !== "string" || !body.date.trim()) {
          return { status: 400, message: "Activity date is invalid" };
        }
        nextDate = new Date(body.date);
        if (Number.isNaN(nextDate.getTime())) return { status: 400, message: "Activity date is invalid" };
        data.date = nextDate;
      }
      if (has("startTime")) {
        if (typeof body.startTime !== "string" || !body.startTime.trim()) {
          return { status: 400, message: "Activity time is invalid" };
        }
        nextStartTime = new Date(body.startTime);
        if (Number.isNaN(nextStartTime.getTime())) return { status: 400, message: "Activity time is invalid" };
        data.startTime = nextStartTime;
      }
      if (has("endTime")) {
        if (body.endTime != null && body.endTime !== "" && typeof body.endTime !== "string") {
          return { status: 400, message: "Activity end time is invalid" };
        }
        nextEndTime = body.endTime == null || body.endTime === "" ? null : new Date(body.endTime);
        if (nextEndTime && Number.isNaN(nextEndTime.getTime())) {
          return { status: 400, message: "Activity end time is invalid" };
        }
        data.endTime = nextEndTime;
      }
      if (nextEndTime && nextEndTime <= nextStartTime) {
        return { status: 400, message: "Activity end time must be after its start time" };
      }
      if (has("maxParticipants")) {
        const capacity = body.maxParticipants == null || body.maxParticipants === ""
          ? null
          : Number(body.maxParticipants);
        if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100)) {
          return { status: 400, message: "Participant limit must be between 1 and 100" };
        }
        if (capacity !== null) {
          const acceptedCount = await transaction.activityParticipant.count({
            where: { activityId: req.params.activityId, status: "ACCEPTED" },
          });
          if (capacity < acceptedCount) {
            return { status: 409, message: "Participant limit cannot be lower than the number of accepted players" };
          }
        }
        data.maxParticipants = capacity;
      }
      if (has("image")) {
        const imageResult = validateListingImage(body.image);
        if (!imageResult.valid) {
          return { status: 400, message: "Image must be a compressed JPEG or a supported MOVE sample" };
        }
        data.image = imageResult.value;
      }

      const updated = await transaction.activity.update({
        where: { id: req.params.activityId },
        data,
        include: {
          organizer: activityUser,
          activityType: true,
          location: { include: { facilityDetails: true } },
          bookingProof: true,
          participants: { include: { user: activityUser } },
        },
      });
      return { status: 200, activity: updated };
    }, { isolationLevel: "Serializable" });

    if (result.status !== 200) {
      const messages = {
        401: "Authentication required",
        403: "Only the activity organizer or an admin can edit this activity",
        404: "Activity not found",
      };
      return res.status(result.status).json({ message: result.message ?? messages[result.status] });
    }

    const friendIds = await getFriendIds(req.user.id);
    return res.json(serializeActivity(result.activity, req.user.id, friendIds));
  } catch (error) {
    if (error.code === "P2034") {
      return res.status(409).json({ message: "Activity changed while being edited; refresh and try again" });
    }
    if (error.code === "P2025") return res.status(404).json({ message: "Activity not found" });
    console.error(error);
    return res.status(500).json({ message: "Failed to update activity" });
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

const getActivityImage = async (req, res) => {
  try {
    const activity = await prisma.activity.findUnique({
      where: { id: req.params.activityId },
      select: { image: true },
    });
    if (!activity) return res.status(404).json({ message: "Activity not found" });
    const match = activity.image?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) return res.status(404).json({ message: "Activity image not found" });
    res.set("Content-Type", "image/jpeg");
    res.set("Cache-Control", "no-cache");
    return res.send(Buffer.from(match[1], "base64"));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Failed to fetch activity image" });
  }
};

const deleteActivity = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (transaction) => {
      const lockedActivities = await transaction.$queryRaw`
        SELECT "id" FROM "Activity" WHERE "id" = ${req.params.activityId} FOR UPDATE
      `;
      if (!lockedActivities.length) return { status: 404 };

      const user = await transaction.user.findUnique({
        where: { id: req.user.id },
        select: { isAdmin: true },
      });
      if (!user) return { status: 401 };

      const activity = await transaction.activity.findUnique({
        where: { id: req.params.activityId },
        select: { organizerId: true },
      });
      if (!activity) return { status: 404 };
      if (activity.organizerId !== req.user.id && !user.isAdmin) return { status: 403 };

      await transaction.activity.delete({ where: { id: req.params.activityId } });
      return { status: 204 };
    });

    if (result.status === 204) return res.status(204).end();
    const messages = {
      401: "Authentication required",
      403: "Only the activity organizer or an admin can delete this activity",
      404: "Activity not found",
    };
    return res.status(result.status).json({ message: messages[result.status] });
  } catch (error) {
    if (error.code === "P2034") {
      return res.status(409).json({ message: "Activity changed while being deleted; refresh and try again" });
    }
    if (error.code === "P2025") return res.status(404).json({ message: "Activity not found" });
    console.error(error);
    return res.status(500).json({ message: "Failed to delete activity" });
  }
};

module.exports = {
  createActivity,
  updateActivity,
  getActivities,
  getActivityById,
  getActivityImage,
  deleteActivity,
};