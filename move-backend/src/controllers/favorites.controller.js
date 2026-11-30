const prisma = require("../config/prisma");

const listFavorites = async (req, res) => {
  try {
    const favorites = await prisma.favorite.findMany({
      where: { userId: req.user.id },
      select: { locationId: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(favorites);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch favorites" });
  }
};

const addFavorite = async (req, res) => {
  try {
    const location = await prisma.location.findUnique({ where: { id: req.params.locationId }, select: { id: true } });
    if (!location) return res.status(404).json({ message: "Venue not found" });
    await prisma.favorite.upsert({
      where: { locationId_userId: { locationId: location.id, userId: req.user.id } },
      create: { locationId: location.id, userId: req.user.id },
      update: {},
    });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to save favorite" });
  }
};

const removeFavorite = async (req, res) => {
  try {
    await prisma.favorite.deleteMany({
      where: { locationId: req.params.locationId, userId: req.user.id },
    });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to remove favorite" });
  }
};

module.exports = { listFavorites, addFavorite, removeFavorite };
