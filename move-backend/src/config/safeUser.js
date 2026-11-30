// Public fields that are safe to send to the browser.
const safeUser = {
  select: {
    id: true,
    name: true,
    profilePicture: true,
    bio: true,
  },
};

module.exports = safeUser;
