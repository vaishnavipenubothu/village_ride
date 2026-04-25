import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { MongoClient } from "mongodb";

dotenv.config();

const app = express();
const port = Number(process.env.API_PORT || 3001);
const mongoUri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || "village_ride";

if (!mongoUri) {
  throw new Error("Missing MONGODB_URI environment variable");
}

app.use(cors());
app.use(express.json());

const client = new MongoClient(mongoUri);
let db;

const pricingDefaults = {
  id: "1",
  base_fare: 30,
  rate_per_km: 20,
  night_multiplier: 1,
  evening_multiplier: 1,
  rain_multiplier: 1.3,
  storm_multiplier: 1.5,
  updated_at: new Date().toISOString(),
};

function toPublicUser(userDoc) {
  return { id: userDoc._id, email: userDoc.email };
}

function sanitizeRide(rideDoc) {
  const { _id, ...rest } = rideDoc;
  return { id: _id, ...rest };
}

async function ensureDefaultPricingConfig() {
  await db.collection("pricing_config").updateOne(
    { id: "1" },
    { $setOnInsert: pricingDefaults },
    { upsert: true }
  );
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/auth/session", async (_req, res) => {
  const session = await db.collection("sessions").findOne({ id: "current" });
  if (!session?.user_id) {
    return res.json({ session: null });
  }

  const user = await db.collection("profiles").findOne({ _id: session.user_id });
  if (!user) {
    return res.json({ session: null });
  }

  return res.json({ session: { user: toPublicUser(user) } });
});

app.post("/api/auth/signup", async (req, res) => {
  const { email, password, fullName, role, vehicleDetails } = req.body;
  if (!email || !password || !fullName || !role) {
    return res.status(400).json({ message: "Missing required fields" });
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  const existingUser = await db.collection("profiles").findOne({ email: normalizedEmail });
  if (existingUser) {
    return res.status(409).json({ message: "User already registered" });
  }

  const userId = `user_${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
  await db.collection("profiles").insertOne({
    _id: userId,
    email: normalizedEmail,
    password,
    full_name: fullName,
    created_at: new Date().toISOString(),
  });

  await db.collection("user_roles").updateOne(
    { user_id: userId },
    { $set: { user_id: userId, role } },
    { upsert: true }
  );

  if (role === "driver" && vehicleDetails) {
    await db.collection("vehicles").updateOne(
      { user_id: userId },
      { $set: { user_id: userId, ...vehicleDetails, created_at: new Date().toISOString() } },
      { upsert: true }
    );
  }

  await db.collection("sessions").updateOne(
    { id: "current" },
    { $set: { id: "current", user_id: userId } },
    { upsert: true }
  );

  return res.status(201).json({ user: { id: userId, email: normalizedEmail } });
});

app.post("/api/auth/signin", async (req, res) => {
  const { email, password, role, vehicleDetails } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "Missing credentials" });
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  const user = await db.collection("profiles").findOne({ email: normalizedEmail });
  if (!user || user.password !== password) {
    return res.status(401).json({ message: "Invalid login" });
  }

  await db.collection("sessions").updateOne(
    { id: "current" },
    { $set: { id: "current", user_id: user._id } },
    { upsert: true }
  );

  // If driver signs in with vehicle details, keep vehicles collection updated.
  if (role === "driver" && vehicleDetails) {
    const hasVehicleData =
      String(vehicleDetails.vehicle_type || "").trim() ||
      String(vehicleDetails.vehicle_model || "").trim() ||
      String(vehicleDetails.vehicle_number || "").trim();

    if (hasVehicleData) {
      await db.collection("vehicles").updateOne(
        { user_id: user._id },
        {
          $set: {
            user_id: user._id,
            vehicle_type: String(vehicleDetails.vehicle_type || "").trim(),
            vehicle_model: String(vehicleDetails.vehicle_model || "").trim(),
            vehicle_number: String(vehicleDetails.vehicle_number || "").trim(),
            updated_at: new Date().toISOString(),
          },
          $setOnInsert: { created_at: new Date().toISOString() },
        },
        { upsert: true }
      );
    }
  }

  return res.json({ user: toPublicUser(user) });
});

app.post("/api/auth/signout", async (_req, res) => {
  await db.collection("sessions").updateOne(
    { id: "current" },
    { $set: { id: "current", user_id: null } },
    { upsert: true }
  );
  return res.status(204).send();
});

app.get("/api/roles/:userId", async (req, res) => {
  const role = await db.collection("user_roles").findOne({ user_id: req.params.userId });
  return res.json({ role: role?.role ?? null });
});

app.get("/api/rides", async (req, res) => {
  const { riderId, driverId, status } = req.query;
  const filter = {};
  if (riderId) filter.rider_id = String(riderId);
  if (driverId) filter.driver_id = String(driverId);
  if (status) filter.status = String(status);

  const rides = await db.collection("rides").find(filter).sort({ created_at: -1 }).toArray();
  return res.json({ rides: rides.map(sanitizeRide) });
});

app.post("/api/rides", async (req, res) => {
  const payload = req.body;
  const rideId = `ride_${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;

  const ride = {
    _id: rideId,
    rider_id: payload.rider_id,
    driver_id: null,
    pickup_location: payload.pickup_location,
    destination: payload.destination,
    distance_km: payload.distance_km,
    base_fare: payload.base_fare,
    time_multiplier: payload.time_multiplier,
    weather_multiplier: payload.weather_multiplier,
    final_fare: payload.final_fare,
    weather_condition: payload.weather_condition,
    otp_code: payload.otp_code,
    status: payload.status,
    rating: payload.rating ?? null,
    created_at: new Date().toISOString(),
  };

  await db.collection("rides").insertOne(ride);
  return res.status(201).json({ ride: sanitizeRide(ride) });
});

app.patch("/api/rides/:rideId", async (req, res) => {
  const patch = { ...req.body };
  delete patch.id;
  delete patch._id;

  const result = await db.collection("rides").findOneAndUpdate(
    { _id: req.params.rideId },
    { $set: patch },
    { returnDocument: "after" }
  );

  if (!result) {
    return res.status(404).json({ message: "Ride not found" });
  }

  return res.json({ ride: sanitizeRide(result) });
});

app.get("/api/pricing-config", async (_req, res) => {
  const pricing = await db.collection("pricing_config").findOne({ id: "1" });
  if (!pricing) {
    await db.collection("pricing_config").insertOne(pricingDefaults);
    return res.json({ pricing: pricingDefaults });
  }
  return res.json({ pricing });
});

app.patch("/api/pricing-config", async (req, res) => {
  const patch = { ...req.body, updated_at: new Date().toISOString() };
  const result = await db.collection("pricing_config").findOneAndUpdate(
    { id: "1" },
    { $set: patch, $setOnInsert: { id: "1" } },
    { upsert: true, returnDocument: "after" }
  );
  return res.json({ pricing: result });
});

async function start() {
  await client.connect();
  db = client.db(dbName);
  await ensureDefaultPricingConfig();
  app.listen(port, () => {
    console.log(`Mongo API running at http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start API:", error);
  process.exit(1);
});
