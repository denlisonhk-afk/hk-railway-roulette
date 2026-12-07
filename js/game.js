(function () {
  const stations = window.STATIONS || [];
  const ticker = document.getElementById("ticker");
  const wheel = document.getElementById("wheel");
  const hub = document.getElementById("hub");
  const play = document.getElementById("play");
  const go = document.getElementById("go");
  const poolNote = document.getElementById("pool-note");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!stations.length || !go || !play) {
    if (play) {
      play.innerHTML = "<h2>車站資料未載入</h2><p class=\"prompt\">請用呢個資料夾入面嘅 index.html 開啟遊戲。</p>";
    }
    return;
  }

  poolNote.textContent = "全港 " + stations.length + " 個站都有機會出到，包括港鐵同輕鐵。輪盤只顯示顏色，等你可以自己估。";

  const recent = [];
  let current = null;
  let spinning = false;

  function textOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (c) {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    const L = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    return L > 0.42 ? "#172033" : "#ffffff";
  }

  function pickStation() {
    const blocked = new Set(recent);
    let pool = stations.filter(function (station) { return !blocked.has(station.id); });
    if (!pool.length) {
      const last = recent[recent.length - 1];
      pool = stations.filter(function (station) { return station.id !== last; });
    }
    if (!pool.length) pool = stations.slice();
    const choice = pool[Math.floor(Math.random() * pool.length)];
    recent.push(choice.id);
    if (recent.length > 8) recent.shift();
    return choice;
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

  function showIdle() {
    clear(play);
    play.append(
      el("h2", null, "準備好未？"),
      el("p", "prompt", "撳下面個大掣，輪盤就會轉。停低之後，你睇相估下係邊度。")
    );
    ticker.textContent = "準備好未？";
    hub.textContent = "鐵路";
    go.textContent = "開始";
    go.disabled = false;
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

  function runTicker(answerName) {
    const names = stations.map(function (station) { return station.name; }).filter(function (name) {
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
        ticker.textContent = names[i % names.length];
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

  function showGuess(station) {
    clear(play);
    play.append(el("h2", null, "你估下係邊度？"));
    if (station.image) {
      const img = document.createElement("img");
      img.className = "photo";
      img.src = station.image;
      img.alt = "一張地方相片，答案未揭曉";
      img.addEventListener("error", function () {
        if (img.parentNode) img.replaceWith(fallbackTile(station, false));
      });
      play.append(img);
    } else {
      play.append(fallbackTile(station, false));
    }
    play.append(el("p", "prompt", "睇完相，同同學講下你估係邊個站。估完先至撳「睇答案」。"));
    go.textContent = "睇答案";
    go.disabled = false;
    go.focus({ preventScroll: true });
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

  function showReveal(station) {
    clear(play);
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
    if (station.image && station.credit) {
      const img = document.createElement("img");
      img.className = "photo";
      img.src = station.image;
      img.alt = place + "，" + station.name + "站";
      play.append(img);
      play.append(creditLine(station.credit));
    } else {
      play.append(fallbackTile(station, true));
      play.append(el("p", "credit", "今次用顏色卡，因為未找到可以放心用嘅相片。"));
    }
    ticker.textContent = station.name;
    hub.textContent = "中";
    go.textContent = "再嚟一次";
    go.disabled = false;
    go.focus({ preventScroll: true });
  }

  const LINE_COLOURS = {
    "港島線": "#007DC5",
    "荃灣線": "#E2231A",
    "觀塘線": "#00A650",
    "東涌線": "#F7943E",
    "將軍澳線": "#7D499D",
    "東鐵線": "#5EB6E4",
    "屯馬線": "#9A3E0B",
    "南港島線": "#B5BD00",
    "機場快線": "#1C7670",
    "迪士尼線": "#F550A6",
    "輕鐵": "#C9A227"
  };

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

  function startRound() {
    if (spinning) return;
    spinning = true;
    current = pickStation();
    go.disabled = true;
    go.textContent = "轉緊…";
    clear(play);
    play.append(el("h2", null, "輪盤轉緊…"));
    play.append(el("p", "prompt", "等佢停低，就會見到一張相。而家未講答案。"));
    Promise.all([spinWheel(), runTicker(current.name)]).then(function () {
      spinning = false;
      ticker.textContent = "？";
      hub.textContent = "？";
      showGuess(current);
    });
  }

  go.addEventListener("click", function () {
    if (spinning) return;
    if (!current || go.textContent === "開始" || go.textContent === "再嚟一次") {
      startRound();
      return;
    }
    if (go.textContent === "睇答案" && current) showReveal(current);
  });

  showIdle();
})();
