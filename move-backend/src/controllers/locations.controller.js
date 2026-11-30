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

module.exports = {
  getLocations,
  createLocation,
  getLocationById,
};