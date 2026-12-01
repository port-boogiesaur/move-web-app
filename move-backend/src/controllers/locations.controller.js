const prisma = require("../config/prisma");

const normalizeDuplicateValue = (value) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

const parseCoordinate = (value, min, max) => {
  if ((typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && !value.trim())) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= min && coordinate <= max
    ? coordinate
    : null;
};

const getLocations = async (req, res) => {
  try {
    const locations = await prisma.location.findMany({
      include: {
        facilityDetails: true,
      },
      orderBy: {
        name: "asc",
      },
    });

    res.json(locations);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to fetch locations",
    });
  }
};

const createLocation = async (req, res) => {
  const {
    name,
    address,
    description,
    latitude,
    longitude,
    sports,
    courtCount,
    surface,
    bookingUrl,
    rates,
    amenities,
  } = req.body ?? {};

  if (typeof name !== "string" || !name.trim() || name.trim().length > 120 ||
    typeof address !== "string" || !address.trim() || address.trim().length > 240) {
    return res.status(400).json({ message: "A valid venue name and address are required" });
  }
  const lat = parseCoordinate(latitude, -90, 90);
  const lng = parseCoordinate(longitude, -180, 180);
  if (lat === null || lng === null) {
    return res.status(400).json({ message: "Latitude or longitude is invalid" });
  }
  if (!Array.isArray(sports) || sports.length < 1 || sports.length > 10 ||
    sports.some((sport) => typeof sport !== "string" || sport.length > 40)) {
    return res.status(400).json({ message: "Select at least one valid sport" });
  }
  const normalizedSports = [...new Set(sports.map((sport) => sport.trim().toLowerCase()).filter(Boolean))];
  if (!normalizedSports.length) return res.status(400).json({ message: "Select at least one valid sport" });
  const count = courtCount == null ? null : Number(courtCount);
  if (count !== null && (!Number.isInteger(count) || count < 1 || count > 1000)) {
    return res.status(400).json({ message: "Court count must be between 1 and 1000" });
  }
  if (bookingUrl != null && bookingUrl !== "" &&
    (typeof bookingUrl !== "string" || !/^https?:\/\//i.test(bookingUrl))) {
    return res.status(400).json({ message: "Booking URL must use HTTP or HTTPS" });
  }
  if (amenities !== undefined && (typeof amenities !== "string" || amenities.length > 1000)) {
    return res.status(400).json({ message: "Amenities must be at most 1000 characters" });
  }

  try {
    const normalizedName = normalizeDuplicateValue(name);
    const normalizedAddress = normalizeDuplicateValue(address);
    const duplicateKey = JSON.stringify([normalizedName, normalizedAddress]);
    const location = await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT pg_advisory_xact_lock(hashtext(${duplicateKey})) IS NULL AS locked
      `;
      const existingLocations = await transaction.location.findMany({
        select: { name: true, address: true },
      });
      const duplicate = existingLocations.some((existing) =>
        normalizeDuplicateValue(existing.name) === normalizedName &&
        normalizeDuplicateValue(existing.address) === normalizedAddress);
      if (duplicate) return null;

      return transaction.location.create({
        data: {
          name: name.trim(),
          address: address.trim(),
          description: typeof description === "string" ? description.trim().slice(0, 1000) || null : null,
          latitude: lat,
          longitude: lng,
          type: "FACILITY",
          sports: normalizedSports,
          courtCount: count,
          surface: typeof surface === "string" ? surface.trim().slice(0, 100) || null : null,
          createdById: req.user.id,
          facilityDetails: {
            create: {
              bookingUrl: bookingUrl?.trim() || null,
              rates: rates == null ? null : String(rates).slice(0, 80),
              amenities: amenities?.trim() || null,
            },
          },
        },
        include: { facilityDetails: true },
      });
    });
    if (!location) return res.status(409).json({ message: "This court already exists." });
    res.status(201).json(location);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to create location" });
  }
};

const getLocationById = async (req, res) => {
  try {
    const location = await prisma.location.findUnique({
      where: {
        id: req.params.id,
      },
      include: {
        facilityDetails: true,
        activities: true,
      },
    });

    if (!location) {
      return res.status(404).json({
        message: "Location not found",
      });
    }

    res.json(location);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to fetch location",
    });
  }
};

const deleteLocation = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (transaction) => {
      const lockedLocations = await transaction.$queryRaw`
        SELECT "id" FROM "Location" WHERE "id" = ${req.params.id} FOR UPDATE
      `;
      if (!lockedLocations.length) return { status: 404 };

      const user = await transaction.user.findUnique({
        where: { id: req.user.id },
        select: { isAdmin: true },
      });
      if (!user) return { status: 401 };

      const location = await transaction.location.findUnique({
        where: { id: req.params.id },
        select: {
          createdById: true,
          _count: {
            select: {
              activities: true,
              tournaments: true,
              reviews: true,
              favorites: true,
            },
          },
        },
      });
      if (!location) return { status: 404 };
      if (location.createdById !== req.user.id && !user.isAdmin) return { status: 403 };

      const { activities, tournaments, reviews, favorites } = location._count;
      if (activities || tournaments || reviews || favorites) return { status: 409 };

      await transaction.location.delete({ where: { id: req.params.id } });
      return { status: 204 };
    });

    if (result.status === 204) return res.status(204).end();
    const messages = {
      401: "Authentication required",
      403: "You can only delete courts you created.",
      404: "Location not found",
      409: "This court is in use by activities, tournaments, reviews, or favorites and cannot be deleted.",
    };
    return res.status(result.status).json({ message: messages[result.status] });
  } catch (error) {
    if (error.code === "P2003" || error.code === "P2034") {
      return res.status(409).json({
        message: "This court is in use by activities, tournaments, reviews, or favorites and cannot be deleted.",
      });
    }
    if (error.code === "P2025") return res.status(404).json({ message: "Location not found" });
    console.error(error);
    return res.status(500).json({ message: "Failed to delete location" });
  }
};

module.exports = {
  getLocations,
  createLocation,
  getLocationById,
  deleteLocation,
};