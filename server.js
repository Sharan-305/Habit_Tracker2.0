require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const port = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'habit_tracker_secret_key_2026';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================================================
// MongoDB Database Schemas
// ==========================================================================
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  avatar: { type: String, default: '👤' },
  bio: { type: String, default: 'Building positive daily habits!' },
  xp: { type: Number, default: 0 },
  level: { type: Number, default: 1 },
  coins: { type: Number, default: 0 },
  badges: [{ type: String }],
  createdAt: { type: Date, default: Date.now }
});

const categorySchema = new mongoose.Schema({
  id: { type: String, required: true },
  userId: { type: String, required: true },
  name: { type: String, required: true },
  icon: { type: String, default: '📌' },
  color: { type: String, default: '#7C65F6' }
});

const habitSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, default: 'default_user' },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  category: { type: String, default: 'Personal Development' },
  priority: { type: String, default: 'Medium' }, // High, Medium, Low
  goalType: { type: String, default: 'boolean' }, // boolean or numeric
  targetValue: { type: Number, default: 1 },
  unit: { type: String, default: 'times' },
  reminderTime: { type: String, default: '08:00' },
  frequency: { type: String, default: 'daily' }, // daily, weekly, custom
  startDate: { type: String, default: () => new Date().toISOString().slice(0, 10) },
  endDate: { type: String, default: null },
  status: { type: String, default: 'active' }, // active, archived
  color: { type: String, default: '#7C65F6' },
  icon: { type: String, default: '⚡' },
  streak: { type: Number, default: 0 },
  bestStreak: { type: Number, default: 0 },
  lastCompleted: { type: String, default: null },
  createdAt: { type: Date, default: Date.now }
});

const habitLogSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  habitId: { type: String, required: true },
  userId: { type: String, default: 'default_user' },
  date: { type: String, required: true }, // YYYY-MM-DD
  status: { type: String, required: true }, // completed, partial, missed, skipped
  completionValue: { type: Number, default: 1 },
  timeSpent: { type: Number, default: 0 }, // in minutes
  mood: { type: String, default: 'Happy' },
  notes: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});

const moodLogSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, default: 'default_user' },
  date: { type: String, required: true },
  mood: { type: String, required: true }, // Excellent, Happy, Neutral, Stressed, Sad
  notes: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});

const journalSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, default: 'default_user' },
  date: { type: String, required: true },
  title: { type: String, required: true },
  content: { type: String, required: true },
  type: { type: String, default: 'daily' }, // daily, reflection, gratitude
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Category = mongoose.model('Category', categorySchema);
const Habit = mongoose.model('Habit', habitSchema);
const HabitLog = mongoose.model('HabitLog', habitLogSchema);
const MoodLog = mongoose.model('MoodLog', moodLogSchema);
const Journal = mongoose.model('Journal', journalSchema);

function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    try { return crypto.randomUUID(); } catch (e) {}
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

// Default Seed Habits
const defaultHabits = [
  { id: generateId(), userId: 'default_user', name: 'Drink 3 Litres of Water', description: 'Stay hydrated throughout the day', category: 'Health', priority: 'High', goalType: 'numeric', targetValue: 3, unit: 'litres', reminderTime: '08:00', frequency: 'daily', color: '#00C896', icon: '💧', streak: 5, bestStreak: 12, status: 'active' },
  { id: generateId(), userId: 'default_user', name: 'Morning Meditation', description: '15 mins mindfulness & breathing exercise', category: 'Meditation', priority: 'Medium', goalType: 'numeric', targetValue: 15, unit: 'mins', reminderTime: '07:00', frequency: 'daily', color: '#7C65F6', icon: '🧘', streak: 3, bestStreak: 7, status: 'active' },
  { id: generateId(), userId: 'default_user', name: 'Read 20 Pages of a Book', description: 'Personal development or tech reading', category: 'Reading', priority: 'Medium', goalType: 'numeric', targetValue: 20, unit: 'pages', reminderTime: '21:00', frequency: 'daily', color: '#FFB800', icon: '📚', streak: 2, bestStreak: 15, status: 'active' },
  { id: generateId(), userId: 'default_user', name: 'Workout & Physical Training', description: '45 mins cardio & strength training', category: 'Fitness', priority: 'High', goalType: 'numeric', targetValue: 45, unit: 'mins', reminderTime: '17:30', frequency: 'daily', color: '#FF5630', icon: '🏋️', streak: 1, bestStreak: 9, status: 'active' }
];

async function connectDatabase() {
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI);
    return;
  }
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  console.log(`Using in-memory MongoDB database at ${mongoServer.getUri()}`);
}

async function seedDatabase() {
  const habitCount = await Habit.countDocuments();
  if (habitCount === 0) {
    await Habit.insertMany(defaultHabits);
  }
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    const hashedPassword = await bcrypt.hash('password123', 10);
    await User.create({
      name: 'Alex Johnson',
      email: 'alex@example.com',
      password: hashedPassword,
      avatar: '🚀',
      bio: 'Habit enthusiast & continuous learner',
      xp: 450,
      level: 3,
      coins: 120,
      badges: ['Beginner', 'Consistent Performer', 'Habit Builder']
    });
  }
}

// ==========================================================================
// Middleware: Optional JWT / Auth Session
// ==========================================================================
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    req.userId = 'default_user';
    return next();
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (err) {
    req.userId = 'default_user';
    next();
  }
}

app.use(authMiddleware);

// ==========================================================================
// Authentication API Routes
// ==========================================================================
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ error: 'Email already registered' });
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashedPassword });
    const token = jwt.sign({ userId: user._id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: { name: user.name, email: user.email, xp: user.xp, level: user.level, avatar: user.avatar } });
  } catch (error) {
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ userId: user._id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, xp: user.xp, level: user.level, avatar: user.avatar, coins: user.coins, badges: user.badges } });
  } catch (error) {
    res.status(500).json({ error: 'Login failed' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    let user = null;
    if (req.userId !== 'default_user') {
      user = await User.findById(req.userId);
    }
    if (!user) {
      user = await User.findOne({ email: 'alex@example.com' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// ==========================================================================
// Habits API Routes
// ==========================================================================
app.get('/api/habits', async (req, res) => {
  try {
    const habits = await Habit.find({ status: { $ne: 'deleted' } }).sort({ createdAt: -1 });
    res.json(habits);
  } catch (error) {
    res.status(500).json({ error: 'Unable to load habits' });
  }
});

app.post('/api/habits', async (req, res) => {
  try {
    const habitData = {
      ...req.body,
      id: req.body.id || generateId(),
      userId: req.userId || 'default_user'
    };
    const habit = await Habit.create(habitData);
    res.status(201).json(habit);
  } catch (error) {
    res.status(400).json({ error: 'Unable to create habit' });
  }
});

app.put('/api/habits/:id', async (req, res) => {
  try {
    const habit = await Habit.findOneAndUpdate({ id: req.params.id }, req.body, { new: true });
    if (!habit) return res.status(404).json({ error: 'Habit not found' });
    res.json(habit);
  } catch (error) {
    res.status(400).json({ error: 'Unable to update habit' });
  }
});

app.delete('/api/habits/:id', async (req, res) => {
  try {
    const deleted = await Habit.findOneAndDelete({ id: req.params.id });
    if (!deleted) return res.status(404).json({ error: 'Habit not found' });
    await HabitLog.deleteMany({ habitId: req.params.id });
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: 'Unable to delete habit' });
  }
});

app.post('/api/habits/:id/duplicate', async (req, res) => {
  try {
    const habit = await Habit.findOne({ id: req.params.id });
    if (!habit) return res.status(404).json({ error: 'Habit not found' });
    const dup = habit.toObject();
    delete dup._id;
    dup.id = generateId();
    dup.name = `${dup.name} (Copy)`;
    dup.streak = 0;
    dup.bestStreak = 0;
    dup.lastCompleted = null;
    const newHabit = await Habit.create(dup);
    res.status(201).json(newHabit);
  } catch (error) {
    res.status(400).json({ error: 'Unable to duplicate habit' });
  }
});

// ==========================================================================
// Habit Logs & Daily Tracking Routes
// ==========================================================================
app.get('/api/logs', async (req, res) => {
  try {
    const { date, habitId } = req.query;
    const query = {};
    if (date) query.date = date;
    if (habitId) query.habitId = habitId;
    const logs = await HabitLog.find(query).sort({ date: -1 });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Unable to fetch habit logs' });
  }
});

app.post('/api/logs', async (req, res) => {
  try {
    const { habitId, date, status, completionValue, timeSpent, mood, notes } = req.body;
    const today = date || new Date().toISOString().slice(0, 10);
    
    // Check existing log for this date and habit
    let log = await HabitLog.findOne({ habitId, date: today });
    if (log) {
      log.status = status;
      log.completionValue = completionValue || log.completionValue;
      log.timeSpent = timeSpent || log.timeSpent;
      log.mood = mood || log.mood;
      log.notes = notes !== undefined ? notes : log.notes;
      await log.save();
    } else {
      log = await HabitLog.create({
        id: generateId(),
        habitId,
        userId: req.userId || 'default_user',
        date: today,
        status,
        completionValue: completionValue || 1,
        timeSpent: timeSpent || 0,
        mood: mood || 'Happy',
        notes: notes || ''
      });
    }

    // Update habit streak logic
    const habit = await Habit.findOne({ id: habitId });
    if (habit) {
      if (status === 'completed') {
        habit.lastCompleted = today;
        habit.streak = (habit.streak || 0) + 1;
        habit.bestStreak = Math.max(habit.streak, habit.bestStreak || 0);
      } else if (status === 'missed') {
        habit.streak = 0;
      }
      await habit.save();
    }

    // Award XP to user if completed
    let user = await User.findOne();
    if (user && status === 'completed') {
      user.xp += 50;
      user.coins += 10;
      user.level = Math.floor(user.xp / 200) + 1;
      await user.save();
    }

    res.json({ log, habit, user });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Unable to save habit log' });
  }
});

// ==========================================================================
// Mood Logs & Journal API Routes
// ==========================================================================
app.get('/api/moods', async (req, res) => {
  try {
    const moods = await MoodLog.find().sort({ date: -1 }).limit(30);
    res.json(moods);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch mood logs' });
  }
});

app.post('/api/moods', async (req, res) => {
  try {
    const { date, mood, notes } = req.body;
    const logDate = date || new Date().toISOString().slice(0, 10);
    let moodLog = await MoodLog.findOne({ date: logDate });
    if (moodLog) {
      moodLog.mood = mood;
      moodLog.notes = notes;
      await moodLog.save();
    } else {
      moodLog = await MoodLog.create({
        id: generateId(),
        userId: req.userId || 'default_user',
        date: logDate,
        mood,
        notes: notes || ''
      });
    }
    res.json(moodLog);
  } catch (error) {
    res.status(400).json({ error: 'Failed to log mood' });
  }
});

app.get('/api/journals', async (req, res) => {
  try {
    const journals = await Journal.find().sort({ createdAt: -1 });
    res.json(journals);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch journal entries' });
  }
});

app.post('/api/journals', async (req, res) => {
  try {
    const { title, content, type, date } = req.body;
    const entry = await Journal.create({
      id: generateId(),
      userId: req.userId || 'default_user',
      date: date || new Date().toISOString().slice(0, 10),
      title,
      content,
      type: type || 'daily'
    });
    res.status(201).json(entry);
  } catch (error) {
    res.status(400).json({ error: 'Failed to create journal entry' });
  }
});

// ==========================================================================
// AI Natural Language Habit Parsing Route
// ==========================================================================
app.post('/api/ai/parse', (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

    const lower = prompt.toLowerCase();
    
    // Extract target value and unit
    let targetValue = 1;
    let unit = 'times';
    const numUnitMatch = prompt.match(/(\d+(?:\.\d+)?)\s*(litres|liters|liter|l|mins|minutes|min|pages|steps|hrs|hours|kg|km|times)/i);
    if (numUnitMatch) {
      targetValue = parseFloat(numUnitMatch[1]);
      unit = numUnitMatch[2].toLowerCase();
    }

    // Extract time
    let reminderTime = '08:00';
    const timeMatch = prompt.match(/at\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (timeMatch) {
      let hrs = parseInt(timeMatch[1]);
      const mins = timeMatch[2] || '00';
      const ampm = timeMatch[3] ? timeMatch[3].toLowerCase() : null;
      if (ampm === 'pm' && hrs < 12) hrs += 12;
      if (ampm === 'am' && hrs === 12) hrs = 0;
      reminderTime = `${hrs.toString().padStart(2, '0')}:${mins}`;
    }

    // Detect Category
    let category = 'Personal Development';
    let icon = '⚡';
    let color = '#7C65F6';

    if (lower.includes('water') || lower.includes('drink') || lower.includes('sleep') || lower.includes('health')) {
      category = 'Health';
      icon = '💧';
      color = '#00C896';
    } else if (lower.includes('workout') || lower.includes('run') || lower.includes('gym') || lower.includes('fitness') || lower.includes('walk')) {
      category = 'Fitness';
      icon = '🏋️';
      color = '#FF5630';
    } else if (lower.includes('read') || lower.includes('book') || lower.includes('pages')) {
      category = 'Reading';
      icon = '📚';
      color = '#FFB800';
    } else if (lower.includes('meditat') || lower.includes('mindful') || lower.includes('breath')) {
      category = 'Meditation';
      icon = '🧘';
      color = '#9333EA';
    } else if (lower.includes('study') || lower.includes('code') || lower.includes('learn')) {
      category = 'Study';
      icon = '💻';
      color = '#0284C7';
    }

    // Extract habit clean name
    let cleanName = prompt
      .replace(/at\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?/gi, '')
      .replace(/every\s*day/gi, '')
      .replace(/daily/gi, '')
      .trim();

    cleanName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);

    res.json({
      name: cleanName,
      description: `AI generated habit from prompt: "${prompt}"`,
      category,
      goalType: unit === 'times' ? 'boolean' : 'numeric',
      targetValue,
      unit,
      reminderTime,
      frequency: 'daily',
      priority: 'Medium',
      icon,
      color
    });
  } catch (error) {
    res.status(500).json({ error: 'AI habit parsing failed' });
  }
});

// Serve frontend SPA for all remaining routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Initialize server
connectDatabase()
  .then(() => seedDatabase())
  .then(() => {
    app.listen(port, () => {
      console.log(`Smart Habit Tracker 2.0 running on http://localhost:${port}`);
    });
  })
  .catch((err) => {
    console.error('Database connection error:', err);
    process.exit(1);
  });
