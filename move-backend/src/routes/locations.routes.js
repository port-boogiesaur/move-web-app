const express = require("express");

const {
  getLocations,
  createLocation,
  getLocationById,
  deleteLocation,
} = require("../controllers/locations.controller");
const authenticateToken = require("../middleware/auth.middleware");

const router = express.Router();

router.get("/", getLocations);
router.post("/", authenticateToken, createLocation);
router.delete("/:id", authenticateToken, deleteLocation);
router.get("/:id", getLocationById);

module.exports = router;