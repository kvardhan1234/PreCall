import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import axios from "axios";
import { JSONFilePreset } from "lowdb/node";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, "../data/db.json");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const defaultData = { sessions: {} };
const db = await JSONFilePreset(dbPath, defaultData);

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = process.env.PORT || 4000;
const GROK_API_URL = process.env.GROK_API_URL || "https://api.x.ai/v1/chat/completions";
const GROK_MODEL = process.env.GROK_MODEL || "grok-3-mini";

const gdTopics = [
  "Should AI replace traditional classroom exams?",
  "Is remote work better than office work for fresh graduates?",
  "Should social media usage be limited for students?",
  "Can coding skills be more important than degree marks?",
  "Is startup experience better than MNC experience for early careers?",
  "Should internships be mandatory in every college semester?"
];

function generateId() {
  return `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function ensureSession(sessionId) {
  const session = db.data.sessions[sessionId];
  if (!session) {
    return null;
  }
  return session;
}

async function callGrok(systemPrompt, userPrompt) {
  if (!process.env.GROK_API_KEY) {
    return null;
  }

  try {
    const response = await axios.post(
      GROK_API_URL,
      {
        model: GROK_MODEL,
        temperature: 0.3,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ]
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROK_API_KEY}`,
          "Content-Type": "application/json"
        },
        timeout: 25000
      }
    );

    return response.data?.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

function parseJsonFromText(text, fallback = {}) {
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function scoreBand(score, max) {
  const ratio = max ? score / max : 0;
  if (ratio >= 0.75) return "good";
  if (ratio >= 0.4) return "average";
  return "needs_improvement";
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/session/init", async (req, res) => {
  const { studentName = "Student", language = "JavaScript" } = req.body || {};
  const sessionId = generateId();
  const topic = gdTopics[Math.floor(Math.random() * gdTopics.length)];

  db.data.sessions[sessionId] = {
    sessionId,
    studentName,
    language,
    createdAt: new Date().toISOString(),
    gd: { topic, transcript: "", score: 0, feedback: "" },
    assignment: { questions: [], answers: [], score: 0, feedback: "" },
    hr: { resumeText: "", questions: [], answers: [], score: 0, feedback: "", resumeRate: 0 }
  };
  await db.write();

  res.json({ sessionId, topic, language });
});

app.post("/api/gd/agent-talk", async (req, res) => {
  const { topic, agentName } = req.body || {};
  const fallback = `${agentName} says: On topic "${topic}", I believe students should give balanced points with examples, practical impacts, and respectful counter-arguments.`;

  const content = await callGrok(
    "You are a group discussion participant. Return one paragraph between 65 and 85 words.",
    `Topic: ${topic}\nSpeaker: ${agentName}\nGenerate a natural discussion point.`
  );

  res.json({ speech: content || fallback });
});

app.post("/api/gd/submit", async (req, res) => {
  const { sessionId, transcript = "" } = req.body || {};
  const session = ensureSession(sessionId);
  if (!session) return res.status(404).json({ message: "Session not found" });

  const evalText = await callGrok(
    "Evaluate student group discussion answer relevance and correctness to topic. Return strict JSON.",
    `Return JSON: {"score":number,"feedback":"..."}. Score must be out of 10.\nTopic: ${session.gd.topic}\nStudent transcript:\n${transcript}`
  );

  const parsed = parseJsonFromText(evalText, {});
  const heuristicScore = Math.min(10, Math.max(2, Math.round((transcript.split(" ").length / 25) * 2)));
  const score = typeof parsed.score === "number" ? Math.max(0, Math.min(10, parsed.score)) : heuristicScore;
  const feedback = parsed.feedback || "You maintained flow well. Add more topic-specific data points and concise examples for better score.";

  session.gd.transcript = transcript;
  session.gd.score = Number(score.toFixed(2));
  session.gd.feedback = feedback;
  await db.write();

  res.json({ score: session.gd.score, feedback });
});

app.post("/api/assignment/start", async (req, res) => {
  const { sessionId } = req.body || {};
  const session = ensureSession(sessionId);
  if (!session) return res.status(404).json({ message: "Session not found" });

  const fallbackQuestions = [
    {
      id: 1,
      type: "aptitude",
      questionType: "mcq",
      question: "If a train travels 120 km in 2 hours, what is its speed?",
      options: ["40 km/h", "50 km/h", "60 km/h", "70 km/h"],
      answer: "60 km/h"
    },
    {
      id: 2,
      type: "aptitude",
      questionType: "mcq",
      question: "What is 25% of 320?",
      options: ["60", "70", "80", "90"],
      answer: "80"
    },
    {
      id: 3,
      type: "aptitude",
      questionType: "mcq",
      question: "Find the next number: 2, 6, 12, 20, ?",
      options: ["26", "28", "30", "32"],
      answer: "30"
    },
    {
      id: 4,
      type: "aptitude",
      questionType: "mcq",
      question: "A sum doubles in 5 years at simple interest. In how many years will it triple?",
      options: ["8", "10", "12", "15"],
      answer: "10"
    },
    {
      id: 5,
      type: "technical",
      questionType: "mcq",
      question: `In ${session.language}, which keyword is commonly used to declare a function?`,
      options: ["loop", "function", "import", "print"],
      answer: "function"
    },
    {
      id: 6,
      type: "technical",
      questionType: "mcq",
      question: `In ${session.language}, what is debugging mainly used for?`,
      options: ["Designing UI", "Finding and fixing errors", "Deploying app", "Writing comments"],
      answer: "Finding and fixing errors"
    },
    {
      id: 7,
      type: "technical",
      questionType: "mcq",
      question: `In ${session.language}, what is a loop used for?`,
      options: ["Repeating steps", "Creating database", "Styling page", "Sending email"],
      answer: "Repeating steps"
    },
    {
      id: 8,
      type: "technical",
      questionType: "mcq",
      question: `In ${session.language}, variables are mainly used to:`,
      options: ["Store data", "Compile code", "Host server", "Run browser"],
      answer: "Store data"
    },
    {
      id: 9,
      type: "aptitude",
      questionType: "text",
      question: "A shop gives 10% discount on a ₹500 item. What is the final price?",
      answer: "450"
    },
    {
      id: 10,
      type: "technical",
      questionType: "text",
      question: `In one line, explain what an array/list is in ${session.language}.`,
      answer: "stores multiple values"
    }
  ];

  const aiQuestions = await callGrok(
    "Create interview test questions. Return JSON only.",
    `Generate 10 questions in JSON array with fields id,type,questionType,question,options,answer.
Rules:
- ids 1..10
- Exactly 8 MCQ questions (questionType = "mcq") and 2 short text questions (questionType = "text")
- MCQ must include 4 options and one correct answer exactly matching one option
- Include aptitude and technical questions; technical questions must be for language ${session.language}
- Keep questions clear and interview-friendly.`
  );

  const parsed = parseJsonFromText(aiQuestions, {});
  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : Array.isArray(parsed) ? parsed : fallbackQuestions;

  const normalized = rawQuestions
    .slice(0, 10)
    .map((item, index) => {
      const questionType = item.questionType === "text" ? "text" : "mcq";
      const options = Array.isArray(item.options) ? item.options.slice(0, 4).map((opt) => String(opt)) : [];
      const answer = String(item.answer || "");

      return {
        id: index + 1,
        type: item.type === "technical" ? "technical" : "aptitude",
        questionType,
        question: String(item.question || ""),
        options: questionType === "mcq" ? options : [],
        answer
      };
    })
    .filter((item) => item.question);

  let questions = normalized.length === 10 ? normalized : fallbackQuestions;

  const mcqCount = questions.filter((q) => q.questionType === "mcq").length;
  const textCount = questions.filter((q) => q.questionType === "text").length;
  const validMcq = questions.every((q) => (q.questionType === "mcq" ? q.options.length === 4 : true));

  if (mcqCount !== 8 || textCount !== 2 || !validMcq) {
    questions = fallbackQuestions;
  }

  session.assignment.questions = questions.slice(0, 10);
  await db.write();

  const questionsWithoutAnswers = session.assignment.questions.map(({ answer, ...rest }) => rest);
  res.json({ questions: questionsWithoutAnswers, totalMinutes: 10, perQuestionSeconds: 60, marksPerQuestion: 0.5 });
});

app.post("/api/assignment/submit", async (req, res) => {
  const { sessionId, answers = [] } = req.body || {};
  const session = ensureSession(sessionId);
  if (!session) return res.status(404).json({ message: "Session not found" });

  const questionMap = new Map(session.assignment.questions.map((item) => [item.id, item]));
  let score = 0;
  const analyzed = [];

  for (const item of answers) {
    const expected = questionMap.get(item.id);
    if (!expected) continue;
    const userAnswer = String(item.answer || "").toLowerCase();
    const expectedAnswer = String(expected.answer || "").toLowerCase();
    const isCorrect =
      expected.questionType === "mcq"
        ? userAnswer.trim() === expectedAnswer.trim()
        : expectedAnswer && userAnswer.includes(expectedAnswer.slice(0, Math.min(18, expectedAnswer.length)));
    if (isCorrect) score += 0.5;
    analyzed.push({ ...item, isCorrect });
  }

  score = Number(Math.min(10, score).toFixed(2));
  const feedback = `Aptitude and ${session.language} technical test completed. Focus on concise and exact answers for better accuracy.`;

  session.assignment.answers = analyzed;
  session.assignment.score = score;
  session.assignment.feedback = feedback;
  await db.write();

  res.json({ score, feedback });
});

app.post("/api/hr/questions", upload.single("resume"), async (req, res) => {
  const { sessionId } = req.body || {};
  const session = ensureSession(sessionId);
  if (!session) return res.status(404).json({ message: "Session not found" });
  if (!req.file) return res.status(400).json({ message: "Resume file is required" });

  let resumeText = "";
  if (req.file.mimetype === "application/pdf") {
    const parsed = await pdf(req.file.buffer);
    resumeText = parsed.text || "";
  } else {
    resumeText = req.file.buffer.toString("utf8");
  }

  const aiQuestionText = await callGrok(
    "Create HR interview questions from resume. Return JSON only.",
    `Create 6 HR interview questions as JSON array. Rules:
- First 2 common questions (e.g., introduce yourself, strengths)
- Next 4 resume-based from projects/skills
Resume text:\n${resumeText.slice(0, 4000)}`
  );

  const parsed = parseJsonFromText(aiQuestionText, {});
  const fallbackQuestions = [
    "Please introduce yourself briefly.",
    "Tell us about yourself beyond what is in your resume.",
    "Which project in your resume are you most proud of and why?",
    "What technical challenge did you face in your project and how did you solve it?",
    "Which skill in your resume is strongest, and how have you applied it?",
    "What role are you targeting and why are you a fit?"
  ];

  const questions = Array.isArray(parsed.questions) ? parsed.questions : Array.isArray(parsed) ? parsed : fallbackQuestions;

  const resumeRateHeuristic = Math.min(100, Math.max(45, Math.round(55 + Math.min(35, resumeText.length / 140))));

  session.hr.resumeText = resumeText;
  session.hr.questions = questions.slice(0, 6);
  session.hr.resumeRate = resumeRateHeuristic;
  await db.write();

  res.json({ questions: session.hr.questions, answerSeconds: 60 });
});

app.post("/api/hr/submit", async (req, res) => {
  const { sessionId, answers = [] } = req.body || {};
  const session = ensureSession(sessionId);
  if (!session) return res.status(404).json({ message: "Session not found" });

  const joinedAnswers = answers.map((a, i) => `Q${i + 1}: ${a.question}\nA: ${a.answer}`).join("\n\n");

  const evalText = await callGrok(
    "Evaluate HR interview quality and communication. Return JSON only.",
    `Return JSON {"score": number, "feedback":"...", "strengths":["..."], "improvements":["..."]}. Score out of 10.
Resume snippet:\n${session.hr.resumeText.slice(0, 3000)}
Answers:\n${joinedAnswers}`
  );

  const parsed = parseJsonFromText(evalText, {});
  const heuristic = Math.min(10, Math.max(3, Math.round((joinedAnswers.split(" ").length / 60) * 2)));
  const score = typeof parsed.score === "number" ? Math.max(0, Math.min(10, parsed.score)) : heuristic;
  const feedback = parsed.feedback || "Your communication is decent. Improve STAR-format examples and quantified achievements.";

  session.hr.answers = answers;
  session.hr.score = Number(score.toFixed(2));
  session.hr.feedback = feedback;
  await db.write();

  res.json({ score: session.hr.score, feedback });
});

app.get("/api/report/:sessionId", (req, res) => {
  const session = ensureSession(req.params.sessionId);
  if (!session) return res.status(404).json({ message: "Session not found" });

  const gdScore = session.gd.score || 0;
  const assignmentScore = session.assignment.score || 0;
  const hrScore = session.hr.score || 0;

  const total = Number((gdScore + assignmentScore + hrScore).toFixed(2));

  const roundSummary = [
    {
      round: "Group Discussion",
      score: gdScore,
      outOf: 10,
      band: scoreBand(gdScore, 10),
      feedback: session.gd.feedback
    },
    {
      round: "Online Assignment",
      score: assignmentScore,
      outOf: 10,
      band: scoreBand(assignmentScore, 10),
      feedback: session.assignment.feedback
    },
    {
      round: "HR Interview",
      score: hrScore,
      outOf: 10,
      band: scoreBand(hrScore, 10),
      feedback: session.hr.feedback
    }
  ];

  const strengths = roundSummary.filter((r) => r.band === "good").map((r) => `${r.round}: strong performance`);
  const improvements = roundSummary
    .filter((r) => r.band !== "good")
    .map((r) => `${r.round}: improve relevance, clarity, and examples`);

  res.json({
    studentName: session.studentName,
    language: session.language,
    total,
    outOf: 30,
    rounds: roundSummary,
    strengths: strengths.length ? strengths : ["Consistent participation across rounds"],
    improvements: improvements.length ? improvements : ["Maintain same level and practice mock interviews regularly"],
    resumeRate: session.hr.resumeRate || 0,
    generatedAt: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
