import { MongoClient } from "mongodb";

const mongoUri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || "village_ride";

const requiredCollections = [
  "profiles",
  "rides",
  "user_roles",
  "vehicles",
  "pricing_config",
];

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

if (!mongoUri) {
  console.error("Missing MONGODB_URI environment variable.");
  process.exit(1);
}

async function ensureCollections() {
  const client = new MongoClient(mongoUri);

  try {
    await client.connect();
    const db = client.db(dbName);
    const existingCollections = await db.listCollections({}, { nameOnly: true }).toArray();
    const existingNames = new Set(existingCollections.map((collection) => collection.name));

    for (const collectionName of requiredCollections) {
      if (existingNames.has(collectionName)) {
        console.log(`Collection already exists: ${collectionName}`);
        continue;
      }

      await db.createCollection(collectionName);
      console.log(`Created collection: ${collectionName}`);
    }

    // Ensure a default pricing document always exists.
    await db.collection("pricing_config").updateOne(
      { id: "1" },
      { $setOnInsert: pricingDefaults },
      { upsert: true }
    );
    console.log("Ensured pricing_config default document exists (id: 1)");

    console.log(`MongoDB initialization complete for database: ${dbName}`);
  } finally {
    await client.close();
  }
}

ensureCollections().catch((error) => {
  console.error("Failed to initialize MongoDB collections:", error);
  process.exit(1);
});
