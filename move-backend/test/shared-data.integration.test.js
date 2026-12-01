const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const app = require("../src/app");
const prisma = require("../src/config/prisma");

const suffix = randomUUID();
const emailFor = (role) => `move-integration-${role}-${suffix}@example.test`;
const users = {};
let server;
let baseUrl;
let activityType;
let location;
let activityId;
const createdLocationIds = [];
const createdActivityIds = [];
const createdTournamentIds = [];

const request = (path, { method = "GET", token, body } = {}) => fetch(`${baseUrl}/api${path}`, {
  method,
  headers: {
    ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  },
  body: body === undefined ? undefined : JSON.stringify(body),
});

const createAccount = async (role) => {
  const email = emailFor(role);
  const register = await request("/auth/register", {
    method: "POST",
    body: { name: `Integration ${role}`, email, password: "TestPass123!" },
  });
  assert.equal(register.status, 201);
  assert.equal((await register.json()).user.isAdmin, false);
  const login = await request("/auth/login", {
    method: "POST",
    body: { email, password: "TestPass123!" },
  });
  assert.equal(login.status, 200);
  users[role] = (await login.json()).token;
};

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  activityType = await prisma.activityType.create({ data: { name: `IT${suffix.slice(0, 8)}` } });
  location = await prisma.location.create({
    data: {
      name: `Integration Venue ${suffix}`,
      address: "Cebu City",
      latitude: 10.3157,
      longitude: 123.8854,
      type: "FACILITY",
      sports: [activityType.name.toLowerCase()],
    },
  });
});

after(async () => {
  if (activityId) await prisma.activity.deleteMany({ where: { id: activityId } });
  if (createdActivityIds.length) await prisma.activity.deleteMany({ where: { id: { in: createdActivityIds } } });
  if (createdTournamentIds.length) await prisma.tournament.deleteMany({ where: { id: { in: createdTournamentIds } } });
  await prisma.user.deleteMany({ where: { email: { in: Object.keys(users).map(emailFor) } } });
  if (createdLocationIds.length) await prisma.location.deleteMany({ where: { id: { in: createdLocationIds } } });
  if (location) await prisma.location.deleteMany({ where: { id: location.id } });
  if (activityType) await prisma.activityType.deleteMany({ where: { id: activityType.id } });
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await prisma.$disconnect();
});

test("shared database features survive refresh and enforce ownership", async () => {
  await createAccount("host");
  await createAccount("player");
  await createAccount("other");
  await createAccount("edit-admin");
  const adminUser = await prisma.user.findUnique({ where: { email: emailFor("edit-admin") } });
  await prisma.user.update({ where: { id: adminUser.id }, data: { isAdmin: true } });

  const createdCourtResponse = await request("/locations", {
    method: "POST",
    token: users.host,
    body: {
      name: `Owner Court ${suffix}`,
      address: `Minglanilla ${suffix}`,
      latitude: 10.3157,
      longitude: 123.8854,
      sports: ["pickleball"],
      courtCount: 2,
      bookingUrl: "https://example.test/book",
      rates: "₱100/hour",
      amenities: "Lighting",
    },
  });
  assert.equal(createdCourtResponse.status, 201);
  const createdCourt = await createdCourtResponse.json();
  assert.equal(createdCourt.image, null);
  createdLocationIds.push(createdCourt.id);
  assert.equal((await request(`/locations/${createdCourt.id}/image`)).status, 404);
  const unauthenticatedCourtEdit = await request(`/locations/${createdCourt.id}`, {
    method: "PUT",
    body: { name: "Unauthenticated edit" },
  });
  assert.equal(unauthenticatedCourtEdit.status, 401);
  const missingCourtEdit = await request(`/locations/${randomUUID()}`, {
    method: "PUT",
    token: users.host,
    body: { name: "Missing court" },
  });
  assert.equal(missingCourtEdit.status, 404);
  const uploadedImage = "data:image/jpeg;base64,/9j/2Q==";
  await prisma.location.update({ where: { id: location.id }, data: { image: uploadedImage } });
  const creatorCourtEdit = await request(`/locations/${createdCourt.id}`, {
    method: "PUT",
    token: users.host,
    body: { name: `Creator Edited Court ${suffix}`, image: uploadedImage },
  });
  assert.equal(creatorCourtEdit.status, 200);
  assert.equal((await creatorCourtEdit.json()).image, uploadedImage);
  const courtImageResponse = await request(`/locations/${createdCourt.id}/image`);
  assert.equal(courtImageResponse.status, 200);
  assert.equal(courtImageResponse.headers.get("content-type"), "image/jpeg");
  assert.equal((await courtImageResponse.arrayBuffer()).byteLength, Buffer.from("/9j/2Q==", "base64").length);
  const sampleCourtEdit = await request(`/locations/${createdCourt.id}`, {
    method: "PUT",
    token: users.host,
    body: { image: "move-sample:pickleball" },
  });
  assert.equal(sampleCourtEdit.status, 200);
  assert.equal((await sampleCourtEdit.json()).image, "move-sample:pickleball");
  const removeCourtImage = await request(`/locations/${createdCourt.id}`, {
    method: "PUT",
    token: users.host,
    body: { image: null },
  });
  assert.equal(removeCourtImage.status, 200);
  assert.equal((await removeCourtImage.json()).image, null);
  const restoreCourtSample = await request(`/locations/${createdCourt.id}`, {
    method: "PUT",
    token: users.host,
    body: { image: "move-sample:pickleball" },
  });
  assert.equal(restoreCourtSample.status, 200);
  const deniedCourtEdit = await request(`/locations/${createdCourt.id}`, {
    method: "PUT",
    token: users.other,
    body: { name: "Outsider edit" },
  });
  assert.equal(deniedCourtEdit.status, 403);
  const adminCourtEdit = await request(`/locations/${createdCourt.id}`, {
    method: "PUT",
    token: users["edit-admin"],
    body: { name: `Admin Edited Court ${suffix}`, createdById: "untrusted-owner" },
  });
  assert.equal(adminCourtEdit.status, 200);
  assert.equal((await prisma.location.findUnique({ where: { id: createdCourt.id } })).createdById, createdCourt.createdById);
  assert.equal((await (await request("/locations")).json()).find((row) => row.id === createdCourt.id).image, "move-sample:pickleball");
  assert.equal((await request("/locations/not-a-location/image")).status, 404);


  const playerUser = await prisma.user.findUnique({ where: { email: emailFor("player") } });
  const friendRequest = await request("/friends/request", {
    method: "POST",
    token: users.other,
    body: { userId: playerUser.id },
  });
  assert.equal(friendRequest.status, 201);
  const firstFriendRequest = (await (await request("/friends/requests", { token: users.player })).json())
    .incoming[0];
  assert.ok(firstFriendRequest.updatedAt);
  const declineFriend = await request(`/friends/requests/${firstFriendRequest.id}/decline`, {
    method: "PATCH",
    token: users.player,
  });
  assert.equal(declineFriend.status, 200);
  await new Promise((resolve) => setTimeout(resolve, 5));
  const resentFriendRequest = await request("/friends/request", {
    method: "POST",
    token: users.other,
    body: { userId: playerUser.id },
  });
  assert.equal(resentFriendRequest.status, 201);
  const resentRequestRow = (await (await request("/friends/requests", { token: users.player })).json())
    .incoming[0];
  assert.equal(resentRequestRow.id, firstFriendRequest.id);
  assert.notEqual(resentRequestRow.updatedAt, firstFriendRequest.updatedAt);

  const profileUpdate = await request("/profile", {
    method: "PATCH",
    token: users.player,
    body: { name: "Player Updated", skillLevel: "Intermediate", area: "Talisay", sport: "pickleball", isPrivate: true },
  });
  assert.equal(profileUpdate.status, 200);
  const profile = await (await request("/profile", { token: users.player })).json();
  assert.equal(profile.name, "Player Updated");
  assert.equal(profile.skillLevel, "Intermediate");
  assert.equal(profile.area, "Talisay");
  assert.equal(profile.isPrivate, true);

  const createActivity = await request("/activities", {
    method: "POST",
    token: users.host,
    body: {
      activityTypeId: activityType.id,
      locationId: location.id,
      title: "Integration Open Play",
      description: "Skill level: Any",
      date: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      startTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      maxParticipants: 2,
    },
  });
  assert.equal(createActivity.status, 201);
  const created = await createActivity.json();
  activityId = created.activity.id;
  assert.equal(created.activity.organizerId, (await prisma.user.findUnique({ where: { email: emailFor("host") } })).id);
  assert.equal(created.activity.status, "CONFIRMED");
  assert.equal(created.activity.image, null);

  const unauthenticatedActivityEdit = await request(`/activities/${activityId}`, {
    method: "PUT",
    body: { title: "Unauthenticated edit" },
  });
  assert.equal(unauthenticatedActivityEdit.status, 401);
  const missingActivityEdit = await request(`/activities/${randomUUID()}`, {
    method: "PUT",
    token: users.host,
    body: { title: "Missing activity" },
  });
  assert.equal(missingActivityEdit.status, 404);

  const hostJoin = await request(`/activity-participants/${activityId}/join`, { method: "POST", token: users.host });
  assert.equal(hostJoin.status, 400);
  const firstJoin = await request(`/activity-participants/${activityId}/join`, { method: "POST", token: users.player });
  assert.equal(firstJoin.status, 201);
  const participation = (await firstJoin.json()).participation;
  const duplicateJoin = await request(`/activity-participants/${activityId}/join`, { method: "POST", token: users.player });
  assert.equal(duplicateJoin.status, 409);

  const hostFeed = await (await request("/activities", { token: users.host })).json();
  const listed = hostFeed.find((row) => row.id === activityId);
  assert.equal(listed.status, "CONFIRMED");
  assert.equal(listed.location.image, `/locations/${location.id}/image`);
  assert.equal(listed.participants.some((row) => row.status === "PENDING"), true);
  assert.equal(listed.participants.find((row) => row.status === "PENDING").user.name, "Player Updated");

  const accept = await request(`/activity-participants/${participation.id}`, {
    method: "PATCH",
    token: users.host,
    body: { status: "ACCEPTED" },
  });
  assert.equal(accept.status, 200);
  const hostActivityEdit = await request(`/activities/${activityId}`, {
    method: "PUT",
    token: users.host,
    body: {
      title: "Host Edited Open Play",
      image: uploadedImage,
      organizerId: playerUser.id,
    },
  });
  assert.equal(hostActivityEdit.status, 200);
  const editedActivity = await hostActivityEdit.json();
  assert.equal(editedActivity.title, "Host Edited Open Play");
  assert.equal(editedActivity.image, `/activities/${activityId}/image`);
  assert.equal(editedActivity.organizerId, (await prisma.user.findUnique({ where: { email: emailFor("host") } })).id);
  assert.equal(editedActivity.acceptedParticipantCount, 1);
  const activityImageResponse = await request(`/activities/${activityId}/image`);
  assert.equal(activityImageResponse.status, 200);
  assert.equal((await activityImageResponse.arrayBuffer()).byteLength, Buffer.from("/9j/2Q==", "base64").length);
  assert.equal(
    (await (await request(`/activities/${activityId}`, { token: users.host })).json()).image,
    `/activities/${activityId}/image`,
  );
  const deniedParticipantEdit = await request(`/activities/${activityId}`, {
    method: "PUT",
    token: users.player,
    body: { title: "Participant edit" },
  });
  assert.equal(deniedParticipantEdit.status, 403);
  const deniedOutsiderActivityEdit = await request(`/activities/${activityId}`, {
    method: "PUT",
    token: users.other,
    body: { title: "Outsider edit" },
  });
  assert.equal(deniedOutsiderActivityEdit.status, 403);
  const adminActivityEdit = await request(`/activities/${activityId}`, {
    method: "PUT",
    token: users["edit-admin"],
    body: { title: "Admin Edited Open Play", image: "move-sample:pickleball" },
  });
  assert.equal(adminActivityEdit.status, 200);
  const adminEditedActivity = await adminActivityEdit.json();
  assert.equal(adminEditedActivity.acceptedParticipantCount, 1);
  assert.equal(adminEditedActivity.image, "move-sample:pickleball");
  assert.equal((await (await request("/activities", { token: users.host })).json()).find((row) => row.id === activityId).image, "move-sample:pickleball");
  assert.equal((await request("/activities/not-an-activity/image")).status, 404);
  const playerFeed = await (await request("/activities", { token: users.player })).json();
  assert.equal(playerFeed.find((row) => row.id === activityId).participants[0].status, "ACCEPTED");
  const publicActivityResponse = await request(`/activities/${activityId}`);
  assert.equal(publicActivityResponse.status, 200);
  const publicActivity = await publicActivityResponse.json();
  assert.equal(publicActivity.acceptedParticipantCount, 1, JSON.stringify(publicActivity));
  assert.equal(publicActivity.participants.some((row) => row.userId === participation.userId), false);

  const deniedDecision = await request(`/activity-participants/${participation.id}`, {
    method: "PATCH",
    token: users.other,
    body: { status: "DECLINED" },
  });
  assert.equal(deniedDecision.status, 403);
  const pendingForDecline = await request(`/activity-participants/${activityId}/join`, {
    method: "POST",
    token: users.other,
  });
  assert.equal(pendingForDecline.status, 201);
  const rejectedParticipation = (await pendingForDecline.json()).participation;
  const decline = await request(`/activity-participants/${rejectedParticipation.id}`, {
    method: "PATCH",
    token: users.host,
    body: { status: "DECLINED" },
  });
  assert.equal(decline.status, 200);
  assert.equal((await prisma.activityParticipant.findUnique({ where: { id: rejectedParticipation.id } })).status, "DECLINED");

  const groupMessage = await request(`/activities/${activityId}/messages`, {
    method: "POST",
    token: users.player,
    body: { content: "See you at the court" },
  });
  assert.equal(groupMessage.status, 201);
  const roomMessages = await (await request(`/activities/${activityId}/messages`, { token: users.host })).json();
  assert.equal(roomMessages.length, 1);
  assert.equal(roomMessages[0].content, "See you at the court");
  const outsiderRoom = await request(`/activities/${activityId}/messages`, { token: users.other });
  assert.equal(outsiderRoom.status, 404);

  const organizerLeave = await request(`/activity-participants/${activityId}/leave`, {
    method: "DELETE",
    token: users.host,
  });
  assert.equal(organizerLeave.status, 403);
  const leave = await request(`/activity-participants/${activityId}/leave`, {
    method: "DELETE",
    token: users.player,
  });
  assert.equal(leave.status, 200);
  assert.equal(await prisma.activityParticipant.findUnique({ where: { id: participation.id } }), null);
  assert.ok(await prisma.activity.findUnique({ where: { id: activityId } }));
  const playerRoomAfterLeave = await request(`/activities/${activityId}/messages`, { token: users.player });
  assert.equal(playerRoomAfterLeave.status, 404);
  const rejoin = await request(`/activity-participants/${activityId}/join`, {
    method: "POST",
    token: users.player,
  });
  assert.equal(rejoin.status, 201);
  const rejoinedParticipation = (await rejoin.json()).participation;
  assert.notEqual(rejoinedParticipation.id, participation.id);
  assert.equal(rejoinedParticipation.status, "PENDING");
  assert.equal((await request(`/activities/${activityId}`, { token: users.player })).status, 200);

  const missingCoordinates = await request("/locations", {
    method: "POST",
    token: users.host,
    body: {
      name: `Venue Without Coordinates ${suffix}`,
      address: "Minglanilla",
      sports: ["pickleball"],
    },
  });
  assert.equal(missingCoordinates.status, 400);

  const venueCreate = await request("/locations", {
    method: "POST",
    token: users.host,
    body: {
      name: `User Venue ${suffix}`,
      address: "Minglanilla",
      latitude: 10.24,
      longitude: 123.79,
      sports: ["pickleball"],
      courtCount: 2,
      bookingUrl: "https://example.test/book",
      rates: "₱300/hour",
      amenities: "Lighting",
    },
  });
  assert.equal(venueCreate.status, 201);
  const savedVenue = await venueCreate.json();
  createdLocationIds.push(savedVenue.id);
  assert.equal(savedVenue.createdById, (await prisma.user.findUnique({ where: { email: emailFor("host") } })).id);
  assert.equal(Number(savedVenue.latitude), 10.24);
  assert.equal(Number(savedVenue.longitude), 123.79);
  const venueListing = await (await request("/locations")).json();
  const listedVenue = venueListing.find((row) => row.id === savedVenue.id);
  assert.equal(Number(listedVenue.latitude), 10.24);
  assert.equal(Number(listedVenue.longitude), 123.79);

  const duplicateVenue = await request("/locations", {
    method: "POST",
    token: users.host,
    body: {
      name: `  user   venue ${suffix}  `,
      address: "  MINGLANILLA ",
      latitude: 10.24,
      longitude: 123.79,
      sports: ["pickleball"],
    },
  });
  assert.equal(duplicateVenue.status, 409);
  assert.equal((await duplicateVenue.json()).message, "This court already exists.");

  const sameNameDifferentAddress = await request("/locations", {
    method: "POST",
    token: users.host,
    body: {
      name: `User Venue ${suffix}`,
      address: "Talisay",
      latitude: 10.25,
      longitude: 123.81,
      sports: ["pickleball"],
    },
  });
  assert.equal(sameNameDifferentAddress.status, 201);
  createdLocationIds.push((await sameNameDifferentAddress.json()).id);

  const concurrentVenueBody = {
    name: `Concurrent Court ${suffix}`,
    address: "Cebu City",
    latitude: 10.31,
    longitude: 123.88,
    sports: ["pickleball"],
  };
  const concurrentVenueResponses = await Promise.all([
    request("/locations", { method: "POST", token: users.host, body: concurrentVenueBody }),
    request("/locations", { method: "POST", token: users.host, body: concurrentVenueBody }),
  ]);
  assert.deepEqual(concurrentVenueResponses.map((response) => response.status).sort(), [201, 409]);
  const concurrentVenue = await concurrentVenueResponses.find((response) => response.status === 201).json();
  createdLocationIds.push(concurrentVenue.id);

  const review = await request(`/locations/${location.id}/reviews`, {
    method: "PUT",
    token: users.player,
    body: { rating: 5, text: "Great", surface: "Hard court (acrylic)", photos: [] },
  });
  assert.equal(review.status, 200);
  const otherReview = await request(`/locations/${location.id}/reviews`);
  assert.equal((await otherReview.json()).length, 1);

  assert.equal((await request(`/favorites/${location.id}`, { method: "POST", token: users.player })).status, 204);
  const favorites = await (await request("/favorites", { token: users.player })).json();
  assert.equal(favorites.some((favorite) => favorite.locationId === location.id), true);

  const basketballType = await prisma.activityType.upsert({
    where: { name: "Basketball" },
    update: {},
    create: { name: "Basketball" },
  });
  const tournamentBody = {
    name: "Integration Tournament",
    activityTypeId: basketballType.id,
    locationId: location.id,
    gameFormat: "3 vs 3",
    description: "Integration tournament details",
    date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    registrationDeadline: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
    externalRegistrationUrl: "https://example.test/tournament",
    entryFee: 100,
    slots: 2,
  };
  const invalidFormat = await request("/tournaments", {
    method: "POST",
    token: users.host,
    body: { ...tournamentBody, gameFormat: "Mixed Doubles" },
  });
  assert.equal(invalidFormat.status, 400);
  const invalidUrl = await request("/tournaments", {
    method: "POST",
    token: users.host,
    body: { ...tournamentBody, externalRegistrationUrl: "javascript:alert(1)" },
  });
  assert.equal(invalidUrl.status, 400);

  const tournamentResponse = await request("/tournaments", {
    method: "POST",
    token: users.host,
    body: tournamentBody,
  });
  assert.equal(tournamentResponse.status, 201);
  const tournament = await tournamentResponse.json();
  createdTournamentIds.push(tournament.id);
  assert.equal(tournament.gameFormat, "3 vs 3");
  assert.equal(tournament.description, "Integration tournament details");
  assert.ok(tournament.registrationDeadline);
  assert.equal(tournament.externalRegistrationUrl, "https://example.test/tournament");

  const tournamentId = tournament.id;
  assert.equal((await request(`/tournaments/${tournamentId}/tracking`, { method: "POST", token: users.player })).status, 201);
  assert.equal((await request(`/tournaments/${tournamentId}/tracking`, { method: "POST", token: users.player })).status, 409);
  assert.equal((await request(`/tournaments/${tournamentId}/tracking`, { method: "POST", token: users.other })).status, 201);
  assert.equal((await request(`/tournaments/${tournamentId}/tracking`, { method: "POST", token: users.host })).status, 201);
  const listedTournament = (await (await request("/tournaments", { token: users.player })).json())
    .find((item) => item.id === tournamentId);
  assert.equal(listedTournament.gameFormat, "3 vs 3");
  assert.equal(listedTournament.registrations.length, 3);

  const noLinkTournamentResponse = await request("/tournaments", {
    method: "POST",
    token: users.host,
    body: {
      ...tournamentBody,
      name: "Integration Tournament Without Link",
      gameFormat: "5 vs 5",
      externalRegistrationUrl: null,
    },
  });
  assert.equal(noLinkTournamentResponse.status, 201);
  const noLinkTournament = await noLinkTournamentResponse.json();
  createdTournamentIds.push(noLinkTournament.id);
  assert.equal(noLinkTournament.externalRegistrationUrl, null);

  const play = await request("/plays", {
    method: "POST",
    token: users.player,
    body: { sport: activityType.name, date: new Date().toISOString().slice(0, 10) },
  });
  assert.equal(play.status, 201);
  const plays = await (await request("/plays", { token: users.player })).json();
  assert.equal(plays.some((row) => row.sport === activityType.name.toLowerCase()), true);
});

test("location deletion enforces ownership, admin access, and related-data protection", async () => {
  await createAccount("admin");
  const normalProfile = await (await request("/profile", { token: users.host })).json();
  assert.equal(normalProfile.isAdmin, false);
  const attemptedAdminUpdate = await request("/profile", {
    method: "PATCH",
    token: users.player,
    body: { isAdmin: true },
  });
  assert.equal(attemptedAdminUpdate.status, 400);
  assert.equal((await prisma.user.findUnique({ where: { email: emailFor("player") } })).isAdmin, false);

  await prisma.user.update({
    where: { email: emailFor("admin") },
    data: { isAdmin: true },
  });
  const adminLogin = await request("/auth/login", {
    method: "POST",
    body: { email: emailFor("admin"), password: "TestPass123!" },
  });
  assert.equal(adminLogin.status, 200);
  const adminLoginBody = await adminLogin.json();
  assert.equal(adminLoginBody.user.isAdmin, true);
  users.admin = adminLoginBody.token;
  const currentUser = await request("/auth/me", { token: users.admin });
  assert.equal((await currentUser.json()).isAdmin, true);
  assert.equal((await (await request("/profile", { token: users.admin })).json()).isAdmin, true);

  const createVenue = async (token, name) => {
    const response = await request("/locations", {
      method: "POST",
      token,
      body: {
        name: `${name} ${suffix}`,
        address: "Cebu City",
        latitude: 10.3157,
        longitude: 123.8854,
        sports: ["pickleball"],
      },
    });
    assert.equal(response.status, 201);
    const venue = await response.json();
    createdLocationIds.push(venue.id);
    return venue;
  };

  const ownerCourt = await createVenue(users.host, "Owner Court");
  assert.equal((await request(`/locations/${ownerCourt.id}`, { method: "DELETE" })).status, 401);
  assert.equal((await request(`/locations/${ownerCourt.id}`, { method: "DELETE", token: users.player })).status, 403);
  assert.equal((await prisma.location.findUnique({ where: { id: ownerCourt.id } })).id, ownerCourt.id);
  assert.equal((await request(`/locations/${ownerCourt.id}`, { method: "DELETE", token: users.host })).status, 204);
  assert.equal((await prisma.location.findUnique({ where: { id: ownerCourt.id } })), null);

  const adminCourt = await createVenue(users.host, "Admin Court");
  assert.equal((await request(`/locations/${adminCourt.id}`, { method: "DELETE", token: users.admin })).status, 204);
  assert.equal((await prisma.location.findUnique({ where: { id: adminCourt.id } })), null);

  const reviewCourt = await createVenue(users.host, "Reviewed Court");
  const player = await prisma.user.findUnique({ where: { email: emailFor("player") } });
  await prisma.review.create({
    data: { locationId: reviewCourt.id, userId: player.id, rating: 5 },
  });
  await prisma.favorite.create({
    data: { locationId: reviewCourt.id, userId: player.id },
  });
  const blockedReviewDelete = await request(`/locations/${reviewCourt.id}`, {
    method: "DELETE",
    token: users.host,
  });
  assert.equal(blockedReviewDelete.status, 409);
  assert.equal(await prisma.review.count({ where: { locationId: reviewCourt.id } }), 1);
  assert.equal(await prisma.favorite.count({ where: { locationId: reviewCourt.id } }), 1);

  const blockedActivityDelete = await request(`/locations/${location.id}`, {
    method: "DELETE",
    token: users.admin,
  });
  assert.equal(blockedActivityDelete.status, 409);
  assert.equal(await prisma.activity.count({ where: { locationId: location.id } }), 1);
  assert.equal(await prisma.tournament.count({ where: { locationId: location.id } }), createdTournamentIds.length);
});

test("Open Play deletion enforces organizer/admin access and preserves activity history", async () => {
  const createActivity = async (title) => {
    const startTime = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const response = await request("/activities", {
      method: "POST",
      token: users.host,
      body: {
        activityTypeId: activityType.id,
        locationId: location.id,
        title,
        date: startTime,
        startTime,
        maxParticipants: 4,
      },
    });
    assert.equal(response.status, 201);
    const activity = (await response.json()).activity;
    createdActivityIds.push(activity.id);
    return activity;
  };

  const host = await prisma.user.findUnique({ where: { email: emailFor("host") } });
  const player = await prisma.user.findUnique({ where: { email: emailFor("player") } });
  const other = await prisma.user.findUnique({ where: { email: emailFor("other") } });
  const organizerActivity = await createActivity("Organizer Delete Test");
  await prisma.activityParticipant.create({
    data: { activityId: organizerActivity.id, userId: player.id, status: "PENDING" },
  });
  await prisma.invitation.create({
    data: {
      activityId: organizerActivity.id,
      senderId: host.id,
      receiverId: other.id,
      status: "PENDING",
    },
  });
  await prisma.activityMessage.create({
    data: { activityId: organizerActivity.id, senderId: host.id, content: "Activity-scoped message" },
  });
  await prisma.bookingProof.create({
    data: { activityId: organizerActivity.id, fileUrl: "https://example.test/proof", status: "PENDING" },
  });
  const playLog = await prisma.playLog.create({
    data: {
      userId: player.id,
      sport: "pickleball",
      date: new Date(),
      activityId: organizerActivity.id,
    },
  });

  assert.equal((await request(`/activities/${organizerActivity.id}`, { method: "DELETE" })).status, 401);
  assert.equal((await request(`/activities/${organizerActivity.id}`, {
    method: "DELETE",
    token: users.other,
  })).status, 403);
  assert.ok(await prisma.activity.findUnique({ where: { id: organizerActivity.id } }));

  assert.equal((await request(`/activities/${organizerActivity.id}`, {
    method: "DELETE",
    token: users.host,
  })).status, 204);
  assert.equal(await prisma.activity.findUnique({ where: { id: organizerActivity.id } }), null);
  assert.equal((await (await request("/activities", { token: users.host })).json())
    .some((activity) => activity.id === organizerActivity.id), false);
  assert.equal((await request(`/activities/${organizerActivity.id}`, { token: users.host })).status, 404);
  assert.equal(await prisma.activityParticipant.count({ where: { activityId: organizerActivity.id } }), 0);
  assert.equal(await prisma.invitation.count({ where: { activityId: organizerActivity.id } }), 0);
  assert.equal(await prisma.activityMessage.count({ where: { activityId: organizerActivity.id } }), 0);
  assert.equal(await prisma.bookingProof.findUnique({ where: { activityId: organizerActivity.id } }), null);
  assert.equal((await prisma.playLog.findUnique({ where: { id: playLog.id } })).activityId, null);

  const adminActivity = await createActivity("Admin Delete Test");
  assert.equal((await request(`/activities/${adminActivity.id}`, {
    method: "DELETE",
    token: users.admin,
  })).status, 204);
  assert.equal(await prisma.activity.findUnique({ where: { id: adminActivity.id } }), null);
  assert.equal((await (await request("/activities", { token: users.host })).json())
    .some((activity) => activity.id === adminActivity.id), false);
});
