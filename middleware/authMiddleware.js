import jwt from "jsonwebtoken";

const JWT_SECRET = "your_secret_key"; // use env variable in production

export function requireAuth(req, res, next) {
  const token = req.cookies?.auth_token;

  // No token or no session? Clear cookie and redirect
  if (!token || !req.session) {
    res.clearCookie("auth_token");
    return res.redirect("/login");
  }

  try {
    // Verify JWT
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;

    // Sync session user_id with token
    if (!req.session.user_id || req.session.user_id !== decoded.user_id) {
      req.session.user_id = decoded.user_id;
    }

    // Auth passed
    return next();
  } catch (err) {
    console.warn("JWT invalid or expired:", err.message);

    // Clear cookie and session, redirect to login
    res.clearCookie("auth_token");
    req.session.destroy(() => res.redirect("/login"));
  }
}
