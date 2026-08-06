import { findUserByEmail, registerUser as registerUserService } from "../services/auth.service.js";

export async function registerUser(req, res) {
  const { email, password, password2 } = req.body;

  // Password match
  if (password !== password2) return res.render("register", { title: "Register", message: "Passwords do not match" });

  // Email & password validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const passwordRegex = /^(?=.*[A-Za-z])(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/;

  if (!emailRegex.test(email)) return res.render("register", { title: "Register", message: "Invalid email" });
  if (!passwordRegex.test(password)) return res.render("register", { title: "Register", message: "Password must be 8+ chars, 1 letter, 1 special char" });

  try {
    const existing = await findUserByEmail(email);
    if (existing) return res.render("register", { title: "Register", message: "Email already exists" });

    await registerUserService(email, password);

    // Log in new user with fresh session
    const user = await findUserByEmail(email);
    req.session.regenerate(err => {
      if (err) console.error(err);
      req.session.user_id = user.user_id;
      res.redirect("/add-profile");
    });
  } catch (err) {
    console.error("Registration error:", err);
    res.status(500).send("Registration failed: " + err.message);
  }
}
