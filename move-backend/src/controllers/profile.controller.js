const prisma = require("../config/prisma");

const profileSelect = {
  id: true,
  name: true,
  email: true,
  profilePicture: true,
  bio: true,
  skillLevel: true,
  area: true,
  sport: true,
  isPrivate: true,
  isAdmin: true,
  achievements: true,
  createdAt: true,
};

const getProfile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: profileSelect,
    });
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch profile" });
  }
};

const updateProfile = async (req, res) => {
  const { name, profilePicture, bio, skillLevel, area, sport, isPrivate, achievements } = req.body ?? {};
  const data = {};

  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 80) {
      return res.status(400).json({ message: "Name must be between 1 and 80 characters" });
    }
    data.name = name.trim();
  }
  if (profilePicture !== undefined) {
    if (profilePicture !== null && (typeof profilePicture !== "string" || profilePicture.length > 1_000_000)) {
      return res.status(400).json({ message: "Profile picture is invalid or too large" });
    }
    data.profilePicture = profilePicture;
  }
  if (bio !== undefined) {
    if (bio !== null && (typeof bio !== "string" || bio.length > 500)) {
      return res.status(400).json({ message: "Bio must be at most 500 characters" });
    }
    data.bio = bio?.trim() || null;
  }
  for (const [field, value] of [["skillLevel", skillLevel], ["area", area], ["sport", sport]]) {
    if (value !== undefined) {
      if (value !== null && (typeof value !== "string" || value.length > 80)) {
        return res.status(400).json({ message: `${field} must be at most 80 characters` });
      }
      data[field] = value?.trim() || null;
    }
  }
  if (isPrivate !== undefined) {
    if (typeof isPrivate !== "boolean") {
      return res.status(400).json({ message: "isPrivate must be a boolean" });
    }
    data.isPrivate = isPrivate;
  }
  if (achievements !== undefined) {
    if (!Array.isArray(achievements) || achievements.length > 100 ||
      achievements.some((item) => typeof item !== "string" || item.length > 80)) {
      return res.status(400).json({ message: "Achievements must be an array of strings" });
    }
    data.achievements = [...new Set(achievements)];
  }
  if (!Object.keys(data).length) {
    return res.status(400).json({ message: "No valid profile fields provided" });
  }

  try {
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data,
      select: profileSelect,
    });
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update profile" });
  }
};

module.exports = { getProfile, updateProfile };
