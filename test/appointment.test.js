import test from "node:test";
import assert from "node:assert/strict";
import { createAppointment, getAppointmentsByUser, cancelAppointment } from "../services/appointment.service.js";

// Mock user and data
const mockUserId = 1;
const mockDesc = "Test Appointment";
const mockDate = new Date();
mockDate.setDate(mockDate.getDate() + 1); // future date

test("Create a new appointment", async (t) => {
  const appointment = await createAppointment(mockUserId, mockDesc, mockDate.toISOString().split('T')[0]);
  assert.ok(appointment.appointment_id, "Appointment should have an ID");
  assert.strictEqual(appointment.appointment_description, mockDesc);
  assert.strictEqual(
    new Date(appointment.appointment_date).toDateString(),
    mockDate.toDateString()
  );
});

test("Get appointments by user", async (t) => {
  const appointments = await getAppointmentsByUser(mockUserId);
  assert.ok(Array.isArray(appointments), "Should return an array");
  assert.ok(
    appointments.some(a => a.appointment_description === mockDesc),
    "Appointments should include the newly created one"
  );
});


