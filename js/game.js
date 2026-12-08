(function () {
  const stations = window.STATIONS || [];
  const ticker = document.getElementById("ticker");
  const wheel = document.getElementById("wheel");
  const hub = document.getElementById("hub");
  const play = document.getElementById("play");
  const go = document.getElementById("go");
  const poolNote = document.getElementById("pool-note");
  const lineGrid = document.getElementById("line-grid");
  const lineHint = document.getElementById("line-hint");
  const selectAllBtn = document.getElementById("select-all");
  const clearAllBtn = document.getElementById("clear-all");
  const scoreValue = document.getElementById("score-value");
  const roundValue = document.getElementById("round-value");
  const roundMaxEl = document.getElementById("round-max");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!stations.length || !go || !play || !lineGrid) {
    if (play) {
      play.innerHTML = "<h2>車站資料未載入</h2><p class=\"prompt\">請用呢個資料夾入面嘅 index.html 開啟遊戲。</p>";
    }
    return;
  }

  const ROUND_MAX = 10;
  if (roundMaxEl) roundMaxEl.textContent = String(ROUND_MAX);

  const LINE_COLOURS = {
    "全部車站": "#172033",
    "港島線": "#007DC5",
    "荃灣線": "#E2231A",
    "觀塘線": "#00A650",
    "東涌線": "#F7943E",
    "將軍澳線": "#7D499D",
    "東鐵線": "#5EB6E4",
    "屯馬線": "#9A3E0B",
    "南港島線": "#B5BD00",
    "輕鐵": "#C9A227",
    "機場快線": "#1C7670",
    "欣澳": "#F550A6",
    "迪士尼線": "#F550A6"
  };

  const LINE_OPTIONS = [
    { id: "ALL", label: "全部車站", kind: "all" },
    { id: "ISL", label: "港島線", kind: "line", match: ["港島線"] },
    { id: "TWL", label: "荃灣線", kind: "line", match: ["荃灣線"] },
    { id: "KTL", label: "觀塘線", kind: "line", match: ["觀塘線"] },
    { id: "TCL", label: "東涌線", kind: "line", match: ["東涌線", "迪士尼線"] },
    { id: "TKL", label: "將軍澳線", kind: "line", match: ["將軍澳線"] },
    { id: "EAL", label: "東鐵線", kind: "line", match: ["東鐵線"] },
    { id: "TML", label: "屯馬線", kind: "line", match: ["屯馬線"] },
    { id: "SIL", label: "南港島線", kind: "line", match: ["南港島線"] },
    { id: "LRT", label: "輕鐵", kind: "line", match: ["輕鐵"] },
    { id: "AEL", label: "機場快線", kind: "line", match: ["機場快線"] },
    { id: "SUN", label: "欣澳", kind: "station", stationId: "SUN" }
  ];

  const checked = Object.create(null);
  LINE_OPTIONS.forEach(function (opt) { checked[opt.id] = opt.id === "ALL"; });

  const recent = [];
  let current = null;
  let spinning = false;
  let phase = "idle";
  let answered = false;
  let score = 0;
  let roundPlayed = 0;

  function updateScoreboard() {
    if (scoreValue) scoreValue.textContent = String(score);
    if (roundValue) roundValue.textContent = String(roundPlayed);
  }

  function resetScore() {
    score = 0;
    roundPlayed = 0;
    updateScoreboard();
  }

  function textOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (c) {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    const L = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    return L > 0.42 ? "#172033" : "#ffffff";
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function activePool() {
    if (checked.ALL) return stations.slice();
    const ids = new Set();
    const pool = [];
    LINE_OPTIONS.forEach(function (opt) {
      if (!checked[opt.id] || opt.kind === "all") return;
      if (opt.kind === "station") {
        stations.forEach(function (station) {
          if (station.id === opt.stationId || station.name === "欣澳") {
            if (!ids.has(station.id)) {
              ids.add(station.id);
              pool.push(station);
            }
          }
        });
        return;
      }
      stations.forEach(function (station) {
        const hit = (station.lines || []).some(function (line) {
          return opt.match.indexOf(line) !== -1;
        });
        if (hit && !ids.has(station.id)) {
          ids.add(station.id);
          pool.push(station);
        }
      });
    });
    return pool;
  }

  function selectedLabels() {
    if (checked.ALL) return ["全部車站"];
    return LINE_OPTIONS.filter(function (opt) {
      return opt.kind !== "all" && checked[opt.id];
    }).map(function (opt) { return opt.label; });
  }

  function updatePoolNote() {
    const pool = activePool();
    const labels = selectedLabels();
    if (!labels.length) {
      poolNote.textContent = "未剔線路 · 請最少剔一條";
      if (lineHint) lineHint.textContent = "最少剔一條線，或者剔「全部車站」。";
      if (phase === "idle" || phase === "final") go.disabled = true;
      return pool;
    }
    poolNote.textContent = "而家玩：" + labels.join("＋") + " · " + pool.length + " 個站";
    if (lineHint) {
      lineHint.textContent = pool.length
        ? "可以同時剔多條線。估站揀三個站名，啱就加一分；十題一局。"
        : "呢個組合暫時搵唔到車站，請再剔其他線。";
    }
    if (phase === "idle" || phase === "final") go.disabled = !pool.length;
    return pool;
  }

  function setPickerEnabled(on) {
    lineGrid.querySelectorAll("input[type=checkbox]").forEach(function (input) {
      input.disabled = !on;
    });
    if (selectAllBtn) selectAllBtn.disabled = !on;
    if (clearAllBtn) clearAllBtn.disabled = !on;
    lineGrid.classList.toggle("is-locked", !on);
  }

  function renderLineGrid() {
    clear(lineGrid);
    LINE_OPTIONS.forEach(function (opt) {
      const label = el("label", "line-chip" + (opt.kind === "all" ? " line-chip-all" : ""));
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = opt.id;
      input.checked = !!checked[opt.id];
      input.setAttribute("aria-label", opt.label);
      const swatch = el("span", "chip-swatch");
      const bg = LINE_COLOURS[opt.label] || "#172033";
      swatch.style.background = bg;
      const name = el("span", "chip-name", opt.label);
      label.style.setProperty("--chip", bg);
      label.append(input, swatch, name);
      input.addEventListener("change", function () {
        if (phase !== "idle" && phase !== "final") {
          input.checked = !!checked[opt.id];
          return;
        }
        if (opt.kind === "all") {
          if (input.checked) {
            LINE_OPTIONS.forEach(function (other) {
              checked[other.id] = other.id === "ALL";
            });
          } else {
            checked.ALL = false;
          }
        } else {
          checked[opt.id] = input.checked;
          if (input.checked) checked.ALL = false;
        }
        syncChipChecks();
        updatePoolNote();
      });
      lineGrid.append(label);
    });
    setPickerEnabled(phase === "idle" || phase === "final");
  }

  function syncChipChecks() {
    lineGrid.querySelectorAll("input[type=checkbox]").forEach(function (input) {
      input.checked = !!checked[input.value];
    });
  }

  function pickStation(pool) {
    const blocked = new Set(recent);
    let choices = pool.filter(function (station) { return !blocked.has(station.id); });
    if (!choices.length) {
      const last = recent[recent.length - 1];
      choices = pool.filter(function (station) { return station.id !== last; });
    }
    if (!choices.length) choices = pool.slice();
    const choice = choices[Math.floor(Math.random() * choices.length)];
    recent.push(choice.id);
    if (recent.length > 8) recent.shift();
    return choice;
  }

  function pickChoices(correct, pool) {
    const poolIds = new Set(pool.map(function (s) { return s.id; }));
    let outside = stations.filter(function (s) {
      return s.id !== correct.id && !poolIds.has(s.id);
    });
    let inside = pool.filter(function (s) { return s.id !== correct.id; });
    outside = shuffle(outside);
    inside = shuffle(inside);
    const distractors = [];
    while (distractors.length < 2 && outside.length) distractors.push(outside.shift());
    while (distractors.length < 2 && inside.length) distractors.push(inside.shift());
    return shuffle([correct].concat(distractors));
  }

  function showIdle() {
    phase = "idle";
    answered = false;
    current = null;
    clear(play);
    play.append(
      el("h2", null, "準備好未？"),
      el("p", "prompt", "剔好線路之後撳開始。轉完睇相，由三個站名揀答案；啱就加一分，一共十題。想中途完局可撳「提早完局」。")
    );
    ticker.textContent = "準備好未？";
    hub.textContent = "鐵路";
    go.textContent = roundPlayed > 0 ? "繼續" : "開始";
    setPickerEnabled(true);
    updatePoolNote();
    updateScoreboard();
  }

  function showFinal() {
    phase = "final";
    answered = false;
    current = null;
    setPickerEnabled(true);
    clear(play);
    const card = el("div", "final-card");
    card.append(el("h2", null, "今局完啦！"));
    card.append(el("p", "final-score", score + "／" + ROUND_MAX + " 分"));
    card.append(el("p", "prompt", "想再玩就撳「再開一局」，分數會歸零。亦可先改剔線路。"));
    play.append(card);
    ticker.textContent = "完";
    hub.textContent = String(score);
    go.textContent = "再開一局";
    go.disabled = false;
    updateScoreboard();
  }

  function spinWheel() {
    const turns = 5 + Math.floor(Math.random() * 3);
    const end = turns * 360 + Math.floor(Math.random() * 360);
    wheel.classList.remove("spinning");
    wheel.style.transform = "none";
    void wheel.offsetWidth;
    if (reduceMotion) return Promise.resolve();
    return new Promise(function (resolve) {
      const done = function () {
        wheel.removeEventListener("animationend", done);
        resolve();
      };
      wheel.addEventListener("animationend", done);
      wheel.style.setProperty("--end", end + "deg");
      wheel.classList.add("spinning");
      window.setTimeout(resolve, 5200);
    });
  }

  function runTicker(answerName, pool) {
    const names = pool.map(function (station) { return station.name; }).filter(function (name) {
      return name !== answerName;
    });
    for (let i = names.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = names[i];
      names[i] = names[j];
      names[j] = swap;
    }
    if (reduceMotion) {
      ticker.textContent = "？";
      hub.textContent = "？";
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      let i = 0;
      let elapsed = 0;
      const step = function () {
        ticker.textContent = names.length ? names[i % names.length] : "？";
        hub.textContent = "轉";
        i += 1;
        const wait = Math.min(340, 70 * Math.pow(1.08, i));
        elapsed += wait;
        if (elapsed > 4400) {
          ticker.textContent = "？";
          hub.textContent = "？";
          resolve();
          return;
        }
        window.setTimeout(step, wait);
      };
      step();
    });
  }

  function fallbackTile(station, revealed) {
    const tile = el("div", "fallback");
    tile.style.background = station.colour;
    tile.style.color = textOn(station.colour);
    tile.append(
      el("p", "fallback-kicker", "未有相片"),
      el("p", "fallback-q", revealed ? station.name + "站" : "估下係邊個站？")
    );
    return tile;
  }

  function lineColour(line) {
    return LINE_COLOURS[line] || "#172033";
  }

  function creditLine(credit) {
    const p = el("p", "credit");
    p.append(document.createTextNode("相片來源：" + credit.author + " · "));
    if (credit.licenseUrl) {
      const a = document.createElement("a");
      a.href = credit.licenseUrl;
      a.textContent = credit.license;
      p.append(a);
    } else {
      p.append(document.createTextNode(credit.license || ""));
    }
    if (credit.sourceUrl) {
      p.append(document.createTextNode(" · "));
      const src = document.createElement("a");
      src.href = credit.sourceUrl;
      src.textContent = "來源頁";
      p.append(src);
    }
    return p;
  }

  function appendPhoto(station, revealed) {
    if (station.image) {
      const img = document.createElement("img");
      img.className = "photo";
      img.src = station.image;
      img.alt = revealed
        ? ((station.imageKind === "station" ? station.name + "站" : station.landmark) + "，" + station.name + "站")
        : "一張地方相片，答案未揭曉";
      img.addEventListener("error", function () {
        if (img.parentNode) img.replaceWith(fallbackTile(station, revealed));
      });
      play.append(img);
      return;
    }
    play.append(fallbackTile(station, revealed));
  }

  function appendRevealDetails(station) {
    const lines = el("div", "lines");
    station.lines.forEach(function (line) {
      const tag = el("span", "tag", line);
      const bg = lineColour(line);
      tag.style.background = bg;
      tag.style.color = textOn(bg);
      lines.append(tag);
    });
    play.append(lines);
    if (station.raceOnly) play.append(el("p", "badge", "賽馬日先開"));
    play.append(el("h2", null, station.name + "站"));
    play.append(el("p", "en-name", station.nameEn));
    const place = station.imageKind === "station" ? station.name + "站" : station.landmark;
    const placeLabel = station.image ? "相片入面：" : "想介紹：";
    play.append(el("p", "landmark-line", placeLabel + place));
    play.append(el("p", "explain", station.explain));
    if (station.image && station.credit) play.append(creditLine(station.credit));
    else if (!station.image) play.append(el("p", "credit", "今次用顏色卡，因為未找到可以放心用嘅相片。"));
  }

  function showGuess(station, pool) {
    phase = "guess";
    answered = false;
    clear(play);
    play.append(el("h2", null, "你估下係邊度？"));
    appendPhoto(station, false);
    play.append(el("p", "prompt", "睇完相，揀下面其中一個站名。"));

    const choices = pickChoices(station, pool);
    const choiceBox = el("div", "choice-grid");
    choiceBox.setAttribute("role", "group");
    choiceBox.setAttribute("aria-label", "三個站名答案");

    choices.forEach(function (option) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.textContent = option.name + "站";
      btn.dataset.id = option.id;
      btn.addEventListener("click", function () {
        if (answered || phase !== "guess") return;
        answered = true;
        phase = "reveal";
        const correct = option.id === station.id;
        if (correct) score += 1;
        roundPlayed += 1;
        updateScoreboard();
        const buttons = choiceBox.querySelectorAll(".choice-btn");
        buttons.forEach(function (b) {
          b.disabled = true;
          if (b.dataset.id === station.id) b.classList.add("is-correct");
          if (b.dataset.id === option.id && option.id !== station.id) b.classList.add("is-wrong");
        });
        const result = el("p", "answer-result", correct ? "答啱喇！＋1 分" : "唔啱喎，正確係 " + station.name + "站。");
        play.append(result);
        appendRevealDetails(station);
        ticker.textContent = station.name;
        hub.textContent = correct ? "啱" : "中";
        go.textContent = roundPlayed >= ROUND_MAX ? "睇總分" : "下一題";
        go.disabled = false;
        go.focus({ preventScroll: true });
      });
      choiceBox.append(btn);
    });

    play.append(choiceBox);
    go.textContent = roundPlayed > 0 ? "提早完局" : "揀答案";
    go.disabled = roundPlayed === 0;
  }

  function startRound() {
    if (spinning) return;
    const pool = activePool();
    if (!pool.length) {
      updatePoolNote();
      return;
    }
    spinning = true;
    phase = "spin";
    answered = false;
    setPickerEnabled(false);
    current = pickStation(pool);
    go.disabled = true;
    go.textContent = "轉緊…";
    clear(play);
    play.append(el("h2", null, "輪盤轉緊…"));
    play.append(el("p", "prompt", "等佢停低，就會見到一張相。而家未講答案。"));
    Promise.all([spinWheel(), runTicker(current.name, pool)]).then(function () {
      spinning = false;
      ticker.textContent = "？";
      hub.textContent = "？";
      showGuess(current, pool);
    });
  }

  go.addEventListener("click", function () {
    if (spinning) return;
    const label = go.textContent;
    if (label === "再開一局") {
      resetScore();
      showIdle();
      return;
    }
    if (label === "睇總分" || label === "提早完局") {
      showFinal();
      return;
    }
    if (label === "開始" || label === "繼續" || label === "下一題" || label === "再嚟一次") {
      startRound();
    }
  });

  if (selectAllBtn) {
    selectAllBtn.addEventListener("click", function () {
      if (phase !== "idle" && phase !== "final") return;
      LINE_OPTIONS.forEach(function (opt) { checked[opt.id] = opt.id === "ALL"; });
      syncChipChecks();
      updatePoolNote();
    });
  }
  if (clearAllBtn) {
    clearAllBtn.addEventListener("click", function () {
      if (phase !== "idle" && phase !== "final") return;
      LINE_OPTIONS.forEach(function (opt) { checked[opt.id] = false; });
      syncChipChecks();
      updatePoolNote();
    });
  }

  renderLineGrid();
  resetScore();
  showIdle();
})();
