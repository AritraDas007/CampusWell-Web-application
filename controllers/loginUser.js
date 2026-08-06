import jwt from "jsonwebtoken";
import { verifyLogin } from "../services/auth.service.js";

const JWT_SECRET = "your_secret_key"; // use process.env.JWT_SECRET in real app

export async function loginUser(req, res) {
  const { email, password } = req.body;

  try {
    const user = await verifyLogin(email, password);

    if (!user) {
      return res.render("home", {
        title: "CampusWell",
        error: "Invalid email or password",
        email
      });
    }

    // Create JWT token
    const token = jwt.sign({ user_id: user.user_id, email: user.email }, JWT_SECRET, { expiresIn: "1h" });

    // Set cookie
    req.session.regenerate(err => {
      if (err) console.error(err);
      req.session.user_id = user.user_id;
      res.cookie("auth_token", token, {
        httpOnly: true,
        secure: false,
        maxAge: 3600000,
      });
      res.redirect("/dashboard");
    });

  } catch (err) {
    console.error("Login error:", err);
    res.render("home", { title: "CampusWell", error: "An error occurred", email });
  }
}