const express = require("express");
const authenticateToken = require("../middleware/auth.middleware");
const { getProfile, updateProfile } = require("../controllers/profile.controller");

const router = express.Router();
router.use(authenticateToken);
router.get("/", getProfile);
router.patch("/", updateProfile);

module.exports = router;
