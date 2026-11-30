const express = require("express");

const {
  createUser,
  getUsers,
  getUserCount,
} = require("../controllers/users.controller");

const router = express.Router();

router.post("/", createUser);
router.get("/count", getUserCount);
router.get("/", getUsers);

module.exports = router;