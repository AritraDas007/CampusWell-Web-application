import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import pool from '../config/db.js'; 

// Minimal mock for loginUser function
async function loginUser(req, res) {
  const { email, password } = req.body;

  try {
    const password_hash = crypto
      .createHash('sha256')
      .update(password)
      .digest('hex');

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1 AND password_hash = $2',
      [email, password_hash]
    );

    if (result.rows.length > 0) {
      const user = result.rows[0];
      req.session.user_id = user.user_id;
      res.redirect('/dashboard');
    } else {
      res.status(401).send('Invalid email or password');
    }
  } catch (err) {
    res.status(500).send('Login failed: ' + err.message);
  }
}

// Minimal mock for register function
async function registerUser(req, res) {
  const { name, email, password } = req.body;
  try {
    if (!name || !email || !password) {
      return res.status(400).send('All fields are required');
    }

    const password_hash = crypto.createHash('sha256').update(password).digest('hex');

    await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)',
      [name, email, password_hash]
    );

    res.redirect('/');
  } catch (err) {
    res.status(500).send('Registration failed: ' + err.message);
  }
}
// Mock Express req/res
function mockRequest(body = {}, session = {}) {
  return { body, session };
}

function mockResponse() {
  const res = {};
  res.statusCode = 200;
  res.redirectUrl = null;
  res.text = null;
  res.status = function (code) {
    this.statusCode = code;
    return this;
  };
  res.send = function (text) {
    this.text = text;
    return this;
  };
  res.redirect = function (url) {
    this.redirectUrl = url;
    return this;
  };
  return res;
}

// Test invalid login
test('loginUser with invalid credentials should return 401', async () => {
  const req = mockRequest({ email: 'fake@example.com', password: 'wrongpass' });
  const res = mockResponse();

  await loginUser(req, res);

  assert.equal(res.statusCode, 401);
  assert.match(res.text, /Invalid email or password/);
});

// REGISTER TEST — missing fields
test('registerUser with missing fields should return 400', async () => {
  const req = mockRequest({ email: 'user@example.com' }); // missing name & password
  const res = mockResponse();

  await registerUser(req, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.text, /All fields are required/);
});

// REGISTER TEST — successful insert (mock success)
test('registerUser with valid data should redirect to home', async () => {
  // Mock DB insert to avoid hitting real DB
  const originalQuery = pool.query;
  pool.query = async () => ({ rows: [] }); // mock success

  const req = mockRequest({ name: 'Test', email: 'test@example.com', password: '1234' });
  const res = mockResponse();

  await registerUser(req, res);

  assert.equal(res.redirectUrl, '/');

  // Restore real query after test
  pool.query = originalQuery;
});