const express = require("express");

const {
  getLocations,
  createLocation,
  getLocationById,
  getLocationImage,
  updateLocation,
  deleteLocation,
} = require("../controllers/locations.controller");
const authenticateToken = require("../middleware/auth.middleware");

const router = express.Router();

router.get("/", getLocations);
router.post("/", authenticateToken, createLocation);
router.put("/:id", authenticateToken, updateLocation);
router.get("/:id/image", getLocationImage);
router.delete("/:id", authenticateToken, deleteLocation);
router.get("/:id", getLocationById);

module.exports = router;