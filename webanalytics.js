/* ============================================================
   📊 محرك الإحصائيات
   ============================================================ */

const Analytics = {
  STORAGE_KEY: "robot_analytics_v1",
  data: null,
  sessionStart: null,
  isElectron: false,

  init() {
    this.isElectron = !!window.electronAPI?.isElectron;
    this.sessionStart = Date.now();
    try {
      const saved = localStorage.getItem(this.STORAGE_KEY);
      this.data = saved ? JSON.parse(saved) : this._emptyData();
    } catch (e) { this.data = this._emptyData(); }
    this._ensureFields();
    this.data.sessions = (this.data.sessions || 0) + 1;
    setInterval(() => this.save(), 30000);
    window.addEventListener("beforeunload", () => {
      this.recordSessionEnd();
      this.save();
    });
  },

  _emptyData() {
    return {
      sessions: 0, totalMessages: 0, userMessages: 0, botMessages: 0,
      aiCalls: 0, localCalls: 0, aiSuccess: 0, aiErrors: 0, aiResponseTimes: [],
      commandsUsed: {}, movesUsed: {}, personasUsed: {},
      factsSaved: 0, factsTotal: 0, memoryCleared: 0,
      totalActiveTime: 0, firstUsed: new Date().toISOString(), lastUsed: new Date().toISOString(),
      dailyActivity: {}, updatesChecked: 0, updatesInstalled: 0,
    };
  },

  _ensureFields() {
    const defaults = this._emptyData();
    for (const key in defaults) {
      if (this.data[key] === undefined) this.data[key] = defaults[key];
    }
  },

  recordMessage(role, source = "local", responseTime = 0, success = true) {
    this.data.totalMessages++;
    if (role === "user") this.data.userMessages++;
    else this.data.botMessages++;
    const today = new Date().toISOString().slice(0, 10);
    this.data.dailyActivity[today] = (this.data.dailyActivity[today] || 0) + 1;
    if (role === "bot") {
      if (source === "gemini" || source === "openai") {
        this.data.aiCalls++;
        if (success) this.data.aiSuccess++; else this.data.aiErrors++;
        if (responseTime > 0) {
          this.data.aiResponseTimes.push(Math.round(responseTime));
          if (this.data.aiResponseTimes.length > 100) this.data.aiResponseTimes = this.data.aiResponseTimes.slice(-100);
        }
      } else this.data.localCalls++;
    }
    this.data.lastUsed = new Date().toISOString();
    this.save();
  },

  recordCommand(command, move = null) {
    this.data.commandsUsed[command] = (this.data.commandsUsed[command] || 0) + 1;
    if (move) this.data.movesUsed[move] = (this.data.movesUsed[move] || 0) + 1;
    this.save();
  },

  recordPersona(persona) {
    this.data.personasUsed[persona] = (this.data.personasUsed[persona] || 0) + 1;
    this.save();
  },

  recordFact() { this.data.factsSaved++; this.data.factsTotal++; this.save(); },
  recordMemoryClear() { this.data.memoryCleared++; this.data.factsTotal = 0; this.save(); },
  recordUpdateCheck() { this.data.updatesChecked++; this.save(); },
  recordUpdateInstall() { this.data.updatesInstalled++; this.save(); },

  recordSessionEnd() {
    if (this.sessionStart) {
      this.data.totalActiveTime += Math.round((Date.now() - this.sessionStart) / 1000);
      this.sessionStart = Date.now();
    }
  },

  getStats() {
    const rt = this.data.aiResponseTimes;
    const avgRT = rt.length ? Math.round(rt.reduce((a, b) => a + b, 0) / rt.length) : 0;
    return {
      sessions: this.data.sessions, totalMessages: this.data.totalMessages,
      userMessages: this.data.userMessages, botMessages: this.data.botMessages,
      aiCalls: this.data.aiCalls, localCalls: this.data.localCalls,
      aiSuccessRate: this.data.aiCalls ? Math.round((this.data.aiSuccess / this.data.aiCalls) * 100) : 0,
      aiErrors: this.data.aiErrors, aiAvgRT: avgRT,
      aiMaxRT: rt.length ? Math.max(...rt) : 0, aiMinRT: rt.length ? Math.min(...rt) : 0,
      totalActiveTime: this.data.totalActiveTime,
      firstUsed: this.data.firstUsed, lastUsed: this.data.lastUsed,
      factsSaved: this.data.factsSaved, factsTotal: this.data.factsTotal,
      memoryCleared: this.data.memoryCleared,
      commandsUsed: this.data.commandsUsed, movesUsed: this.data.movesUsed,
      personasUsed: this.data.personasUsed, dailyActivity: this.data.dailyActivity,
      updatesChecked: this.data.updatesChecked, updatesInstalled: this.data.updatesInstalled,
    };
  },

  getDailyActivity(days = 7) {
    const result = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      result.push({ date: key, label: d.toLocaleDateString("ar", { weekday: "short" }), messages: this.data.dailyActivity[key] || 0 });
    }
    return result;
  },

  getTopCommands(limit = 5) {
    return Object.entries(this.data.commandsUsed).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([cmd, count]) => ({ cmd, count }));
  },

  getTopPersonas() {
    const total = Object.values(this.data.personasUsed).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(this.data.personasUsed).sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count, percent: Math.round((count / total) * 100) }));
  },

  exportJSON() {
    return JSON.stringify({ exportedAt: new Date().toISOString(), version: "1.0.0", data: this.data, stats: this.getStats() }, null, 2);
  },

  exportCSV() {
    const s = this.getStats();
    const rows = [["المقياس", "القيمة"], ["الجلسات", s.sessions], ["إجمالي الرسائل", s.totalMessages],
      ["رسائل المستخدم", s.userMessages], ["ردود الروبوت", s.botMessages],
      ["نداءات AI", s.aiCalls], ["نداءات محلية", s.localCalls],
      ["نسبة نجاح AI (%)", s.aiSuccessRate], ["أخطاء AI", s.aiErrors],
      ["متوسط زمن الاستجابة (ms)", s.aiAvgRT], ["إجمالي وقت الاستخدام (ث)", s.totalActiveTime],
      ["حقائق محفوظة", s.factsSaved], ["فحوصات التحديث", s.updatesChecked],
      ["تحديثات مثبتة", s.updatesInstalled], ["أول استخدام", s.firstUsed], ["آخر استخدام", s.lastUsed]];
    return "\uFEFF" + rows.map((r) => r.join(",")).join("\n");
  },

  importJSON(jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed.data) { this.data = parsed.data; this._ensureFields(); this.save(); return true; }
    } catch (e) {}
    return false;
  },

  clear() { this.data = this._emptyData(); this.save(); },
  save() { try { localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data)); } catch (e) {} },
};