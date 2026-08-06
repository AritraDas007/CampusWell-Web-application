import express from 'express';
import * as home from '../controllers/home.js';
import { registerUser } from '../controllers/registerUser.js';
import { loginUser } from '../controllers/loginUser.js';
import { showAddProfileForm, addProfile, showUserProfile, showEditProfileForm, updateProfile } from "../controllers/profileController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { showAppointmentForm, submitAppointment, showAppointments, handleCancelAppointment } from "../controllers/appointment.js";

const homeRouter = express.Router();

// Home & Dashboard
homeRouter.get('/', home.index);
homeRouter.get('/dashboard', requireAuth, home.getDashboard);

// Registration
homeRouter.get('/register', (req, res) => {
  res.render('register', { title: 'Register', message: '', email: '' });
});
homeRouter.post('/register', registerUser);

// Login

homeRouter.get('/login', home.index);

homeRouter.post('/login', loginUser);

// Logout
homeRouter.get("/logout", (req, res) => {
  res.clearCookie("auth_token");
  req.session.destroy(err => {
    if (err) console.error(err);
    res.redirect("/login");
  });
});

// Profile routes
homeRouter.get("/add-profile", requireAuth, showAddProfileForm);
homeRouter.post("/submitProfiles", requireAuth, addProfile);
homeRouter.get("/showProfile", requireAuth, showUserProfile);
homeRouter.get("/edit-profile", requireAuth, showEditProfileForm);
homeRouter.post("/edit-profile", requireAuth, updateProfile);

// Appointment routes
homeRouter.get("/appointments", requireAuth, showAppointments);
homeRouter.get("/appointments/new", requireAuth, showAppointmentForm);
homeRouter.post("/appointments/new", requireAuth, submitAppointment);
// Cancel appointment
homeRouter.post("/appointments/:appointment_id/cancel", requireAuth, handleCancelAppointment);

export default homeRouter;
