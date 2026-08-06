// controllers/profileController.js
import {
  addUserProfile,
  getProfileByUserId,
  updateUserProfile,
} from "../services/profile.service.js";
import { countAppointmentsByUserId } from "../services/appointment.service.js";

// Show "Add Profile" form
export const showAddProfileForm = (req, res) => {
  res.render("layout", {
    title: "Add Profile",
    heading: "Create New Profile",
    active: "profile",
    contentView: "addProfile",
    contentData: {},
  });
};

// Handle profile submission
export const addProfile = async (req, res) => {
  const user_id = req.user?.user_id; // from JWT
  const { first_name, last_name, date_of_birth, phone_number } = req.body;

  if (!user_id) return res.redirect("/login");

  try {
    await addUserProfile(user_id, first_name, last_name, date_of_birth, phone_number);
    res.redirect("/showProfile");
  } catch (err) {
    console.error("Error saving profile:", err);
    res.status(500).send("Error saving profile");
  }
};

// Show user profile
export const showUserProfile = async (req, res) => {
  const user_id = req.user?.user_id; // from JWT
  if (!user_id) return res.redirect("/login");

  try {
    const profile = await getProfileByUserId(user_id);
    if (!profile) {
      return res.render("layout", {
        title: "Profile",
        heading: "Your Profile",
        active: "profile",
        contentView: "noProfile",
        contentData: {},
      });
    }

    // Fetch appointment count
    const appointmentsCount = await countAppointmentsByUserId(user_id);

    res.render("layout", {
      title: "Your Profile",
      heading: "Your Profile",
      active: "profile",
      contentView: "viewProfile",
      contentData: { profile, appointmentsCount },
    });
  } catch (err) {
    console.error("Error fetching profile:", err);
    res.status(500).send("Error loading profile");
  }
};


// Show Edit Profile form
export const showEditProfileForm = async (req, res) => {
  const user_id = req.user?.user_id; //  from JWT
  if (!user_id) return res.redirect("/login");

  try {
    const profile = await getProfileByUserId(user_id);
    if (!profile) return res.redirect("/add-profile");

    res.render("layout", {
      title: "Edit Profile",
      heading: "Edit Your Profile",
      active: "profile",
      contentView: "editProfile",
      contentData: { profile },
    });
  } catch (err) {
    console.error("Error loading profile:", err);
    res.status(500).send("Error loading profile");
  }
};

// Handle Edit Profile submission
export const updateProfile = async (req, res) => {
  const user_id = req.user?.user_id; //  from JWT
  const { first_name, last_name, date_of_birth, phone_number } = req.body;

  if (!user_id) return res.redirect("/login");

  try {
    await updateUserProfile(user_id, first_name, last_name, date_of_birth, phone_number);
    res.redirect("/showProfile");
  } catch (err) {
    console.error("Error updating profile:", err);
    res.status(500).send("Error updating profile");
  }
};