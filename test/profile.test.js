import test from "node:test";
import assert from "node:assert/strict";
import pool from "../config/db.js";
import { addUserProfile, getProfileByUserId, updateUserProfile } from "../services/profile.service.js";

let mockUserId;

// Setup: create a temporary user
test("Setup user", async () => {
  const res = await pool.query(
    `INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING user_id`,
    ["testuser@example.com", "hashedpassword"]
  );
  mockUserId = res.rows[0].user_id;
  assert.ok(mockUserId, "User should be created");
});

// Test 1: Add new profile
test("Add new user profile", async () => {
  const profileData = {
    first_name: "John",
    last_name: "Doe",
    date_of_birth: "2000-01-01",
    phone_number: "0412345678"
  };

  await addUserProfile(mockUserId, profileData.first_name, profileData.last_name, profileData.date_of_birth, profileData.phone_number);

  const profile = await getProfileByUserId(mockUserId);
  assert.ok(profile, "Profile should exist");
  assert.strictEqual(profile.first_name, profileData.first_name);
  assert.strictEqual(profile.last_name, profileData.last_name);
  assert.strictEqual(profile.date_of_birth.toISOString().split("T")[0], profileData.date_of_birth);
  assert.strictEqual(profile.phone_number, profileData.phone_number);
});

// Test 2: Update existing profile
test("Update existing user profile", async () => {
  const updatedData = {
    first_name: "Jane",
    last_name: "Smith",
    date_of_birth: "1995-05-05",
    phone_number: "0498765432"
  };

  await updateUserProfile(mockUserId, updatedData.first_name, updatedData.last_name, updatedData.date_of_birth, updatedData.phone_number);

  const profile = await getProfileByUserId(mockUserId);
  assert.strictEqual(profile.first_name, updatedData.first_name);
  assert.strictEqual(profile.last_name, updatedData.last_name);
  assert.strictEqual(profile.date_of_birth.toISOString().split("T")[0], updatedData.date_of_birth);
  assert.strictEqual(profile.phone_number, updatedData.phone_number);
});

// Test 3: Re-add profile should update
test("Re-add profile updates existing record", async () => {
  const newData = {
    first_name: "Alice",
    last_name: "Wonder",
    date_of_birth: "1999-12-12",
    phone_number: "0400123456"
  };

  await addUserProfile(mockUserId, newData.first_name, newData.last_name, newData.date_of_birth, newData.phone_number);

  const profile = await getProfileByUserId(mockUserId);
  assert.strictEqual(profile.first_name, newData.first_name);
  assert.strictEqual(profile.last_name, newData.last_name);
});

// Cleanup
test("Cleanup user and profile", async () => {
  await pool.query(`DELETE FROM user_profiles WHERE user_id = $1`, [mockUserId]);
  await pool.query(`DELETE FROM users WHERE user_id = $1`, [mockUserId]);
});
