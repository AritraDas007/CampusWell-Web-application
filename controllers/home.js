//controller/home.js
/**
 * Renders the index page with the specified title.
 * @param {Object} req - The request object.
 * @param {Object} res - The response object.
 * @param {Function} next - The next middleware function.
 * @returns {Promise<void>} - A promise that resolves when the rendering is complete.
 */


export async function index(req, res) {
  res.render('home', {
    title: 'CampusWell',
    error: null,
    email: ''
  });
}

export const showRegister = (req, res) => {
  res.render('register', { title: 'CampusWell' });
};


export function getDashboard(req, res) {
  const stats = { points: 420, streak: 5, alerts: 1 };
  res.render('layout', {
    title: 'Dashboard',
    heading: 'Overview',
    active: 'dashboard',
    content: res.render('dashboard', { stats }, (err, html) => html)
  });
}





