// Global State
let habits = [];
let habitLogs = [];
let currentUser = null;
let selectedMood = null;

// DOM Elements
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initModals();
  initThemeToggle();
  initMoodTracker();
  initJournalForm();
  initAiParser();
  initReports();
  initCalendar();
  initCustomCursor();
  loadAllData();
});

// ==========================================================================
// 1. Navigation & View Controller
// ==========================================================================
function initNavigation() {
  const navBtns = document.querySelectorAll('.nav-btn');
  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      navBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const targetView = btn.dataset.view;
      document.querySelectorAll('.view-section').forEach(view => {
        view.classList.remove('active');
      });
      document.getElementById(targetView).classList.add('active');

      if (targetView === 'view-analytics') renderAnalyticsCharts();
      if (targetView === 'view-calendar') renderCalendar();
    });
  });
}

// ==========================================================================
// 2. Data Loading & API Calls
// ==========================================================================
async function loadAllData() {
  try {
    const [habitsRes, userRes, logsRes] = await Promise.all([
      fetch('/api/habits'),
      fetch('/api/auth/me'),
      fetch('/api/logs')
    ]);

    if (habitsRes.ok) habits = await habitsRes.json();
    if (userRes.ok) currentUser = await userRes.json();
    if (logsRes.ok) habitLogs = await logsRes.json();

    renderDashboard();
    renderHabitManagement();
    renderUserGamification();
  } catch (err) {
    console.error('Failed to load data:', err);
  }
}

// ==========================================================================
// 3. Render Dashboard & Top Banner Widgets
// ==========================================================================
function renderDashboard() {
  const dashList = document.getElementById('dashHabitList');
  if (!dashList) return;
  dashList.innerHTML = '';

  const today = new Date().toISOString().slice(0, 10);
  const activeHabits = habits.filter(h => h.status !== 'archived');

  if (activeHabits.length === 0) {
    dashList.innerHTML = `<li class="habit-item" style="justify-content: center; color: var(--text-muted);">No active habits found. Click "+ Add Habit" to start building consistency!</li>`;
  }

  activeHabits.forEach(habit => {
    const isCompletedToday = habit.lastCompleted === today;
    const item = document.createElement('li');
    item.className = `habit-item ${isCompletedToday ? 'done' : ''}`;

    item.innerHTML = `
      <div class="habit-main">
        <button class="check-btn" onclick="toggleHabitLog('${habit.id}', '${isCompletedToday ? 'pending' : 'completed'}')">
          ${isCompletedToday ? '✓' : '○'}
        </button>
        <div>
          <div class="habit-name">${habit.name}</div>
          <div class="habit-meta">
            <span class="cat-tag ${habit.category}">${habit.category}</span>
            <span>Target: ${habit.targetValue} ${habit.unit}</span>
            ${habit.streak > 0 ? `<span class="streak-pill">🔥 ${habit.streak}d streak</span>` : ''}
          </div>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-outline" style="padding: 6px 12px; font-size: 0.8rem;" onclick="openEditHabitModal('${habit.id}')">Edit</button>
      </div>
    `;
    dashList.appendChild(item);
  });

  // Calculate Metrics & Widgets
  const totalCount = activeHabits.length;
  const completedCount = activeHabits.filter(h => h.lastCompleted === today).length;
  const bestStreakCount = Math.max(0, ...activeHabits.map(h => h.streak || 0));
  const ratePct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  document.getElementById('totalHabits').textContent = totalCount;
  document.getElementById('completedToday').textContent = completedCount;
  document.getElementById('bestStreak').textContent = bestStreakCount;
  document.getElementById('completionRateText').textContent = `${ratePct}%`;

  const trendBadge = document.getElementById('completedTodayTrend');
  if (trendBadge) trendBadge.textContent = ratePct > 0 ? `+${ratePct}%` : '0%';

  // Animate Gauge & Donut Circles
  const gaugeCircle = document.getElementById('gaugeCircle');
  if (gaugeCircle) {
    const offset = 251.2 - (251.2 * ratePct) / 100;
    gaugeCircle.style.strokeDashoffset = offset;
  }

  const donutCircle = document.getElementById('donutCircle');
  if (donutCircle) {
    const offset = 238.7 - (238.7 * ratePct) / 100;
    donutCircle.style.strokeDashoffset = offset;
  }
}

// ==========================================================================
// 4. Toggle Habit Log & XP Award
// ==========================================================================
async function toggleHabitLog(habitId, newStatus) {
  const status = newStatus === 'completed' ? 'completed' : 'missed';
  const today = new Date().toISOString().slice(0, 10);

  try {
    const response = await fetch('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ habitId, date: today, status })
    });

    if (!response.ok) throw new Error('Failed to update habit log');
    await loadAllData();
  } catch (err) {
    console.error(err);
    alert('Unable to toggle habit completion status.');
  }
}

// ==========================================================================
// 5. Habit Management View
// ==========================================================================
function renderHabitManagement() {
  const fullList = document.getElementById('fullHabitList');
  if (!fullList) return;
  fullList.innerHTML = '';

  const searchVal = (document.getElementById('habitSearchInput')?.value || '').toLowerCase();
  const catVal = document.getElementById('categoryFilter')?.value || 'ALL';
  const prioVal = document.getElementById('priorityFilter')?.value || 'ALL';

  const filtered = habits.filter(h => {
    const matchesSearch = h.name.toLowerCase().includes(searchVal) || (h.description && h.description.toLowerCase().includes(searchVal));
    const matchesCat = catVal === 'ALL' || h.category === catVal;
    const matchesPrio = prioVal === 'ALL' || h.priority === prioVal;
    return matchesSearch && matchesCat && matchesPrio;
  });

  if (filtered.length === 0) {
    fullList.innerHTML = `<li class="habit-item" style="justify-content: center; color: var(--text-muted);">No habits match the search criteria.</li>`;
  }

  filtered.forEach(habit => {
    const item = document.createElement('li');
    item.className = 'habit-item';

    item.innerHTML = `
      <div class="habit-main">
        <span style="font-size: 1.5rem;">${habit.icon || '⚡'}</span>
        <div>
          <div class="habit-name">${habit.name}</div>
          <div class="habit-meta">
            <span class="cat-tag ${habit.category}">${habit.category}</span>
            <span>Priority: ${habit.priority}</span>
            <span>Reminder: ${habit.reminderTime}</span>
          </div>
        </div>
      </div>
      <div class="actions" style="display: flex; gap: 8px;">
        <button class="btn btn-outline" onclick="duplicateHabit('${habit.id}')"><i class="fa-solid fa-copy"></i> Duplicate</button>
        <button class="btn btn-outline" onclick="deleteHabit('${habit.id}')" style="color: #DC2626;"><i class="fa-solid fa-trash"></i> Delete</button>
      </div>
    `;
    fullList.appendChild(item);
  });

  // Attach search listeners
  document.getElementById('habitSearchInput')?.addEventListener('input', renderHabitManagement);
  document.getElementById('categoryFilter')?.addEventListener('change', renderHabitManagement);
  document.getElementById('priorityFilter')?.addEventListener('change', renderHabitManagement);
}

async function duplicateHabit(id) {
  try {
    const res = await fetch(`/api/habits/${id}/duplicate`, { method: 'POST' });
    if (res.ok) await loadAllData();
  } catch (err) {
    console.error(err);
  }
}

async function deleteHabit(id) {
  if (!confirm('Are you sure you want to delete this habit?')) return;
  try {
    const res = await fetch(`/api/habits/${id}`, { method: 'DELETE' });
    if (res.ok) await loadAllData();
  } catch (err) {
    console.error(err);
  }
}

// ==========================================================================
// 6. Modals Handler
// ==========================================================================
function initModals() {
  const modal = document.getElementById('habitModal');
  const openBtns = [document.getElementById('openAddHabitBtn'), document.getElementById('openAddHabitBtn2')];
  const closeBtn = document.getElementById('closeHabitModalBtn');
  const cancelBtn = document.getElementById('cancelHabitModalBtn');
  const form = document.getElementById('habitModalForm');

  openBtns.forEach(b => b?.addEventListener('click', () => {
    form.reset();
    document.getElementById('modalHabitId').value = '';
    document.getElementById('modalTitle').textContent = 'Add New Habit';
    modal.classList.remove('hidden');
  }));

  const closeModal = () => modal.classList.add('hidden');
  closeBtn?.addEventListener('click', closeModal);
  cancelBtn?.addEventListener('click', closeModal);

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const habitId = document.getElementById('modalHabitId').value;
    const name = document.getElementById('mName').value.trim();
    const category = document.getElementById('mCategory').value;
    const priority = document.getElementById('mPriority').value;
    const targetValue = parseFloat(document.getElementById('mTargetValue').value) || 1;
    const unit = document.getElementById('mUnit').value.trim();

    const payload = { name, category, priority, targetValue, unit };

    try {
      const url = habitId ? `/api/habits/${habitId}` : '/api/habits';
      const method = habitId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        closeModal();
        await loadAllData();
      }
    } catch (err) {
      console.error(err);
    }
  });
}

function openEditHabitModal(id) {
  const habit = habits.find(h => h.id === id);
  if (!habit) return;
  document.getElementById('modalHabitId').value = habit.id;
  document.getElementById('mName').value = habit.name;
  document.getElementById('mCategory').value = habit.category;
  document.getElementById('mPriority').value = habit.priority;
  document.getElementById('mTargetValue').value = habit.targetValue;
  document.getElementById('mUnit').value = habit.unit;
  document.getElementById('modalTitle').textContent = 'Edit Habit';
  document.getElementById('habitModal').classList.remove('hidden');
}

// ==========================================================================
// 7. AI Natural Language Parser
// ==========================================================================
function initAiParser() {
  const runBtn = document.getElementById('runAiParseBtn');
  const input = document.getElementById('aiPromptInput');
  const resultBox = document.getElementById('aiResultCard');

  runBtn?.addEventListener('click', async () => {
    const prompt = input.value.trim();
    if (!prompt) return alert('Please enter a natural language habit request');

    try {
      const res = await fetch('/api/ai/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      });

      if (!res.ok) throw new Error('AI parse failed');

      const parsed = await res.json();
      resultBox.classList.remove('hidden');
      resultBox.innerHTML = `
        <div style="background: #F0FDF4; border: 1px solid #BBF7D0; padding: 16px; border-radius: 12px; margin-top: 16px;">
          <h4 style="color: #065F46;"><i class="fa-solid fa-check-circle"></i> AI Parsed Habit Successfully!</h4>
          <ul style="margin-top: 8px; font-size: 0.9rem; line-height: 1.6; color: #064E3B;">
            <li><strong>Habit Name:</strong> ${parsed.name}</li>
            <li><strong>Category:</strong> ${parsed.category}</li>
            <li><strong>Target:</strong> ${parsed.targetValue} ${parsed.unit}</li>
            <li><strong>Reminder Time:</strong> ${parsed.reminderTime}</li>
          </ul>
          <button class="btn btn-primary" style="margin-top: 12px;" onclick='saveAiParsedHabit(${JSON.stringify(parsed)})'>Add This Habit Now</button>
        </div>
      `;
    } catch (err) {
      console.error(err);
      alert('Unable to parse habit with AI.');
    }
  });
}

async function saveAiParsedHabit(habitData) {
  try {
    const res = await fetch('/api/habits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(habitData)
    });
    if (res.ok) {
      alert('Habit created successfully!');
      document.getElementById('aiResultCard').classList.add('hidden');
      document.getElementById('aiPromptInput').value = '';
      await loadAllData();
    }
  } catch (err) {
    console.error(err);
  }
}

// ==========================================================================
// 8. Analytics & GitHub Heatmap Rendering
// ==========================================================================
let lineChartInstance = null;
let pieChartInstance = null;

function renderAnalyticsCharts() {
  // Line Chart
  const lineCtx = document.getElementById('lineChartCanvas')?.getContext('2d');
  if (lineCtx) {
    if (lineChartInstance) lineChartInstance.destroy();
    lineChartInstance = new Chart(lineCtx, {
      type: 'line',
      data: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [{
          label: 'Completed Habits',
          data: [3, 4, 2, 5, 4, 6, 5],
          borderColor: '#7C65F6',
          backgroundColor: 'rgba(124, 101, 246, 0.15)',
          fill: true,
          tension: 0.4
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }

  // Pie Chart
  const pieCtx = document.getElementById('pieChartCanvas')?.getContext('2d');
  if (pieCtx) {
    if (pieChartInstance) pieChartInstance.destroy();
    pieChartInstance = new Chart(pieCtx, {
      type: 'doughnut',
      data: {
        labels: ['Health', 'Fitness', 'Reading', 'Meditation', 'Study'],
        datasets: [{
          data: [3, 2, 4, 2, 3],
          backgroundColor: ['#00C896', '#FF5630', '#FFB800', '#9333EA', '#0284C7']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }

  // GitHub Heatmap (365 days)
  const heatmapGrid = document.getElementById('heatmapGrid');
  if (heatmapGrid) {
    heatmapGrid.innerHTML = '';
    for (let i = 0; i < 364; i++) {
      const cell = document.createElement('div');
      const lvl = Math.floor(Math.random() * 5);
      cell.className = `heatmap-cell ${lvl > 0 ? 'level-' + lvl : ''}`;
      cell.title = `Day ${i + 1}: ${lvl * 2} habits completed`;
      heatmapGrid.appendChild(cell);
    }
  }
}

// ==========================================================================
// 9. Calendar Rendering
// ==========================================================================
let currentCalDate = new Date();
let selectedCalDate = new Date();

function initCalendar() {
  document.getElementById('prevMonthBtn')?.addEventListener('click', () => {
    currentCalDate.setMonth(currentCalDate.getMonth() - 1);
    renderCalendar();
  });

  document.getElementById('nextMonthBtn')?.addEventListener('click', () => {
    currentCalDate.setMonth(currentCalDate.getMonth() + 1);
    renderCalendar();
  });

  document.getElementById('todayMonthBtn')?.addEventListener('click', () => {
    currentCalDate = new Date();
    selectedCalDate = new Date();
    renderCalendar();
  });
}

function renderCalendar() {
  const grid = document.getElementById('calendarGrid');
  const monthTitle = document.getElementById('calendarMonthTitle');
  if (!grid || !monthTitle) return;

  grid.innerHTML = '';
  const year = currentCalDate.getFullYear();
  const month = currentCalDate.getMonth();

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  monthTitle.textContent = `${monthNames[month]} ${year}`;

  const firstDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();

  const todayStr = new Date().toISOString().slice(0, 10);
  const selectedStr = selectedCalDate.toISOString().slice(0, 10);

  // Render empty padding cells for start of month
  for (let i = 0; i < firstDay; i++) {
    const emptyCell = document.createElement('div');
    emptyCell.className = 'ios-day-cell empty';
    grid.appendChild(emptyCell);
  }

  // Render date cells
  for (let d = 1; d <= totalDays; d++) {
    const dateObj = new Date(year, month, d);
    const dateStr = dateObj.toISOString().slice(0, 10);
    const isToday = dateStr === todayStr;
    const isSelected = dateStr === selectedStr;

    const dayCell = document.createElement('div');
    dayCell.className = `ios-day-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`;

    const numSpan = document.createElement('div');
    numSpan.className = 'ios-day-num';
    numSpan.textContent = d;
    dayCell.appendChild(numSpan);

    // Multi-dot indicator
    const dotsRow = document.createElement('div');
    dotsRow.className = 'ios-dots-row';

    if (d % 2 === 0) {
      const dot1 = document.createElement('span');
      dot1.className = 'ios-dot dot-complete';
      dotsRow.appendChild(dot1);
    }
    if (d % 3 === 0) {
      const dot2 = document.createElement('span');
      dot2.className = 'ios-dot dot-partial';
      dotsRow.appendChild(dot2);
    }
    dayCell.appendChild(dotsRow);

    dayCell.onclick = () => {
      selectedCalDate = dateObj;
      renderCalendar();
    };

    grid.appendChild(dayCell);
  }

  renderAgendaForDate(selectedCalDate);
}

function renderAgendaForDate(date) {
  const selectedText = document.getElementById('calSelectedDateText');
  const agendaList = document.getElementById('calDateHabitsList');
  if (!selectedText || !agendaList) return;

  const dateStr = date.toISOString().slice(0, 10);
  const formattedDate = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  selectedText.textContent = formattedDate;

  agendaList.innerHTML = '';
  const activeHabits = habits.filter(h => h.status !== 'archived');

  if (activeHabits.length === 0) {
    agendaList.innerHTML = `<div class="ios-agenda-item"><span class="ios-agenda-title">No habits scheduled for this day</span></div>`;
    return;
  }

  activeHabits.forEach(h => {
    const isCompleted = h.lastCompleted === dateStr;
    const item = document.createElement('div');
    item.className = 'ios-agenda-item';
    item.style.borderLeftColor = h.color || 'var(--purple-main)';

    item.innerHTML = `
      <div>
        <div class="ios-agenda-title">${h.icon || '⚡'} ${h.name}</div>
        <div class="ios-agenda-sub">${h.category} • Target: ${h.targetValue} ${h.unit}</div>
      </div>
      <span class="cat-tag ${h.category}">${isCompleted ? 'Completed ✓' : 'Pending'}</span>
    `;
    agendaList.appendChild(item);
  });
}

// ==========================================================================
// 10. Mood & Journal Tracker
// ==========================================================================
function initMoodTracker() {
  const moodBtns = document.querySelectorAll('.mood-btn');
  moodBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      moodBtns.forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedMood = btn.dataset.mood;

      try {
        await fetch('/api/moods', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mood: selectedMood })
        });
        document.getElementById('moodStatusMsg').textContent = `Logged mood: ${selectedMood} 😄`;
      } catch (err) {
        console.error(err);
      }
    });
  });
}

function initJournalForm() {
  const form = document.getElementById('journalForm');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('journalTitle').value;
    const content = document.getElementById('journalContent').value;

    try {
      const res = await fetch('/api/journals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content })
      });

      if (res.ok) {
        form.reset();
        alert('Journal entry saved!');
      }
    } catch (err) {
      console.error(err);
    }
  });
}

// ==========================================================================
// 11. Reports & CSV/PDF Export
// ==========================================================================
function initReports() {
  document.getElementById('exportCsvBtn')?.addEventListener('click', () => {
    let csv = 'Date,Habit Name,Category,Target,Status\n';
    habits.forEach(h => {
      csv += `${new Date().toISOString().slice(0,10)},"${h.name}",${h.category},${h.targetValue} ${h.unit},Active\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'habit_tracker_report.csv';
    a.click();
  });

  document.getElementById('exportPdfBtn')?.addEventListener('click', () => {
    window.print();
  });
}

// ==========================================================================
// 12. Theme Toggler & User Gamification
// ==========================================================================
function initThemeToggle() {
  document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
  });
}

function renderUserGamification() {
  if (!currentUser) return;
  const level = currentUser.level || 1;
  const xp = currentUser.xp || 0;
  const coins = currentUser.coins || 0;

  document.getElementById('navUserLevel').textContent = `Lvl ${level}`;
  document.getElementById('navUserName').textContent = currentUser.name;
  document.getElementById('dashLevelNum').textContent = level;
  document.getElementById('dashCoins').textContent = coins;

  const nextLevelXp = level * 200;
  const xpPct = Math.min(100, Math.round((xp / nextLevelXp) * 100));

  const xpFill = document.getElementById('xpFill');
  if (xpFill) xpFill.style.width = `${xpPct}%`;

  const xpText = document.getElementById('dashXpText');
  if (xpText) xpText.textContent = `${xp} / ${nextLevelXp} XP`;
}

// ==========================================================================
// 13. 3D Floating Ball & Circle Custom Cursor Logic
// ==========================================================================
function initCustomCursor() {
  const dot = document.getElementById('customCursorDot');
  const circle = document.getElementById('customCursorCircle');
  if (!dot || !circle) return;

  let mouseX = window.innerWidth / 2;
  let mouseY = window.innerHeight / 2;
  let circleX = mouseX;
  let circleY = mouseY;

  window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    dot.style.left = `${mouseX}px`;
    dot.style.top = `${mouseY}px`;
  });

  function animateCircle() {
    circleX += (mouseX - circleX) * 0.18;
    circleY += (mouseY - circleY) * 0.18;
    circle.style.left = `${circleX}px`;
    circle.style.top = `${circleY}px`;
    requestAnimationFrame(animateCircle);
  }
  requestAnimationFrame(animateCircle);

  // Magnetic hover effect on interactive elements
  document.addEventListener('mouseover', (e) => {
    const target = e.target.closest('button, a, input, select, textarea, .card, .habit-item, .nav-btn, .check-btn, .mood-btn, .badge-card');
    if (target) {
      dot.classList.add('hover-active');
      circle.classList.add('hover-active');
    }
  });

  document.addEventListener('mouseout', (e) => {
    const target = e.target.closest('button, a, input, select, textarea, .card, .habit-item, .nav-btn, .check-btn, .mood-btn, .badge-card');
    if (target) {
      dot.classList.remove('hover-active');
      circle.classList.remove('hover-active');
    }
  });
}
