//app.js
import express from 'express';
import debug from 'debug';
import * as server from './config/server.js';

import homeRouter from './routes/home.js';
import achievementsWeb from './routes/achievements.web.js';
import achievementsApi from './routes/achievements.api.js';
import session from "express-session";
import cookieParser from "cookie-parser";
import moodRouter from "./routes/mood.js";
import { deleteOldEntries } from "./services/mood.service.js";



// Setup debug module to spit out all messages
// Do `npn start` to see the debug messages
export const codeTrace = debug('comp3028:server');

// Start the app
export const app = express();
server.setup(app)


// Register any middleware here
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));
app.set("view engine", "ejs");
app.use(cookieParser());
/// Session middleware - must be before any router
app.use(
  session({
    secret: "your-secret-key",
    resave: false,
    saveUninitialized: false,
  })
);

// Register routers here
app.use('/', homeRouter);
app.use("/", achievementsWeb);       // /achievements (HTML)
app.use("/api", achievementsApi);    // /api/achievements/:id (JSON)
app.use("/", moodRouter);


// Not encouraged, but this is a simple example of how to register a route without a router.
app.get('/test', (req, res) => {
  res.send('Test');
});

// Run once on startup (cleans up anything from previous days)
deleteOldEntries().catch(err => console.error("cleanup@startup:", err));

// Run every hour — soon after local midnight the table will contain only today's rows
setInterval(() => {
  deleteOldEntries().catch(err => console.error("cleanup@interval:", err));
}, 60 * 60 * 1000); // 1 hour



// ####################################### No need to modify below this line #######################################
// Start the server
server.errorHandling(app);
export const runningServer = app.listen(server.port, () => {
  console.log(`Example app listening on port http://127.0.0.1:${server.port}`);
  debug('testing');
});
