const prisma = require("../config/prisma");

const reviewSelect = {
  id: true,
  locationId: true,
  userId: true,
  rating: true,
  text: true,
  surface: true,
  photos: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { name: true, profilePicture: true } },
};

const listReviews = async (req, res) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { locationId: req.params.locationId },
      select: reviewSelect,
      orderBy: { createdAt: "desc" },
    });
    res.json(reviews);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
};

const saveReview = async (req, res) => {
  const { rating, text, surface, photos } = req.body ?? {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: "Rating must be an integer from 1 to 5" });
  }
  if (text !== undefined && (typeof text !== "string" || text.length > 600)) {
    return res.status(400).json({ message: "Review text must be at most 600 characters" });
  }
  if (surface !== undefined && surface !== null && (typeof surface !== "string" || surface.length > 100)) {
    return res.status(400).json({ message: "Surface is invalid" });
  }
  if (photos !== undefined && (!Array.isArray(photos) || photos.length > 3 ||
    photos.some((photo) => typeof photo !== "string" || photo.length > 1_100_000))) {
    return res.status(400).json({ message: "Provide up to 3 valid photos" });
  }

  try {
    const location = await prisma.location.findUnique({ where: { id: req.params.locationId }, select: { id: true } });
    if (!location) return res.status(404).json({ message: "Venue not found" });
    const review = await prisma.review.upsert({
      where: { locationId_userId: { locationId: location.id, userId: req.user.id } },
      create: {
        locationId: location.id,
        userId: req.user.id,
        rating,
        text: text?.trim() || null,
        surface: surface?.trim() || null,
        photos: photos ?? [],
      },
      update: {
        rating,
        text: text?.trim() || null,
        surface: surface?.trim() || null,
        photos: photos ?? [],
      },
      select: reviewSelect,
    });
    res.json(review);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to save review" });
  }
};

const deleteReview = async (req, res) => {
  try {
    const result = await prisma.review.deleteMany({
      where: { id: req.params.reviewId, userId: req.user.id },
    });
    if (!result.count) return res.status(404).json({ message: "Review not found" });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to delete review" });
  }
};

module.exports = { listReviews, saveReview, deleteReview };
