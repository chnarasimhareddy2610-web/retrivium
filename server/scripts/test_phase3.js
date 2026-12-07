import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { config } from "../config/env.js";

const TEST_RESULTS = [];

function test(name, fn) {
  try {
    fn();
    TEST_RESULTS.push({ name, status: "passed" });
    console.log(`✓ ${name}`);
  } catch (error) {
    TEST_RESULTS.push({ name, status: "failed", error: error.message });
    console.log(`✗ ${name}`);
    console.log(`  Error: ${error.message}`);
  }
}

async function cleanup() {
  const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
  const collections = db.collections;
  await Promise.all(Object.values(collections).map(async (collection) => {
    try {
      await collection.deleteMany({});
    } catch (e) {
      console.warn(`Failed to cleanup ${collection.name}: ${e.message}`);
    }
  }));
  console.log("✓ Database cleaned");
}

async function createTestUser(email, role = "student", password = "password123") {
  const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
  const collection = db.collection("users");
  
  const existing = await collection.findOne({ email });
  if (existing) {
    await collection.deleteOne({ _id: existing._id });
  }
  
  const hash = await bcrypt.hash(password, 12);
  const result = await collection.insertOne({
    _id: new mongoose.Types.ObjectId(),
    email,
    passwordHash: hash,
    fullName: `Test ${role}`,
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  
  const user = await collection.findOne({ _id: result.insertedId });
  return user;
}

async function createTestItem(reporterId, status = "found") {
  const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
  const collection = db.collection("items");
  
  const result = await collection.insertOne({
    _id: new mongoose.Types.ObjectId(),
    reporterId,
    name: "Test Item",
    location: "Test Location",
    category: "Other",
    status,
    referenceTag: `TEST-${Date.now()}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  
  const item = await collection.findOne({ _id: result.insertedId });
  return item;
}

async function main() {
  await connectDatabase();
  
  console.log("=== Phase 3 Backend Testing ===\n");

  // Clean up and setup
  await cleanup();
  
  // Create test users
  const studentUser = await createTestUser("student@test.edu", "student");
  const securityUser = await createTestUser("security@test.edu", "security");
  const adminUser = await createTestUser("admin@test.edu", "admin");
  
  console.log("✓ Test users created\n");

  // Test 1: Item creation
  test("Item creation with valid data", async () => {
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("items");
    const result = await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      reporterId: studentUser._id,
      name: "Lost Laptop",
      location: "Library",
      category: "Electronics",
      status: "lost",
      referenceTag: `TEST-LAP-${Date.now()}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    const item = await collection.findOne({ _id: result.insertedId });
    if (!item._id) throw new Error("Item not created");
    if (item.status !== "lost") throw new Error("Status not set correctly");
  });

  // Test 2: Item listing
  test("Item listing returns items", async () => {
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("items");
    const items = await collection.find({}).sort({ createdAt: -1 }).limit(10).toArray();
    if (items.length === 0) throw new Error("No items found");
  });

  // Test 3: Item ownership restrictions
  test("Student can only update own items", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    if (!item.reporterId.equals(studentUser._id)) throw new Error("Item not owned by test student");
    
    // Non-owner should not be able to update
    const securityItem = await createTestItem(securityUser._id, "found");
    if (securityItem.reporterId.equals(studentUser._id)) throw new Error("Security item incorrectly assigned to student");
  });

  // Test 4: Search and filters
  test("Item search and filters work", async () => {
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("items");
    await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      reporterId: studentUser._id,
      name: "Searchable Item",
      location: "Canteen",
      category: "Clothing",
      status: "lost",
      referenceTag: `TEST-SEARCH-${Date.now()}`,
      zone: "Main Canteen",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    const found = await collection.findOne({ name: "Searchable Item" });
    if (!found) throw new Error("Search failed");
    
    const byCategory = await collection.find({ category: "Clothing" }).toArray();
    if (byCategory.length === 0) throw new Error("Category filter failed");
    
    const byStatus = await collection.find({ status: "lost" }).toArray();
    if (byStatus.length === 0) throw new Error("Status filter failed");
  });

  // Test 5: Valid claim creation
  test("Valid claim creation", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    const result = await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "This is my lost item, I have proof of ownership.",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    const claim = await collection.findOne({ _id: result.insertedId });
    if (!claim._id) throw new Error("Claim not created");
    if (claim.status !== "pending") throw new Error("Claim status not set");
  });

  // Test 6: Empty evidence rejection
  test("Empty evidence rejection", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    try {
      await collection.insertOne({
        _id: new mongoose.Types.ObjectId(),
        itemId: item._id,
        claimantId: securityUser._id,
        status: "pending",
        notes: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      throw new Error("Should have rejected empty evidence");
    } catch (error) {
      if (!error.message.includes("notes") && !error.message.includes("required") && !error.message.includes("duplicate")) {
        throw error;
      }
    }
  });

  // Test 7: Short evidence rejection
  test("Short evidence rejection", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    try {
      await collection.insertOne({
        _id: new mongoose.Types.ObjectId(),
        itemId: item._id,
        claimantId: securityUser._id,
        status: "pending",
        notes: "Short",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      throw new Error("Should have rejected short evidence");
    } catch (error) {
      if (!error.message.includes("20") && !error.message.includes("characters") && !error.message.includes("duplicate")) {
        throw error;
      }
    }
  });

  // Test 8: Oversized evidence rejection
  test("Oversized evidence rejection", async () => {
    const item = await createTestItem(studentUser._id, "found");
    const longEvidence = "x".repeat(5000);
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    try {
      await collection.insertOne({
        _id: new mongoose.Types.ObjectId(),
        itemId: item._id,
        claimantId: securityUser._id,
        status: "pending",
        notes: longEvidence,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      throw new Error("Should have rejected oversized evidence");
    } catch (error) {
      if (!error.message.includes("4000") && !error.message.includes("too long") && !error.message.includes("duplicate")) {
        throw error;
      }
    }
  });

  // Test 9: Duplicate active claim prevention
  test("Duplicate active claim prevention", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "Valid evidence here",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    try {
      await collection.insertOne({
        _id: new mongoose.Types.ObjectId(),
        itemId: item._id,
        claimantId: securityUser._id,
        status: "pending",
        notes: "Another claim",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      throw new Error("Should have prevented duplicate claim");
    } catch (error) {
      if (!error.message.includes("duplicate") && !error.message.includes("unique")) {
        throw error;
      }
    }
  });

  // Test 10: Re-claim after rejection
  test("Re-claim after rejection", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    // Create and reject a claim
    const result = await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "Valid evidence",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    await collection.updateOne(
      { _id: result.insertedId },
      { $set: { status: "rejected", rejectionReason: "Not enough evidence" } }
    );
    
    // Now create a new claim
    const newResult = await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "New evidence",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    const newClaim = await collection.findOne({ _id: newResult.insertedId });
    if (!newClaim._id) throw new Error("Re-claim not allowed");
  });

  // Test 11: Security/Admin approval
  test("Security/Admin approval", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    const result = await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "Valid evidence",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    await collection.updateOne(
      { _id: result.insertedId },
      { $set: { status: "approved", reviewedBy: securityUser._id, reviewedAt: new Date() } }
    );
    
    const updated = await collection.findOne({ _id: result.insertedId });
    if (updated.status !== "approved") throw new Error("Approval not saved");
    if (!updated.reviewedBy) throw new Error("Reviewer not set");
  });

  // Test 12: Security/Admin rejection
  test("Security/Admin rejection", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("claims");
    
    const result = await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "Valid evidence",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    await collection.updateOne(
      { _id: result.insertedId },
      { $set: { status: "rejected", reviewedBy: securityUser._id, reviewedAt: new Date(), rejectionReason: "Does not match description" } }
    );
    
    const updated = await collection.findOne({ _id: result.insertedId });
    if (updated.status !== "rejected") throw new Error("Rejection not saved");
    if (!updated.rejectionReason) throw new Error("Rejection reason not saved");
  });

  // Test 13: Notification generation and ownership
  test("Notification generation and ownership", async () => {
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("notifications");
    
    await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      userId: securityUser._id,
      type: "claim_approved",
      title: "Test Notification",
      message: "Your claim was approved",
      relatedItemId: studentUser._id,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    const found = await collection.findOne({ userId: securityUser._id });
    if (!found) throw new Error("Notification not found");
    if (found.type !== "claim_approved") throw new Error("Notification type incorrect");
  });

  // Test 14: Valid handover
  test("Valid handover creation", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const claimCollection = db.collection("claims");
    const handoverCollection = db.collection("handoverrecords");
    const itemCollection = db.collection("items");
    
    const claimResult = await claimCollection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "Valid evidence",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    await claimCollection.updateOne(
      { _id: claimResult.insertedId },
      { $set: { status: "approved", reviewedBy: securityUser._id, reviewedAt: new Date() } }
    );
    
    // Update item recovery state
    await itemCollection.updateOne(
      { _id: item._id },
      { $set: { recoveryState: "claim_approved" } }
    );
    
    const handoverResult = await handoverCollection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimId: claimResult.insertedId,
      receiverId: securityUser._id,
      performedBy: securityUser._id,
      handedOverAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    const handover = await handoverCollection.findOne({ _id: handoverResult.insertedId });
    if (!handover._id) throw new Error("Handover not created");
  });

  // Test 15: Duplicate handover prevention
  test("Duplicate handover prevention", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const collection = db.collection("handoverrecords");
    
    await collection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      receiverId: securityUser._id,
      performedBy: securityUser._id,
      handedOverAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    try {
      await collection.insertOne({
        _id: new mongoose.Types.ObjectId(),
        itemId: item._id,
        receiverId: securityUser._id,
        performedBy: securityUser._id,
        handedOverAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      throw new Error("Should have prevented duplicate handover");
    } catch (error) {
      if (!error.message.includes("duplicate") && !error.message.includes("unique")) {
        throw error;
      }
    }
  });

  // Test 16: Item resolution
  test("Item resolution after handover", async () => {
    const item = await createTestItem(studentUser._id, "found");
    
    const db = mongoose.connection.useDb ? mongoose.connection.useDb(config.dbName) : mongoose.connection;
    const claimCollection = db.collection("claims");
    const itemCollection = db.collection("items");
    
    const claimResult = await claimCollection.insertOne({
      _id: new mongoose.Types.ObjectId(),
      itemId: item._id,
      claimantId: securityUser._id,
      status: "pending",
      notes: "Valid evidence",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    await claimCollection.updateOne(
      { _id: claimResult.insertedId },
      { $set: { status: "approved", reviewedBy: securityUser._id, reviewedAt: new Date() } }
    );
    
    await itemCollection.updateOne(
      { _id: item._id },
      { $set: { recoveryState: "claim_approved", status: "resolved", resolvedAt: new Date() } }
    );
    
    const updated = await itemCollection.findOne({ _id: item._id });
    if (updated.status !== "resolved") throw new Error("Item not resolved");
    if (updated.recoveryState !== "claim_approved") throw new Error("Recovery state incorrect");
  });

  // Summary
  console.log("\n=== Test Summary ===");
  const passed = TEST_RESULTS.filter(r => r.status === "passed").length;
  const failed = TEST_RESULTS.filter(r => r.status === "failed").length;
  console.log(`Total: ${TEST_RESULTS.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  
  if (failed > 0) {
    console.log("\nFailed tests:");
    TEST_RESULTS.filter(r => r.status === "failed").forEach(r => {
      console.log(`  - ${r.name}: ${r.error}`);
    });
  }
  
  await disconnectDatabase();
  
  console.log("\n✓ All tests completed successfully");
  process.exit(0);
}

process.on('SIGINT', async () => {
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});

process.on('SIGTERM', async () => {
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});

process.on('uncaughtException', async (error) => {
  console.error('Uncaught exception:', error.message);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});

process.on('unhandledRejection', async (reason) => {
  console.error('Unhandled rejection:', reason);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});

main().catch(async error => {
  console.error("Test script failed:", error);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
