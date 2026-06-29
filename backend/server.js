const express = require("express");
const fs = require("fs");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const { GoogleGenerativeAI } = require("@google/generative-ai");
require("dotenv").config();

const { sendReminderEmail, sendSosEmail } = require("./mailer"); // 💌 Email utility
const app = express();
const PORT = 3000;
const SECRET = "med_secret_key";

// Middleware
app.use(cors());
app.use(express.json());
const upload = multer({ dest: "uploads/" }); // For image uploads

// File paths
const USERS_PATH = "./users.json";
const MEDICINES_PATH = "./medicines.json";

// Gemini setup
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// ----------------- Helpers ------------------
function readUsers() {
  if (!fs.existsSync(USERS_PATH)) return [];
  return JSON.parse(fs.readFileSync(USERS_PATH));
}

function writeUsers(users) {
  fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2));
}

function readMedicines() {
  if (!fs.existsSync(MEDICINES_PATH)) return [];
  return JSON.parse(fs.readFileSync(MEDICINES_PATH));
}

function writeMedicines(meds) {
  fs.writeFileSync(MEDICINES_PATH, JSON.stringify(meds, null, 2));
}

function auth(req, res, next) {
  const authHeader = req.headers["authorization"];
  if (!authHeader) return res.status(401).json({ message: "No token provided" });
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
}

// ----------------- User Routes ------------------
app.post("/register", async (req, res) => {
  const { name, email, password } = req.body;
  const users = readUsers();
  if (users.find(u => u.email === email)) {
    return res.status(400).json({ message: "User already exists" });
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = { name, email, password: hashedPassword };
  users.push(newUser);
  writeUsers(users);
  res.json({ message: "Registered successfully" });
});

app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const users = readUsers();
  const user = users.find(u => u.email === email);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: "Invalid credentials" });
  }
  const token = jwt.sign({ email: user.email, name: user.name }, SECRET, { expiresIn: "2h" });
  res.json({ token, user: { name: user.name, email: user.email } });
});

// ----------------- Medicine Routes ------------------
app.get("/medicines", auth, (req, res) => {
  const meds = readMedicines().filter(m => m.email === req.user.email);
  res.json(meds);
});

app.post("/medicines", auth, (req, res) => {
  const { name, dose, time, quantity, start, end } = req.body;
  if (!name || !dose || !time || !quantity || !start || !end) {
    return res.status(400).json({ message: "All fields required" });
  }
  const meds = readMedicines();
  const newMed = {
    id: Date.now().toString(),
    name,
    dose,
    time,
    quantity,
    start,
    end,
    email: req.user.email
  };
  meds.push(newMed);
  writeMedicines(meds);
  res.json(newMed);
});

app.get("/medicines/:id", auth, (req, res) => {
  const med = readMedicines().find(m => m.id === req.params.id && m.email === req.user.email);
  if (!med) return res.status(404).json({ message: "Medicine not found" });
  res.json(med);
});

app.put("/medicines/:id", auth, (req, res) => {
  const meds = readMedicines();
  const idx = meds.findIndex(m => m.id === req.params.id && m.email === req.user.email);
  if (idx === -1) return res.status(404).json({ message: "Medicine not found" });

  const { name, dose, time, quantity, start, end } = req.body;
  if (!name || !dose || !time || !quantity || !start || !end) {
    return res.status(400).json({ message: "All fields required" });
  }

  meds[idx] = { ...meds[idx], name, dose, time, quantity, start, end };
  writeMedicines(meds);
  res.json(meds[idx]);
});

app.delete("/medicines/:id", auth, (req, res) => {
  let meds = readMedicines();
  const idx = meds.findIndex(m => m.id === req.params.id && m.email === req.user.email);
  if (idx === -1) return res.status(404).json({ message: "Medicine not found" });

  const deleted = meds.splice(idx, 1);
  writeMedicines(meds);
  res.json({ message: "Deleted", med: deleted[0] });
});

// ----------------- Reminder Email ------------------
app.post("/send-reminders", async (req, res) => {
  const { email, reminders } = req.body;
  if (!email || !Array.isArray(reminders) || reminders.length === 0) {
    return res.status(400).json({ message: "Email and reminders required" });
  }

  const header = ['Name', 'Dose', 'Time', 'Quantity', 'Start', 'End'];
  let text = `Medicine Reminders\n\n${header.join('    ')}\n`;
  reminders.forEach(r => {
    text += [r.name, r.dose, r.time, r.quantity, r.start, r.end].map(x => x || '').join('    ') + '\n';
  });

  try {
    await sendReminderEmail({
      to: email,
      subject: 'Your Medicine Reminders',
      text
    });
    res.json({ message: "Email sent" });
  } catch (err) {
    console.error("Email send error:", err);
    res.status(500).json({ message: "Failed to send email" });
  }
});

// ----------------- Emergency SOS Email ------------------
app.post("/send-sos", async (req, res) => {
  const { email, medicines } = req.body;
  if (!email || !Array.isArray(medicines)) {
    return res.status(400).json({ message: "Invalid input" });
  }

  try {
    await sendSosEmail({ to: email, medicines });
    res.json({ message: "Emergency email sent successfully!" });
  } catch (err) {
    console.error("Emergency email error:", err);
    res.status(500).json({ message: "Failed to send emergency email" });
  }
});

// ----------------- Gemini AI Scan ------------------
app.post("/scan-medicine", upload.single("image"), async (req, res) => {
  try {
    const filePath = req.file.path;
    const imageBuffer = fs.readFileSync(filePath);
    const mimeType = req.file.mimetype;
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });


    const result = await model.generateContent([
      { text: "Identify the medicine name from this image. Only return the name." },
      {
        inlineData: {
          mimeType,
          data: imageBuffer.toString("base64")
        }
      }
    ]);

    const response = await result.response;
    const text = response.text();

    fs.unlinkSync(filePath); // delete uploaded file
    res.json({ result: text.trim() });
  } catch (err) {
    console.error("Gemini error:", err.message);
    res.status(500).json({ error: "Gemini scan failed" });
  }
});
const EXERCISE_TIMES_PATH = "./exerciseTimes.json";

function readExerciseTimes() {
  if (!fs.existsSync(EXERCISE_TIMES_PATH)) return [];
  return JSON.parse(fs.readFileSync(EXERCISE_TIMES_PATH));
}

function writeExerciseTimes(times) {
  fs.writeFileSync(EXERCISE_TIMES_PATH, JSON.stringify(times, null, 2));
}


// ----------------- Start Server ------------------
app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
