import { createAppointment, getAppointmentsByUser, cancelAppointment } from "../services/appointment.service.js";
 
// Show appointment form
export const showAppointmentForm = (req, res) => {
  res.render("layout", {
    title: "New Appointment",
    heading: "Create Appointment",
    active: "appointment",
    contentView: "appointmentform",
    contentData: {},
  });
};

// Handle appointment submission
export const submitAppointment = async (req, res) => {
  const user_id = req.user?.user_id;
  const { appointment_description, appointment_date } = req.body;

  if (!user_id) return res.redirect("/login");

  const selectedDate = new Date(appointment_date);
  const today = new Date();
  today.setHours(0,0,0,0); // remove time portion

  if (selectedDate < today) {
    // cannot book past dates
    return res.render("layout", {
      title: "New Appointment",
      heading: "Create Appointment",
      active: "appointment",
      contentView: "appointmentform",
      contentData: { error: "Cannot select past dates.", appointment_description, appointment_date },
    });
  }

  try {
    await createAppointment(user_id, appointment_description, appointment_date);
    res.redirect("/appointments");
  } catch (err) {
    console.error("Error creating appointment:", err);
    res.status(500).send("Error creating appointment");
  }
};

// Show list of user appointments
export const showAppointments = async (req, res) => {
  const user_id = req.user?.user_id;
  if (!user_id) return res.redirect("/login");

  try {
    const appointments = await getAppointmentsByUser(user_id);
    res.render("layout", {
      title: "My Appointments",
      heading: "Appointments",
      active: "appointment",
      contentView: "appointmentsList",
      contentData: { appointments },
    });
  } catch (err) {
    console.error("Error fetching appointments:", err);
    res.status(500).send("Error loading appointments");
  }
};

// Cancel a single appointment
export const handleCancelAppointment = async (req, res) => {
  const user_id = req.user?.user_id;
  const { appointment_id } = req.params;

  if (!user_id) return res.redirect("/login");

  try {
    const deleted = await cancelAppointment(user_id, appointment_id);
    if (!deleted) {
      req.session.message = "Cannot cancel this appointment (maybe it's in the past).";
    }
    res.redirect("/appointments");
  } catch (err) {
    console.error("Error cancelling appointment:", err);
    res.status(500).send("Error cancelling appointment");
  }
};