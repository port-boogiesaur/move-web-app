const prisma = require("../config/prisma");
const { validateListingImage } = require("../utils/listingImage");

const normalizeDuplicateValue = (value) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const listingImageResource = (record, resource = "locations") => record.image?.startsWith("data:image/jpeg;base64,")
  ? `/${resource}/${encodeURIComponent(record.id)}/image`
  : record.image;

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

    res.json(locations.map((location) => ({
      ...location,
      image: listingImageResource(location) ?? null,
    })));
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
    image,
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
  const imageResult = validateListingImage(image);
  if (!imageResult.valid) {
    return res.status(400).json({ message: "Image must be a compressed JPEG or a supported MOVE sample" });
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
          image: imageResult.value ?? null,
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

    res.json({
      ...location,
      image: listingImageResource(location) ?? null,
      activities: location.activities.map((activity) => ({
        ...activity,
        image: listingImageResource(activity, "activities") ?? null,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to fetch location",
    });
  }
};

const getLocationImage = async (req, res) => {
  try {
    const location = await prisma.location.findUnique({
      where: { id: req.params.id },
      select: { image: true },
    });
    if (!location) return res.status(404).json({ message: "Location not found" });
    const match = location.image?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) return res.status(404).json({ message: "Location image not found" });
    res.set("Content-Type", "image/jpeg");
    res.set("Cache-Control", "no-cache");
    return res.send(Buffer.from(match[1], "base64"));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Failed to fetch location image" });
  }
};

const updateLocation = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (transaction) => {
      const lockedLocations = await transaction.$queryRaw`
        SELECT "id" FROM "Location" WHERE "id" = ${req.params.id} FOR UPDATE
      `;
      if (!lockedLocations.length) return { status: 404 };

      const location = await transaction.location.findUnique({
        where: { id: req.params.id },
        select: { createdById: true, name: true, address: true, latitude: true, longitude: true },
      });
      if (!location) return { status: 404 };

      const user = await transaction.user.findUnique({
        where: { id: req.user.id },
        select: { isAdmin: true },
      });
      if (!user) return { status: 401 };
      if (location.createdById !== req.user.id && !user.isAdmin) return { status: 403 };

      const body = req.body ?? {};
      const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
      const data = {};

      if (has("name")) {
        if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) {
          return { status: 400, message: "A valid venue name is required" };
        }
        data.name = body.name.trim();
      }
      if (has("address")) {
        if (typeof body.address !== "string" || !body.address.trim() || body.address.trim().length > 240) {
          return { status: 400, message: "A valid venue address is required" };
        }
        data.address = body.address.trim();
      }
      if (has("description")) {
        if (body.description != null && (typeof body.description !== "string" || body.description.length > 1000)) {
          return { status: 400, message: "Description must be at most 1000 characters" };
        }
        data.description = typeof body.description === "string" ? body.description.trim() || null : null;
      }
      if (has("latitude") || has("longitude")) {
        const latitude = parseCoordinate(has("latitude") ? body.latitude : Number(location.latitude), -90, 90);
        const longitude = parseCoordinate(has("longitude") ? body.longitude : Number(location.longitude), -180, 180);
        if (latitude === null || longitude === null) {
          return { status: 400, message: "Latitude or longitude is invalid" };
        }
        data.latitude = latitude;
        data.longitude = longitude;
      }
      if (has("sports")) {
        if (!Array.isArray(body.sports) || body.sports.length < 1 || body.sports.length > 10 ||
          body.sports.some((sport) => typeof sport !== "string" || sport.length > 40)) {
          return { status: 400, message: "Select at least one valid sport" };
        }
        const normalizedSports = [...new Set(body.sports.map((sport) => sport.trim().toLowerCase()).filter(Boolean))];
        if (!normalizedSports.length) return { status: 400, message: "Select at least one valid sport" };
        data.sports = normalizedSports;
      }
      if (has("courtCount")) {
        const count = body.courtCount == null || body.courtCount === "" ? null : Number(body.courtCount);
        if (count !== null && (!Number.isInteger(count) || count < 1 || count > 1000)) {
          return { status: 400, message: "Court count must be between 1 and 1000" };
        }
        data.courtCount = count;
      }
      if (has("surface")) {
        if (body.surface != null && (typeof body.surface !== "string" || body.surface.length > 100)) {
          return { status: 400, message: "Court surface is invalid" };
        }
        data.surface = typeof body.surface === "string" ? body.surface.trim() || null : null;
      }
      if (has("image")) {
        const imageResult = validateListingImage(body.image);
        if (!imageResult.valid) {
          return { status: 400, message: "Image must be a compressed JPEG or a supported MOVE sample" };
        }
        data.image = imageResult.value;
      }

      const facilityUpdate = {};
      if (has("bookingUrl")) {
        if (body.bookingUrl != null && body.bookingUrl !== "" &&
          (typeof body.bookingUrl !== "string" || !/^https?:\/\//i.test(body.bookingUrl))) {
          return { status: 400, message: "Booking URL must use HTTP or HTTPS" };
        }
        facilityUpdate.bookingUrl = body.bookingUrl?.trim() || null;
      }
      if (has("rates")) {
        if (body.rates != null && !["string", "number"].includes(typeof body.rates)) {
          return { status: 400, message: "Rates are invalid" };
        }
        facilityUpdate.rates = body.rates == null || body.rates === "" ? null : String(body.rates).slice(0, 80);
      }
      if (has("amenities")) {
        if (body.amenities != null && (typeof body.amenities !== "string" || body.amenities.length > 1000)) {
          return { status: 400, message: "Amenities must be at most 1000 characters" };
        }
        facilityUpdate.amenities = body.amenities?.trim() || null;
      }
      if (Object.keys(facilityUpdate).length) {
        data.facilityDetails = {
          upsert: {
            create: {
              bookingUrl: facilityUpdate.bookingUrl ?? null,
              rates: facilityUpdate.rates ?? null,
              amenities: facilityUpdate.amenities ?? null,
            },
            update: facilityUpdate,
          },
        };
      }

      const name = data.name ?? location.name;
      const address = data.address ?? location.address;
      const locationChanged = normalizeDuplicateValue(name) !== normalizeDuplicateValue(location.name) ||
        normalizeDuplicateValue(address) !== normalizeDuplicateValue(location.address);
      if (locationChanged) {
        const duplicateKey = JSON.stringify([
          normalizeDuplicateValue(name),
          normalizeDuplicateValue(address),
        ]);
        await transaction.$queryRaw`
          SELECT pg_advisory_xact_lock(hashtext(${duplicateKey})) IS NULL AS locked
        `;
        const otherLocations = await transaction.location.findMany({
          where: { id: { not: req.params.id } },
          select: { name: true, address: true },
        });
        const duplicate = otherLocations.some((other) =>
          normalizeDuplicateValue(other.name) === normalizeDuplicateValue(name) &&
          normalizeDuplicateValue(other.address) === normalizeDuplicateValue(address));
        if (duplicate) return { status: 409, message: "This court already exists." };
      }

      const updated = await transaction.location.update({
        where: { id: req.params.id },
        data,
        include: { facilityDetails: true },
      });
      return { status: 200, location: updated };
    });

    if (result.status !== 200) {
      const messages = {
        401: "Authentication required",
        403: "You can only edit courts you created.",
        404: "Location not found",
        409: "This court already exists.",
      };
      return res.status(result.status).json({ message: result.message ?? messages[result.status] });
    }
    return res.json(result.location);
  } catch (error) {
    if (error.code === "P2025") return res.status(404).json({ message: "Location not found" });
    if (error.code === "P2034") return res.status(409).json({ message: "Court changed while being edited; refresh and try again" });
    console.error(error);
    return res.status(500).json({ message: "Failed to update location" });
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
  getLocationImage,
  updateLocation,
  deleteLocation,
};