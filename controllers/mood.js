// controllers/mood.js
import { getRandomQuestions, saveAnswers } from "../services/mood.service.js";
import { computeScore } from "../services/mood.service.js";

// controllers/mood.js
export async function getMoodSurvey(req, res) {
  const questions = await getRandomQuestions(5);
  res.render("layout", {
    title: "CampusWell",
    heading: "Your Mood",
    active: "mood",
    contentView: "moodSurvey",
    contentData: { questions }   // <- include will expose `questions` as a local
  });
}


export async function submitMood(req, res) {
  // answers come in as answers[questionId] = 'A'|'B'|'C'|'D'
  const answers = req.body?.answers || {};
  const userId = req.user?.user_id || req.user?.id || req.session?.user_id || null;

  const score = computeScore(answers);

  //  persist raw answers
  await saveAnswers(userId, score);

  // Redirect or render a result page; here we show dashboard with a flash-like message
  res.render("layout", {
    title: "CampusWell",
    heading: "Dashboard",
    active: "dashboard",
    contentView: "dashboard",  // your existing dashboard view
    contentData: { moodScore: score, justSubmittedMood: true }
  });
}
