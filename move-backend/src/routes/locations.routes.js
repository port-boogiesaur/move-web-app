const express = require("express");

const {
  getLocations,
  createLocation,
  getLocationById,
} = require("../controllers/locations.controller");
const authenticateToken = require("../middleware/auth.middleware");

const router = express.Router();

router.get("/", getLocations);
router.post("/", authenticateToken, createLocation);
router.get("/:id", getLocationById);

module.exports = router;