const express = require("express");

const {
  createActivity,
  getActivities,
  getActivityById,
  deleteActivity,
} = require("../controllers/activities.controller");

const authenticateToken = require("../middleware/auth.middleware");
const optionalAuth = require("../middleware/optionalAuth.middleware");

const router = express.Router();

// Protected: user must be logged in to create an activity
router.post("/", authenticateToken, createActivity);
router.delete("/:activityId", authenticateToken, deleteActivity);

// Public: anyone can browse activities
router.get("/", optionalAuth, getActivities);

router.get("/:activityId", optionalAuth, getActivityById);

module.exports = router;