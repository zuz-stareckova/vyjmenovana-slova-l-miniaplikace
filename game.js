/* === NASTAVENÍ PRODEJNÍ APLIKACE (PO L) === */
const SHEETS_API_URL =
  "https://script.google.com/macros/s/AKfycbyoi5wTk2OC0wmaDd1dJjSmJ_EDgDicRfefC_EvpMjQHoWHR17iHucRhf4w9XJIwcoP/exec";
const STORAGE_PREFIX = "mlyn_l_pro_"; // odděleno od školní verze i od B

/* === STAV APLIKACE === */
const state = {
  accessCode: "",
  playerName: "Mlynářský učeň",
  currentStation: 0,
  currentSet: 1, // 1..10 nebo 11 (náhodný výběr)
  soundOn: false, // výchozí vypnuto
  currentHint: "Vyber si libovolnou minihru na mapě mlýna a splň všech 10 sad!",
  completedSets: { 1: [], 2: [], 3: [], 4: [], 5: [] }, // uložená čísla sad 1..10
  mistakesList: {}, // { "slovo": počet_chyb } pro přehled rodičům
};

function loadProgress() {
  try {
    const savedSets = localStorage.getItem(STORAGE_PREFIX + "completed");
    if (savedSets) state.completedSets = JSON.parse(savedSets);
    const savedMistakes = localStorage.getItem(STORAGE_PREFIX + "mistakes");
    if (savedMistakes) state.mistakesList = JSON.parse(savedMistakes);
  } catch (e) {}
}

function saveProgress() {
  try {
    localStorage.setItem(
      STORAGE_PREFIX + "completed",
      JSON.stringify(state.completedSets),
    );
    localStorage.setItem(
      STORAGE_PREFIX + "mistakes",
      JSON.stringify(state.mistakesList),
    );
  } catch (e) {}
}

function resetProgress() {
  if (
    !confirm(
      "Opravdu chcete smazat všechny splněné sady a přehled chyb na tomto zařízení?",
    )
  )
    return;
  state.completedSets = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  state.mistakesList = {};
  saveProgress();
  backToTrainerMap();
}

function recordMistake(label) {
  state.mistakesList[label] = (state.mistakesList[label] || 0) + 1;
  saveProgress();
}

function totalCompletedCount() {
  return [1, 2, 3, 4, 5].reduce(
    (sum, id) =>
      sum + (state.completedSets[id] ? state.completedSets[id].length : 0),
    0,
  );
}

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

/* === UNIKÁTNÍ ID ZAŘÍZENÍ + PŘIHLÁŠENÍ NA MAX. 3 ZAŘÍZENÍ === */
function getDeviceId() {
  let id = localStorage.getItem(STORAGE_PREFIX + "device_id");
  if (!id) {
    id = "DEV-" + Math.random().toString(36).substring(2, 11).toUpperCase();
    localStorage.setItem(STORAGE_PREFIX + "device_id", id);
  }
  return id;
}

async function verifyAndStartGame() {
  const codeInput = document.getElementById("access-code");
  const nameInput = document.getElementById("player-name");
  const errBox = document.getElementById("login-error");
  const code = (codeInput?.value || "").trim().toUpperCase();

  // 1. Pokud už je toto zařízení aktivované, pustíme hráče rovnou i BEZ INTERNETU
  const savedCode = localStorage.getItem(STORAGE_PREFIX + "activated_code");
  if (savedCode && (code === "" || code === savedCode)) {
    state.accessCode = savedCode;
    state.playerName =
      (nameInput?.value || "").trim() ||
      localStorage.getItem(STORAGE_PREFIX + "player_name") ||
      "Mlynářský učeň";
    localStorage.setItem(STORAGE_PREFIX + "player_name", state.playerName);
    startApp();
    return;
  }

  if (!code) {
    errBox.textContent = "Zadej prosím zakoupený přístupový kód.";
    errBox.classList.remove("hidden");
    return;
  }

  errBox.classList.add("hidden");
  const btn = document.getElementById("btn-start");
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "⏳ Ověřuji kód...";

  try {
    const deviceId = getDeviceId();
    const res = await fetch(
      `${SHEETS_API_URL}?action=check&code=${encodeURIComponent(code)}&device=${encodeURIComponent(deviceId)}`,
    );
    const data = await res.json();

    if (data.valid) {
      localStorage.setItem(STORAGE_PREFIX + "activated_code", code);
      state.accessCode = code;
      state.playerName =
        (nameInput?.value || "").trim() || data.name || "Mlynářský učeň";
      localStorage.setItem(STORAGE_PREFIX + "player_name", state.playerName);
      startApp();
    } else {
      errBox.textContent =
        data.message || "Neplatný kód nebo byl dosažen limit 3 zařízení.";
      errBox.classList.remove("hidden");
    }
  } catch (e) {
    errBox.textContent =
      "Pro první aktivaci kódu je potřeba připojení k internetu.";
    errBox.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
}

function startApp() {
  loadProgress();
  document.getElementById("screen-login").classList.add("hidden");
  document.getElementById("top-bar").classList.remove("hidden");
  document.getElementById("vodnik-widget").classList.remove("hidden");
  playSuccess();
  showMap();
}

// Při načtení stránky rovnou předvyplníme uložené jméno a kód
document.addEventListener("DOMContentLoaded", () => {
  const savedCode = localStorage.getItem(STORAGE_PREFIX + "activated_code");
  const savedName = localStorage.getItem(STORAGE_PREFIX + "player_name");
  if (savedName && document.getElementById("player-name")) {
    document.getElementById("player-name").value = savedName;
  }
  if (savedCode && document.getElementById("access-code")) {
    document.getElementById("access-code").value = savedCode;
    // Automaticky rovnou spustíme (funguje i offline)
    startApp();
  }
});

/* === ZVUKOVÉ EFEKTY (výchozí vypnuto) === */
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTone(freq, type = "sine", duration = 0.18) {
  if (!state.soundOn) return;
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    audioCtx.currentTime + duration,
  );
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playSuccess() {
  playTone(523.25, "triangle", 0.14);
  setTimeout(() => playTone(659.25, "triangle", 0.14), 120);
  setTimeout(() => playTone(783.99, "triangle", 0.25), 240);
}

function playError() {
  playTone(210, "sawtooth", 0.25);
}

function toggleSound() {
  state.soundOn = !state.soundOn;
  const btn = document.getElementById("btn-sound");
  if (btn) btn.textContent = state.soundOn ? "🔊 Zvuk" : "🔇 Ztlumeno";
}

/* === NAVIGACE A MAPA === */
function updateTopStars() {
  const el = document.getElementById("stars-count");
  if (el) el.textContent = `${totalCompletedCount()} / 45`;
}

function showMap() {
  state.currentStation = 0;
  state.currentHint =
    "Vyber si libovolné stanoviště na mapě mlýna. U většiny tě čeká 10 sad, u Truhliček 5 unikátních sad + vždy náhodný mix!";
  document.getElementById("screen-station").classList.add("hidden");
  document.getElementById("screen-victory").classList.add("hidden");
  document.getElementById("screen-map").classList.remove("hidden");
  document.getElementById("top-bar").classList.remove("hidden");

  const backBtn = document.getElementById("btn-back-map");
  if (backBtn) backBtn.classList.add("invisible-slot");
  const bubble = document.getElementById("vodnik-bubble");
  if (bubble) bubble.classList.add("hidden");

  updateTopStars();

  const names = {
    1: "1. Zrcadlová síň",
    2: "2. Truhličky pokladů",
    3: "3. Bludiště mezi pytli",
    4: "4. Mlynářova kniha",
    5: "5. Moučná váha",
  };

  for (let i = 1; i <= 5; i++) {
    const lbl = document.getElementById(`label-${i}`);
    const pin = document.getElementById(`pin-${i}`);
    const doneCount = (state.completedSets[i] || []).length;
    const max = getMaxSets(i);
    if (lbl) lbl.textContent = `${names[i]} (${doneCount}/${max})`;
    if (pin) pin.classList.toggle("done", doneCount === max);
  }
}

function renderSetSelector(stationId) {
  const bar = document.getElementById("set-selector");
  if (!bar) return;
  const doneList = state.completedSets[stationId] || [];
  let html = "";
  for (let s = 1; s <= 10; s++) {
    const isActive = state.currentSet === s;
    const isDone = doneList.includes(s);
    html += `<button class="set-btn ${isActive ? "active" : ""} ${isDone ? "completed" : ""}" onclick="openStation(${stationId}, ${s})">Sada ${s}</button>`;
  }
  const isRand = state.currentSet === 11;
  html += `<button class="set-btn set-btn-random ${isRand ? "active" : ""}" onclick="openStation(${stationId}, 11)">🎲 Náhodný mix</button>`;
  bar.innerHTML = html;
}

function completeSet(stationId, setNum) {
  const max = getMaxSets(stationId);
  const randNum = max + 1;

  if (setNum >= 1 && setNum <= max) {
    if (!state.completedSets[stationId].includes(setNum)) {
      state.completedSets[stationId].push(setNum);
      saveProgress();
    }
  }
  updateTopStars();
  renderSetSelector(stationId);
  playSuccess();

  const nextSet = setNum < max ? setNum + 1 : randNum;
  const nextLabel =
    nextSet === randNum ? "🎲 Náhodný mix" : `Sada ${nextSet} ➔`;

  const box = document.getElementById("station-feedback");
  if (box) {
    box.innerHTML = `
      <div>⭐ Výborně! ${setNum === randNum ? "Náhodný mix splněn!" : `Sada ${setNum} splněna!`} (Celkem: <strong>${totalCompletedCount()} / 45</strong>)</div>
      <div style="margin-top: 12px; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
        <button class="btn-wood" onclick="showMap()">🗺️ Mapa mlýna</button>
        <button class="btn-primary" onclick="openStation(${stationId}, ${nextSet})">${nextLabel}</button>
      </div>
    `;
    box.className = "feedback-box ok";
    box.classList.remove("hidden");
  }
}

function showFeedback(text, isOk) {
  const box = document.getElementById("station-feedback");
  if (!box) return;
  box.textContent = text;
  box.className = "feedback-box " + (isOk ? "ok" : "err");
  box.classList.remove("hidden");
}

function toggleVodnikHint() {
  const bubble = document.getElementById("vodnik-bubble");
  const hintEl = document.getElementById("klapac-hint");
  if (!bubble) return;
  if (hintEl && state.currentHint) hintEl.textContent = state.currentHint;
  bubble.classList.toggle("hidden");
}

/* === KONFIGURACE STANOVIŠŤ === */
const stationConfigs = {
  1: {
    title: "1. Zrcadlová síň",
    desc: "Klikni na kouzelné zrcadlo se správně napsaným slovem do věty.",
    bg: "mlyn_zrcadla.jpg",
  },
  2: {
    title: "2. Truhličky pokladů",
    desc: "Roztřiď kartičky se slovy do 3 správných truhliček a chytáky dej do koše!",
    bg: "mlyn_pytle.jpg",
  },
  3: {
    title: "3. Bludiště mezi pytli",
    desc: "Vyber pravopisně správnou větu a doveď mlynáře k pokladu!",
    bg: "mlyn_puda.jpg",
  },
  4: {
    title: "4. Mlynářova účetní kniha",
    desc: "V dopise jsou přesně 3 pravopisné chyby. Klikni na ně a zkontroluj je!",
    bg: "mlyn_stul.jpg",
  },
  5: {
    title: "5. Moučná váha",
    desc: "Vyvaž misku správným pytlem mouky podle hádanky.",
    bg: "mlyn_vaha.jpg",
  },
};

function openStation(id, setNum = 1) {
  state.currentStation = id;
  state.currentSet = setNum;
  const backBtn = document.getElementById("btn-back-map");
  if (backBtn) backBtn.classList.remove("invisible-slot");
  const bubble = document.getElementById("vodnik-bubble");
  if (bubble) bubble.classList.add("hidden");

  const cfg = stationConfigs[id];
  if (!cfg) return;

  document.getElementById("screen-map").classList.add("hidden");
  document.getElementById("screen-station").classList.remove("hidden");
  document.getElementById("station-feedback").classList.add("hidden");
  document.getElementById("station-title").textContent = cfg.title;
  document.getElementById("station-desc").textContent = cfg.desc;
  document.getElementById("station-bg").style.backgroundImage =
    `url('${cfg.bg}')`;

  renderSetSelector(id);
  const body = document.getElementById("station-body");
  body.innerHTML = "";

  if (id === 1) renderMirrors(body, setNum);
  if (id === 2) renderChests(body, setNum);
  if (id === 3) renderMaze(body, setNum);
  if (id === 4) renderBook(body, setNum);
  if (id === 5) renderScale(body, setNum);
}

/* === 1. ZRCADLOVÁ SÍŇ – 10 SAD × 8 VĚT (80 VĚT) === */
const r1Sets = [
  // Sada 1: Základní mlýn / mlít / blýskat / blízký
  [
    {
      sentence: "Na podzim začalo ze stromů opadávat ___.",
      options: ["listí", "lystí"],
      correct: "listí",
      hint: "„listí“ (od list) není vyjmenované slovo → měkké I.",
    },
    {
      sentence: "Mlynář začal v mlýnici ___ čerstvé obilí.",
      options: ["mlít", "mlýt"],
      correct: "mlít",
      hint: "Stavba je „mlýn“ (Ý), ale činnost „mlít“ má měkké Í!",
    },
    {
      sentence: "Na obloze se během bouřky silně ___.",
      options: ["blýská", "blíská"],
      correct: "blýská",
      hint: "„blýskat se“ je vyjmenované slovo po L → tvrdé Ý.",
    },
    {
      sentence: "V zimě jsme sjížděli kopec na nových ___.",
      options: ["lyžích", "ližích"],
      correct: "lyžích",
      hint: "„lyže“ jsou vyjmenované slovo po L → tvrdé Y.",
    },
    {
      sentence: "V neděli jsme navštívili sousední ___ vesnici.",
      options: ["blízkou", "blýzkou"],
      correct: "blízkou",
      hint: "„blízká“ (nedaleko, od blízko) → měkké Í.",
    },
    {
      sentence: "Včely na rozkvetlé louce sbírají sladký ___.",
      options: ["pyl", "pil"],
      correct: "pyl",
      hint: "Květový „pyl“ má tvrdé Y.",
    },
    {
      sentence: "Žíznivý poutník u studánky rychle ___ vodu.",
      options: ["pyl", "pil"],
      correct: "pil",
      hint: "Poutník vodu „pil“ (od pít) → měkké I.",
    },
    {
      sentence: "Na zahradě jsme vytáhli dřevěný ___ na jablka.",
      options: ["lys", "lis"],
      correct: "lis",
      hint: "Zařízení na ovoce je „lis“ → měkké I.",
    },
  ],
  // Sada 2: slyšet / lízat / lysý / plýtvat / plít
  [
    {
      sentence: "Starý mlynář má na hlavě už velkou ___ pleš.",
      options: ["lysou", "lisou"],
      correct: "lysou",
      hint: "„lysý“ (holý, bez vlasů) → tvrdé Y.",
    },
    {
      sentence: "Z dálky bylo v lese ___ veselé zpívání ptáků.",
      options: ["slíšet", "slyšet"],
      correct: "slyšet",
      hint: "„slyšet“ je vyjmenované slovo → tvrdé Y.",
    },
    {
      sentence: "Malý kocourek s chutí ___ teplou smetanu.",
      options: ["líže", "lýže"],
      correct: "líže",
      hint: "„líže“ (od lízat) → měkké Í.",
    },
    {
      sentence: "Nikdy nesmíme zbytečně ___ pitnou vodou.",
      options: ["plýtvat", "plítvat"],
      correct: "plýtvat",
      hint: "„plýtvat“ je vyjmenované slovo → tvrdé Ý.",
    },
    {
      sentence: "Babička šla na zahradu ___ plevel ze záhonku.",
      options: ["plýt", "plít"],
      correct: "plít",
      hint: "Činnost „plít“ záhonek → měkké Í.",
    },
    {
      sentence: "Pod košatou ___ na návsi stála lavička.",
      options: ["lípou", "lýpou"],
      correct: "lípou",
      hint: "Strom „lípa“ → měkké Í.",
    },
    {
      sentence: "U rybníka hlasitě ___ malý ztracený chlapec.",
      options: ["vzlykal", "vzlikal"],
      correct: "vzlykal",
      hint: "„vzlykat“ je vyjmenované slovo → tvrdé Y.",
    },
    {
      sentence: "Čaj z hořkého ___ pomáhá na žaludek.",
      options: ["pelyňku", "peliňku"],
      correct: "pelyňku",
      hint: "„pelyněk“ je vyjmenované slovo → tvrdé Y.",
    },
  ],
  // Sada 3: plynout / lýtko / mlýn / lyska / líska
  [
    {
      sentence: "V potoce za mlýnem klidně ___ čistá voda.",
      options: ["plyne", "pline"],
      correct: "plyne",
      hint: "„plynout“ je vyjmenované slovo → tvrdé Y.",
    },
    {
      sentence: "Fotbalista si při zápase narazil pravé ___.",
      options: ["lýtko", "lítko"],
      correct: "lýtko",
      hint: "Část nohy „lýtko“ → tvrdé Ý.",
    },
    {
      sentence: "U rybníka plavala černá vodní ___.",
      options: ["lyska", "líska"],
      correct: "lyska",
      hint: "Pták „lyska“ má lysinu na čele → tvrdé Y.",
    },
    {
      sentence: "U plotu roste keř zvaný ___.",
      options: ["lyska", "líska"],
      correct: "líska",
      hint: "Keř s oříšky „líska“ → měkké Í.",
    },
    {
      sentence: "Starý vodní ___ stojí u velkého splavu.",
      options: ["mlýn", "mlín"],
      correct: "mlýn",
      hint: "Stavba „mlýn“ → tvrdé Ý.",
    },
    {
      sentence: "Sýkorka je na krmítku velmi ___.",
      options: ["čilá", "čylá"],
      correct: "čilá",
      hint: "„čilá“ není vyjmenované slovo → měkké I.",
    },
    {
      sentence: "Dědeček je na zahradě vždy velmi ___.",
      options: ["pilný", "pylný"],
      correct: "pilný",
      hint: "„pilný“ (pracovitý) → měkké I.",
    },
    {
      sentence: "Na nebi se objevila prudká ___.",
      options: ["blýskavice", "blískavice"],
      correct: "blýskavice",
      hint: "„blýskavice“ (od blýskat se) → tvrdé Ý.",
    },
  ],
  // Sada 4
  [
    {
      sentence: "Na podzim sbíráme v sadu ___ oříšky.",
      options: ["lískové", "lýskové"],
      correct: "lískové",
      hint: "Od keře „líska“ → měkké Í.",
    },
    {
      sentence: "Voda v řece teče ___ a klidně.",
      options: ["plynule", "plinule"],
      correct: "plynule",
      hint: "Od „plynout“ → tvrdé Y.",
    },
    {
      sentence: "Můj bratr je výborný horský ___.",
      options: ["lyžař", "ližař"],
      correct: "lyžař",
      hint: "Od „lyže“ → tvrdé Y.",
    },
    {
      sentence: "Mám velmi dobrý ___ a všechno zaslechnu.",
      options: ["slich", "sluch"],
      correct: "sluch",
      hint: "Příbuzné ke slovu „slyšet“ je „sluch“.",
    },
    {
      sentence: "Malé kotě si po jídle dlouho ___ tlapku.",
      options: ["líže", "lýže"],
      correct: "líže",
      hint: "Od „lízat“ → měkké Í.",
    },
    {
      sentence: "U chalupy vyrostla nová ___ na dřevo.",
      options: ["kůlna", "kúlna"],
      correct: "kůlna",
      hint: "V „kůlně“ je kroužkované ů.",
    },
    {
      sentence: "Včela opyluje rozkvetlý ___ na louce.",
      options: ["pylový", "pilový"],
      correct: "pylový",
      hint: "Od „pyl“ → tvrdé Y.",
    },
    {
      sentence: "Dítě ve snu tiše ___.",
      options: ["vzlykalo", "vzlikalo"],
      correct: "vzlykalo",
      hint: "Od „vzlykat“ → tvrdé Y.",
    },
  ],
  // Sada 5
  [
    {
      sentence: "Na jaře jsme museli pečlivě ___ celý záhon.",
      options: ["vyplít", "vyplýt"],
      correct: "vyplít",
      hint: "Vytrhat plevel („plít“) → měkké Í.",
    },
    {
      sentence: "Všichni si ___ své nové učebnice.",
      options: ["listují", "lystují"],
      correct: "listují",
      hint: "Od „list“ → měkké I.",
    },
    {
      sentence: "Sousedka má na dvorku starý ___ kámen.",
      options: ["mlýnský", "mlínský"],
      correct: "mlýnský",
      hint: "Od „mlýn“ → tvrdé Ý.",
    },
    {
      sentence: "Po běhu mě bolela obě ___.",
      options: ["lýtka", "lítka"],
      correct: "lýtka",
      hint: "Od „lýtko“ → tvrdé Ý.",
    },
    {
      sentence: "Šli jsme na výlet na ___ horu.",
      options: ["Lysou", "Lisou"],
      correct: "Lysou",
      hint: "Od „lysý“ → tvrdé Y.",
    },
    {
      sentence: "Při dešti se nad lesem často ___.",
      options: ["zablýsklo", "zablísklo"],
      correct: "zablýsklo",
      hint: "Od „blýskat se“ → tvrdé Ý.",
    },
    {
      sentence: "Mlynář vylezl po žebříku až k ___.",
      options: ["mlýnici", "mlínici"],
      correct: "mlýnici",
      hint: "Od „mlýn“ → tvrdé Ý.",
    },
    {
      sentence: "Na obloze nebyl ani jeden ___ mráček.",
      options: ["malý", "malí"],
      correct: "malý",
      hint: "Ten malý mráček → vzor mladý (-ý).",
    },
  ],
  // Sada 6–10 (mix těžší a příbuzná slova)
  [
    {
      sentence: "Z úlu vylétají včely sbírat ___.",
      options: ["pyl", "pil"],
      correct: "pyl",
      hint: "Květový „pyl“ → tvrdé Y.",
    },
    {
      sentence: "Tatínek celé odpoledne ___ ovocný mošt.",
      options: ["lisoval", "lysoval"],
      correct: "lisoval",
      hint: "Od „lis“ → měkké I.",
    },
    {
      sentence: "Šli jsme ___ k babiččině chalupě.",
      options: ["blíž", "blýž"],
      correct: "blíž",
      hint: "Od „blízko“ → měkké Í.",
    },
    {
      sentence: "Rodiče mě učí, abych nikdy ___ jídlem.",
      options: ["neplýtval", "neplítval"],
      correct: "neplýtval",
      hint: "Od „plýtvat“ → tvrdé Ý.",
    },
    {
      sentence: "Byl jsem moc rád, že tě zase ___.",
      options: ["slyším", "sliším"],
      correct: "slyším",
      hint: "Od „slyšet“ → tvrdé Y.",
    },
    {
      sentence: "Na čele se mu objevila malá ___.",
      options: ["lysina", "lisina"],
      correct: "lysina",
      hint: "Od „lysý“ → tvrdé Y.",
    },
    {
      sentence: "V zimě nás baví sjezdové ___.",
      options: ["lyžování", "ližování"],
      correct: "lyžování",
      hint: "Od „lyže“ → tvrdé Y.",
    },
    {
      sentence: "Ten ___ čaj z pelyňku mi vůbec nechutná.",
      options: ["hořký", "hořkí"],
      correct: "hořký",
      hint: "Ten hořký čaj → vzor mladý (-ý).",
    },
  ],
  [
    {
      sentence: "Prázdniny na táboře vždy rychle ___.",
      options: ["uplynou", "uplinou"],
      correct: "uplynou",
      hint: "Od „plynout“ → tvrdé Y.",
    },
    {
      sentence: "Ve škole jsme dostali novou ___ papírů.",
      options: ["listinu", "lystinu"],
      correct: "listinu",
      hint: "Od „list“ → měkké I.",
    },
    {
      sentence: "Můj strýc je známý jako starý ___.",
      options: ["mlynář", "mlinář"],
      correct: "mlynář",
      hint: "Od „mlýn“ → tvrdé Y.",
    },
    {
      sentence: "Slyšel jsem tichý dětský ___.",
      options: ["vzlykot", "vzlikot"],
      correct: "vzlykot",
      hint: "Od „vzlykat“ → tvrdé Y.",
    },
    {
      sentence: "Když jsem dostal zmrzlinu, s chutí jsem ji ___.",
      options: ["lízal", "lýzal"],
      correct: "lízal",
      hint: "Od „lízat“ → měkké Í.",
    },
    {
      sentence: "Lékař mi doporučil ___ tinkturu.",
      options: ["pelyňkovou", "peliňkovou"],
      correct: "pelyňkovou",
      hint: "Od „pelyněk“ → tvrdé Y.",
    },
    {
      sentence: "Děti se učí, jak se včas ___ bouřka.",
      options: ["blýská", "blíská"],
      correct: "blýská",
      hint: "Od „blýskat se“ → tvrdé Ý.",
    },
    {
      sentence: "Můj pes rád ___ z misky čerstvou vodu.",
      options: ["pije", "pyje"],
      correct: "pije",
      hint: "Od „pít“ → měkké I.",
    },
  ],
  [
    {
      sentence: "Sestra chodí do kroužku pro ___ děti.",
      options: ["neslyšící", "neslišící"],
      correct: "neslyšící",
      hint: "Od „slyšet“ → tvrdé Y.",
    },
    {
      sentence: "Kůň si při běhu natáhl zadní ___.",
      options: ["lýtko", "lítko"],
      correct: "lýtko",
      hint: "Od „lýtko“ → tvrdé Ý.",
    },
    {
      sentence: "Na stromě zpíval krásný ___.",
      options: ["slavík", "slavyk"],
      correct: "slavík",
      hint: "„slavík“ není vyjmenované slovo → měkké Í.",
    },
    {
      sentence: "Voda v potoce ___ kolem našeho mlýna.",
      options: ["plyne", "pline"],
      correct: "plyne",
      hint: "Od „plynout“ → tvrdé Y.",
    },
    {
      sentence: "Mám na svetru ___ uzel.",
      options: ["velký", "velkí"],
      correct: "velký",
      hint: "Ten velký uzel → vzor mladý (-ý).",
    },
    {
      sentence: "Kuchařka bude na koláč ___ mák.",
      options: ["mlít", "mlýt"],
      correct: "mlít",
      hint: "Činnost „mlít“ má měkké Í!",
    },
    {
      sentence: "V zimě je na horách hodně ___.",
      options: ["lyžařů", "ližařů"],
      correct: "lyžařů",
      hint: "Od „lyže“ → tvrdé Y.",
    },
    {
      sentence: "Dědeček má na zahrádce velkou ___.",
      options: ["lípu", "lýpu"],
      correct: "lípu",
      hint: "Strom „lípa“ → měkké Í.",
    },
  ],
  [
    {
      sentence: "Na zahradě jsme viděli ___ čápů.",
      options: ["blízký", "blýzký"],
      correct: "blízký",
      hint: "Od „blízko“ → měkké Í.",
    },
    {
      sentence: "Po bouřce zůstalo na obloze ___ světlo.",
      options: ["zablýsknutí", "zablísknutí"],
      correct: "zablýsknutí",
      hint: "Od „blýskat se“ → tvrdé Ý.",
    },
    {
      sentence: "To ___ plýtvání vodou se musí zastavit.",
      options: ["zbytečné", "zbitečné"],
      correct: "zbytečné",
      hint: "„zbytečné“ (od být) → tvrdé Y.",
    },
    {
      sentence: "Včelaři hlídají ___ zátěž na loukách.",
      options: ["pylovou", "pilovou"],
      correct: "pylovou",
      hint: "Od „pyl“ → tvrdé Y.",
    },
    {
      sentence: "V lese jsme objevili ___ skálu.",
      options: ["lysou", "lisou"],
      correct: "lysou",
      hint: "Od „lysý“ → tvrdé Y.",
    },
    {
      sentence: "Celou noc jsem ___ s otevřenýma očima.",
      options: ["nespal", "nespyl"],
      correct: "nespal",
      hint: "Od „spát“.",
    },
    {
      sentence: "V koutě se schovalo malé ___.",
      options: ["lvíče", "lvýče"],
      correct: "lvíče",
      hint: "Od „lev“ → měkké Í.",
    },
    {
      sentence: "Slyšel jsem, že u vás ___ nový mlýn.",
      options: ["staví", "stavý"],
      correct: "staví",
      hint: "Od „stavět“ → měkké Í.",
    },
  ],
  [
    {
      sentence: "Mlynář vynesl z ___ plný pytel mouky.",
      options: ["mlýna", "mlína"],
      correct: "mlýna",
      hint: "Stavba „mlýn“ → tvrdé Ý.",
    },
    {
      sentence: "Holčička si při pádu rozbila ___.",
      options: ["koleno", "kolyno"],
      correct: "koleno",
      hint: "„koleno“ se píše s e.",
    },
    {
      sentence: "Na okně je z rána trochu ___.",
      options: ["rosy", "rosi"],
      correct: "rosy",
      hint: "Bez koho/čeho? Bez rosy (vzor žena → -y).",
    },
    {
      sentence: "Z dálky se ozývá ___ volání.",
      options: ["slyšitelné", "slišitelné"],
      correct: "slyšitelné",
      hint: "Od „slyšet“ → tvrdé Y.",
    },
    {
      sentence: "Babička vařila čaj z ___.",
      options: ["pelyňku", "peliňku"],
      correct: "pelyňku",
      hint: "Od „pelyněk“ → tvrdé Y.",
    },
    {
      sentence: "Při čtení rád ___ v knížkách.",
      options: ["listuji", "lystuji"],
      correct: "listuji",
      hint: "Od „list“ → měkké I.",
    },
    {
      sentence: "Na louce jsme potkali ___.",
      options: ["mladého", "mladýho"],
      correct: "mladého",
      hint: "Spisovně „mladého“.",
    },
    {
      sentence: "Malý bráška v noci často ___.",
      options: ["vzlyká", "vzliká"],
      correct: "vzlyká",
      hint: "Od „vzlykat“ → tvrdé Y.",
    },
  ],
];

function renderMirrors(container, setNum) {
  let questions;
  if (setNum === 11) {
    questions = shuffle(r1Sets.flat()).slice(0, 8);
  } else {
    questions = shuffle(r1Sets[setNum - 1] || r1Sets[0]);
  }
  let idx = 0;

  function draw() {
    const q = questions[idx];
    state.currentHint = q.hint;
    const opts = shuffle(q.options);
    container.innerHTML = `
      <div class="mirror-sentence-box">
        <div class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • Slovo ${idx + 1} z ${questions.length}</div>
        <div>${q.sentence}</div>
      </div>
      <div class="mirrors-row">
        ${opts.map((opt) => `<button class="oval-mirror" data-val="${opt}">${opt}</button>`).join("")}
      </div>
    `;
    container.querySelectorAll(".oval-mirror").forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.val === q.correct) {
          playSuccess();
          idx++;
          if (idx < questions.length) {
            document.getElementById("station-feedback").classList.add("hidden");
            draw();
          } else {
            completeSet(1, setNum);
          }
        } else {
          recordMistake(`${q.correct} (zvolil „${btn.dataset.val}“)`);
          playError();
          showFeedback(`Pozor! ${q.hint}`, false);
        }
      };
    });
  }
  draw();
}

/* === 2. TRUHLIČKY POKLADŮ – 5 UNIKÁTNÍCH SAD (3 TRUHLIČKY + KOŠ) + 6. NÁHODNÝ MIX === */
const r2SetsL = [
  // Sada 1: MLÝN / BLÝSKAT SE / SLYŠET
  {
    title: "1. část: Mlýn, blýskat se a slyšet",
    chests: [
      { id: "mlyn", title: "1. MLÝN" },
      { id: "blyskat", title: "2. BLÝSKAT SE" },
      { id: "slyset", title: "3. SLYŠET" },
    ],
    cards: [
      { w: "mlynář", target: "mlyn" },
      { w: "mlýnice", target: "mlyn" },
      { w: "mlýnský", target: "mlyn" },
      { w: "blýskavice", target: "blyskat" },
      { w: "blesk", target: "blyskat" },
      { w: "zablýsklo se", target: "blyskat" },
      { w: "sluch", target: "slyset" },
      { w: "neslyšící", target: "slyset" },
      { w: "slyšitelný", target: "slyset" },
      { w: "mlít (obilí)", target: "trap" },
      { w: "blízký", target: "trap" },
      { w: "listí", target: "trap" },
    ],
  },
  // Sada 2: PLYNOUT / LYSÝ / PYL
  {
    title: "2. část: Plynout, lysý a pyl",
    chests: [
      { id: "plynout", title: "1. PLYNOUT" },
      { id: "lysý", title: "2. LYSÝ" },
      { id: "pyl", title: "3. PYL" },
    ],
    cards: [
      { w: "plynulý", target: "plynout" },
      { w: "uplynout", target: "plynout" },
      { w: "rozplynout se", target: "plynout" },
      { w: "lysina", target: "lysý" },
      { w: "lyska (pták)", target: "lysý" },
      { w: "Lysá hora", target: "lysý" },
      { w: "pylový", target: "pyl" },
      { w: "opylovač", target: "pyl" },
      { w: "květový pyl", target: "pyl" },
      { w: "pilný (žák)", target: "trap" },
      { w: "líska (keř)", target: "trap" },
      { w: "pil (vodu)", target: "trap" },
    ],
  },
  // Sada 3: LYŽE / VZLYKAT / LÝTKO
  {
    title: "3. část: Lyže, vzlykat a lýtko",
    chests: [
      { id: "lyze", title: "1. LYŽE" },
      { id: "vzlykat", title: "2. VZLYKAT" },
      { id: "lytko", title: "3. LÝTKO" },
    ],
    cards: [
      { w: "lyžař", target: "lyze" },
      { w: "lyžování", target: "lyze" },
      { w: "lyžařský", target: "lyze" },
      { w: "vzlykot", target: "vzlykat" },
      { w: "zavzlyknutí", target: "vzlykat" },
      { w: "rozvzlykat se", target: "vzlykat" },
      { w: "lýtkový", target: "lytko" },
      { w: "obě lýtka", target: "lytko" },
      { w: "lýtka", target: "lytko" },
      { w: "líže (smetanu)", target: "trap" },
      { w: "lízátko", target: "trap" },
      { w: "lípa", target: "trap" },
    ],
  },
  // Sada 4: PLÝTVAT / PELYNĚK / MLÝN
  {
    title: "4. část: Plýtvat, pelyněk a mlýn",
    chests: [
      { id: "plytvat", title: "1. PLÝTVAT" },
      { id: "pelynek", title: "2. PELYNĚK" },
      { id: "mlyn", title: "3. MLÝN" },
    ],
    cards: [
      { w: "plýtvání", target: "plytvat" },
      { w: "neplýtvej", target: "plytvat" },
      { w: "plýtvat vodou", target: "plytvat" },
      { w: "pelyňkový", target: "pelynek" },
      { w: "pelyňku", target: "pelynek" },
      { w: "hořký pelyněk", target: "pelynek" },
      { w: "mlýnský", target: "mlyn" },
      { w: "mlynář", target: "mlyn" },
      { w: "mlýnice", target: "mlyn" },
      { w: "plít (plevel)", target: "trap" },
      { w: "lis (na ovoce)", target: "trap" },
      { w: "mlít (kávu)", target: "trap" },
    ],
  },
  // Sada 5: SLYŠET / BLÝSKAT SE / LYSÝ
  {
    title: "5. část: Slyšet, blýskat se a lysý",
    chests: [
      { id: "slyset", title: "1. SLYŠET" },
      { id: "blyskat", title: "2. BLÝSKAT SE" },
      { id: "lysý", title: "3. LYSÝ" },
    ],
    cards: [
      { w: "sluch", target: "slyset" },
      { w: "neslyšící", target: "slyset" },
      { w: "slyším", target: "slyset" },
      { w: "blesk", target: "blyskat" },
      { w: "blýskavice", target: "blyskat" },
      { w: "zablýsknutí", target: "blyskat" },
      { w: "lyska (pták)", target: "lysý" },
      { w: "lysina", target: "lysý" },
      { w: "Lysá hora", target: "lysý" },
      { w: "blíž", target: "trap" },
      { w: "líska (keř)", target: "trap" },
      { w: "listina", target: "trap" },
    ],
  },
];

function renderChests(container, setNum) {
  const cur =
    setNum === 6
      ? r2SetsL[Math.floor(Math.random() * r2SetsL.length)]
      : r2SetsL[setNum - 1] || r2SetsL[0];

  let remaining = shuffle(cur.cards);
  const placed = { trap: [] };
  cur.chests.forEach((ch) => (placed[ch.id] = []));
  let selectedWord = null;

  function checkAndPlace(wordObj, targetId) {
    if (wordObj.target === targetId) {
      playSuccess();
      remaining = remaining.filter((c) => c.w !== wordObj.w);
      placed[targetId].push(wordObj.w);
      selectedWord = null;
      document.getElementById("station-feedback").classList.add("hidden");
      draw();
      if (remaining.length === 0) {
        completeSet(2, setNum);
      }
    } else {
      recordMistake(`Truhličky: „${wordObj.w}“`);
      playError();
      const targetName =
        targetId === "trap"
          ? "Koš na chytáky"
          : cur.chests.find((c) => c.id === targetId)?.title || "truhličky";
      showFeedback(
        `Slovo „${wordObj.w}“ nepatří do ${targetName}! Zkus to znovu.`,
        false,
      );
    }
  }

  function draw() {
    state.currentHint =
      "Klikni na kartičku se slovem a pak na správnou truhličku (nebo ji přetáhni). Nepříbuzná slova patří do koše!";

    const cardsHtml = remaining
      .map(
        (c, i) => `
      <div class="drag-card ${selectedWord && selectedWord.w === c.w ? "selected-card" : ""}"
           draggable="true"
           data-idx="${i}"
           onclick="window._chestSelectCard(${i})"
           ondragstart="window._chestDragStart(event, ${i})">
        ${c.w}
      </div>`,
      )
      .join("");

    const chestsHtml = cur.chests
      .map(
        (ch) => `
      <div class="chest-dropzone chest-mini"
           onclick="window._chestDrop('${ch.id}')"
           ondragover="event.preventDefault(); this.classList.add('drag-over')"
           ondragleave="this.classList.remove('drag-over')"
           ondrop="event.preventDefault(); this.classList.remove('drag-over'); window._chestDrop('${ch.id}')">
        <img src="ikona_truhlicky.png" class="chest-img-mini" alt="${ch.title}" />
        <h4>${ch.title}</h4>
        <div class="chest-items">
          ${placed[ch.id].map((w) => `<span class="sorted-badge">${w}</span>`).join("")}
        </div>
      </div>`,
      )
      .join("");

    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 10px;">
        <span class="step-counter">${setNum === 6 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • ${cur.title} • Zbývá kartiček: ${remaining.length}</span>
      </div>
      <div class="drag-words-pool">${cardsHtml}</div>
      <div class="three-chests-row">${chestsHtml}</div>
      <div class="chest-dropzone trap-zone"
           onclick="window._chestDrop('trap')"
           ondragover="event.preventDefault(); this.classList.add('drag-over')"
           ondragleave="this.classList.remove('drag-over')"
           ondrop="event.preventDefault(); this.classList.remove('drag-over'); window._chestDrop('trap')">
        <div class="trap-header">🗑️ Koš na chytáky (nepříbuzná slova) – sem odlož slova, která nepatří ani do jedné truhličky</div>
        <div class="chest-items">
          ${placed.trap.map((w) => `<span class="trap-badge">${w}</span>`).join("")}
        </div>
      </div>
    `;
  }

  window._chestSelectCard = (i) => {
    selectedWord = remaining[i];
    draw();
  };
  window._chestDragStart = (e, i) => {
    selectedWord = remaining[i];
    e.dataTransfer.setData("text/plain", String(i));
  };
  window._chestDrop = (targetId) => {
    if (!selectedWord) return;
    checkAndPlace(selectedWord, targetId);
  };

  draw();
}

/* === 3. BLUDIŠTĚ MEZI PYTLI – 10 PEVNÝCH SAD PO 6 KROCÍCH + 11. NÁHODNÝ MIX === */
const r3MasterPool = [
  {
    good: {
      label: "Ve staré mlýnici hlasitě klape dřevěné kolo.",
      hint: "„mlýnici“ (od MLÝN) → tvrdé Ý.",
    },
    bad: {
      label: "Mlynář vynesl z mlína těžký pytel mouky.",
      hint: "„mlýna“ (od MLÝN) se píše s tvrdým Ý.",
    },
  },
  {
    good: {
      label: "Na návsi rozkvetla vysoká košatá lípa.",
      hint: "„lípa“ není vyjmenované slovo → měkké Í.",
    },
    bad: {
      label: "Pod starou lýpou stojí dřevěná lavička.",
      hint: "Strom „lípa“ má měkké Í.",
    },
  },
  {
    good: {
      label: "V noci nás probudila prudká blýskavice.",
      hint: "„blýskavice“ (od BLÝSKAT SE) → tvrdé Ý.",
    },
    bad: {
      label: "Na obloze se nebezpečně zablísklo.",
      hint: "„zablýsklo“ (od BLÝSKAT SE) má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "Babička bydlí v blízké vesnici za lesem.",
      hint: "„blízké“ (od blízko) → měkké Í.",
    },
    bad: {
      label: "Náš kamarád přišel blýž k vodnímu kolu.",
      hint: "„blíž“ (od blízko) má měkké Í.",
    },
  },
  {
    good: {
      label: "Vystoupali jsme až na větrnou Lysou horu.",
      hint: "„Lysou“ (od LYSÝ) → tvrdé Ý.",
    },
    bad: {
      label: "Na louce se objevila velká hlinitá lisina.",
      hint: "„lysina“ (od LYSÝ) má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Dědeček vylisoval sladkou jablečnou šťávu.",
      hint: "„vylisoval“ (od lis) → měkké I.",
    },
    bad: {
      label: "V sadu jsme nasbírali plný košík lýskových oříšků.",
      hint: "Keř „líska“ má měkké Í.",
    },
  },
  {
    good: {
      label: "Včely sbírají z jarních květů žlutý pyl.",
      hint: "Květový „pyl“ → tvrdé Y.",
    },
    bad: {
      label: "Čmelák pilně opiluje rozkvetlou jabloň.",
      hint: "„opyluje“ (od PYL) má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Žíznivý jelen pil čistou vodu ze studánky.",
      hint: "„pil“ (od pít) → měkké I.",
    },
    bad: {
      label: "Náš dědeček je velmi pylný a pracovitý.",
      hint: "„pilný“ (pracovitý) má měkké I.",
    },
  },
  {
    good: {
      label: "Nikdy zbytečně neplýtvej pitnou vodou.",
      hint: "„neplýtvej“ (od PLÝTVAT) → tvrdé Ý.",
    },
    bad: {
      label: "Dnes nesmíme vůbec plítvat chlebem.",
      hint: "„plýtvat“ má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "Z dálky jsme slyšeli tichý dětský vzlykot.",
      hint: "„slyšeli“ i „vzlykot“ mají tvrdé Y.",
    },
    bad: {
      label: "U potoka se najednou rozvzlýkalo malé kotě.",
      hint: "„rozvzlykalo“ má krátké tvrdé Y.",
    },
  },
  {
    good: {
      label: "V potoce za mlýnem klidně plyne čistá voda.",
      hint: "„plyne“ (od PLYNOUT) → tvrdé Y.",
    },
    bad: {
      label: "Čas na prázdninách vždy rychle upline.",
      hint: "„uplyne“ (od PLYNOUT) má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Malé kotě si vesele líže tlapku.",
      hint: "„líže“ (od lízat) → měkké Í.",
    },
    bad: {
      label: "Na horách jsme si zapůjčili nové liže.",
      hint: "„lyže“ mají tvrdé Y.",
    },
  },
  {
    good: {
      label: "Babička šla na zahradu vyplít plevel.",
      hint: "Činnost „vyplít“ (vytrhat plevel) má měkké Í.",
    },
    bad: {
      label: "Ráno musíme vyplýt celý záhon mrkve.",
      hint: "Činnost „vyplít“ (plevel) má měkké Í.",
    },
  },
  {
    good: {
      label: "Bylinný čaj z pelyňku je hodně hořký.",
      hint: "„pelyňku“ (od PELYNĚK) → tvrdé Y.",
    },
    bad: {
      label: "Na louce jsme nasbírali čerstvý peliněk.",
      hint: "„pelyněk“ má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Při běhu mě začalo bolet pravé lýtko.",
      hint: "Část nohy „lýtko“ → tvrdé Ý.",
    },
    bad: {
      label: "Fotbalista si při zápase narazil lítko.",
      hint: "„lýtko“ má tvrdé Ý.",
    },
  },
  {
    good: {
      label: "U rybníka plave černá vodní lyska.",
      hint: "Pták „lyska“ má lysinu na čele → tvrdé Y.",
    },
    bad: {
      label: "Z rákosí vyrazila malá vodní liska.",
      hint: "Vodní pták „lyska“ má tvrdé Y.",
    },
  },
  {
    good: {
      label: "Mlynář začal v mlýnici mlít nové obilí.",
      hint: "Činnost „mlít“ obilí má měkké Í.",
    },
    bad: {
      label: "Ve mlýně se celé ráno musí mlýt mouka.",
      hint: "Činnost „mlít“ má měkké Í, ne Ý!",
    },
  },
  {
    good: {
      label: "Děti se učí, jak šetřit a neplýtvat papírem.",
      hint: "„neplýtvat“ → tvrdé Ý.",
    },
    bad: {
      label: "Když si hrajeme, nesmíme slíšet ani hlásku.",
      hint: "„slyšet“ je vyjmenované slovo → tvrdé Y.",
    },
  },
];

// 10 pevných sad po 6 krocích (vybrané indexy z r3MasterPool)
const r3Sets = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10, 11],
  [12, 13, 14, 15, 16, 17],
  [0, 4, 6, 8, 10, 14],
  [1, 3, 5, 7, 11, 12],
  [2, 5, 9, 13, 15, 16],
  [0, 2, 7, 9, 14, 17],
  [3, 4, 8, 11, 13, 15],
  [1, 6, 10, 12, 16, 17],
  [0, 3, 6, 9, 12, 15],
];

function renderMaze(container, setNum) {
  const pathCoords = [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
    [2, 2],
    [3, 2],
    [3, 3],
  ];

  const steps =
    setNum === 11
      ? shuffle(r3MasterPool).slice(0, 6)
      : (r3Sets[setNum - 1] || r3Sets[0]).map((i) => r3MasterPool[i]);

  let stepIdx = 0;
  let hasWeb = false;
  let swapOrder = false;

  function renderSvgMaze(currentStep, showWeb) {
    const cell = 68,
      pad = 16,
      w = 4 * cell + pad * 2,
      h = 4 * cell + pad * 2;
    const isPath = (c, r) =>
      pathCoords.some(([pc, pr]) => pc === c && pr === r);
    const isVisited = (c, r) =>
      pathCoords
        .slice(0, currentStep + 1)
        .some(([pc, pr]) => pc === c && pr === r);

    let cellsSvg = "";
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = pad + c * cell,
          y = pad + r * cell;
        cellsSvg += !isPath(c, r)
          ? `<rect x="${x + 2}" y="${y + 2}" width="${cell - 4}" height="${cell - 4}" rx="12" fill="#5c361a" stroke="#4a2c16" stroke-width="2.5" />`
          : `<rect x="${x + 2}" y="${y + 2}" width="${cell - 4}" height="${cell - 4}" rx="12" fill="${isVisited(c, r) ? "rgba(254,243,199,0.96)" : "rgba(255,251,235,0.75)"}" stroke="${isVisited(c, r) ? "#f59e0b" : "rgba(180,130,70,0.45)"}" stroke-width="2" />`;
      }
    }

    const goal = pathCoords[pathCoords.length - 1];
    const cur = pathCoords[currentStep];
    return `
      <svg viewBox="0 0 ${w} ${h}" class="maze-svg-board">
        <rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="20" fill="rgba(34,22,12,0.82)" stroke="#d97706" stroke-width="4" />
        ${cellsSvg}
        <g transform="translate(${pad + goal[0] * cell + cell / 2}, ${pad + goal[1] * cell + cell / 2})">
          <circle r="22" fill="#fef08a" /><text y="8" text-anchor="middle" font-size="26">🏆</text>
        </g>
        <g transform="translate(${pad + cur[0] * cell + cell / 2}, ${pad + cur[1] * cell + cell / 2})">
          <circle r="23" fill="${showWeb ? "#fee2e2" : "#fffbeb"}" stroke="${showWeb ? "#dc2626" : "#d97706"}" stroke-width="3" />
          <text y="8" text-anchor="middle" font-size="25">${showWeb ? "🕸️" : "🌾"}</text>
        </g>
      </svg>
    `;
  }

  function choose(isGood) {
    const s = steps[stepIdx];
    if (isGood) {
      hasWeb = false;
      document.getElementById("station-feedback").classList.add("hidden");
      playSuccess();
      stepIdx++;
      swapOrder = Math.random() > 0.5;
      if (stepIdx >= steps.length) {
        container.innerHTML = `
          <div class="maze-layout">
            ${renderSvgMaze(steps.length, false)}
            <div class="maze-controls-card">
              <div class="step-counter">Cíl dosažen! 6 / 6 kroků</div>
              <p class="maze-prompt">🌾 Pytel mouky úspěšně prošel bludištěm!</p>
            </div>
          </div>`;
        completeSet(3, setNum);
      } else draw();
    } else {
      recordMistake(`Bludiště: „${s.bad.label}“`);
      playError();
      hasWeb = true;
      if (stepIdx > 0) stepIdx--;
      swapOrder = Math.random() > 0.5;
      draw();
      showFeedback(`${s.bad.hint} Vracíš se o políčko zpět!`, false);
    }
  }

  function draw() {
    const s = steps[stepIdx];
    state.currentHint = s.good.hint;
    const btnGood = `<button class="maze-sign-btn" onclick="window._mazePick(true)">🪧 ${s.good.label}</button>`;
    const btnBad = `<button class="maze-sign-btn" onclick="window._mazePick(false)">🪧 ${s.bad.label}</button>`;
    container.innerHTML = `
      <div class="maze-layout">
        ${renderSvgMaze(stepIdx, hasWeb)}
        <div class="maze-controls-card">
          <div class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • Krok ${stepIdx + 1} z ${steps.length}</div>
          <p class="maze-prompt">Vyber pravopisně správnou větu:</p>
          <div class="maze-signs-col">${swapOrder ? btnBad + btnGood : btnGood + btnBad}</div>
        </div>
      </div>`;
  }

  window._mazePick = choose;
  draw();
}

/* === 4. MLYNÁŘOVA ÚČETNÍ KNIHA – 10 UNIKÁTNÍCH DOPISŮ (KAŽDÝ 3 CHYBY) + 11. NÁHODNÝ MIX === */
function mkLetter(title, hint, text) {
  return {
    title,
    hint,
    tokens: text
      .trim()
      .split(/\s+/)
      .map((w) => {
        if (w.includes("|")) {
          const [bad, fix] = w.split("|");
          return { t: bad, err: true, fix };
        }
        return { t: w, err: false };
      }),
  };
}

const r4SetsL = [
  // Sada 1
  mkLetter(
    "Zápis z účetní knihy mlýna",
    "Hledej 3 chyby: mlýn, neplyne a lyže.",
    "Náš starý vodní mlín|mlýn stojí u potoka, kde roste košatá lípa. Voda klidně nepline,|neplyne, a mlynář nemůže mlít obilí. Na půdě oprášil staré dřevěné líže.|lyže.",
  ),
  // Sada 2
  mkLetter(
    "Vzkaz pro mlynářského učně",
    "Hledej 3 chyby: blýská, slyšet a pyl.",
    "Milý učni, nad lesem se už prudce blíská|blýská a z blízkého kopce je slíšet|slyšet hřmění. Zameť spadané listí i žlutý květový pil.|pyl.",
  ),
  // Sada 3
  mkLetter(
    "Pozdrav od hajného z hor",
    "Hledej 3 chyby: Lysou, vzlyká a lyska.",
    "Včera jsme vystoupali na Lisou|Lysou horu. U chalupy stojí lis na ovoce a líska. Malý chlapec hlasitě vzlíká.|vzlyká. U rybníka plave černá liska|lyska a kocour líže smetanu.",
  ),
  // Sada 4
  mkLetter(
    "Rada starého bylináře",
    "Hledej 3 chyby: pelyněk, neplýtvej a lýtko.",
    "Na bolavý žaludek si uvař hořký peliněk.|pelyněk. Bylinkami nikdy zbytečně neplítvej!|neplýtvej! Při cestě lesem si dávej pozor, ať si neodřeš lítko.|lýtko.",
  ),
  // Sada 5
  mkLetter(
    "Zpráva z včelína u potoka",
    "Hledej 3 chyby: opylují, plyne a blýskavice.",
    "Pilné včely celé dopoledne opilují|opylují rozkvetlou lípu. Čas na louce klidně pline,|plyne, ale večer přijde prudká blískavice.|blýskavice.",
  ),
  // Sada 6
  mkLetter(
    "Dopis od horského lyžaře",
    "Hledej 3 chyby: lyžařů, mlít a lýtka.",
    "Na horách je letos mnoho ližařů.|lyžařů. V chatě pod sjezdovkou jsme si chtěli mlýt|mlít čerstvou kávu. Po celém dni mě ale strašně bolí obě lítka.|lýtka.",
  ),
  // Sada 7
  mkLetter(
    "Záhada z letní zahrady",
    "Hledej 3 chyby: vyplít, lískové a plýtvání.",
    "Babička nás poprosila, abychom šli vyplýt|vyplít záhonek mrkve. Vedle rostou lýskové|lískové keře. Večer jsme zjistili, že kapající kohoutek způsobuje zbytečné plítvání|plýtvání vodou.",
  ),
  // Sada 8
  mkLetter(
    "Zápis z obecní kroniky",
    "Hledej 3 chyby: mlynář, uplyne a lysina.",
    "Náš vážený mlinář|mlynář opravil velký mlýnský kámen. Než upline|uplyne léto, bude nová střecha hotová. Na vrcholu kopce nad vsí je dobře vidět velká lisina.|lysina.",
  ),
  // Sada 9
  mkLetter(
    "Poznámka z přírodopisu",
    "Hledej 3 chyby: neslyšící, vzlykot a lízat.",
    "Náš pes má skvělý sluch, ale starý kocour je už téměř neslišící.|neslyšící. V křoví se ozval tichý vzlikot|vzlykot malého zvířátka. Kocourek ho pak začal pomalu lýzat.|lízat.",
  ),
  // Sada 10
  mkLetter(
    "Večerní zpráva ze mlýna",
    "Hledej 3 chyby: mlýnice, blízké a pelyňkový.",
    "Z otevřené mlínice|mlýnice se line vůně mouky. Do blýzké|blízké vesnice jsme nesli chléb a hořký peliňkový|pelyňkový čaj pro nemocného pekaře.",
  ),
];

function renderBook(container, setNum) {
  const cur =
    setNum === 11
      ? r4SetsL[Math.floor(Math.random() * r4SetsL.length)]
      : r4SetsL[setNum - 1] || r4SetsL[0];

  let selected = new Set();
  let evaluated = false;

  function toggleWord(idx) {
    if (evaluated) return;
    document.getElementById("station-feedback").classList.add("hidden");
    if (selected.has(idx)) {
      selected.delete(idx);
    } else {
      if (selected.size >= 3) {
        showFeedback("Už máš označená 3 slova! Jedno nejprve odklikni.", false);
        return;
      }
      selected.add(idx);
    }
    draw();
  }

  function submitLetter() {
    if (evaluated) return;
    if (selected.size < 3) {
      showFeedback(`Označil jsi zatím jen ${selected.size} ze 3 slov.`, false);
      return;
    }

    let correctCount = 0;
    selected.forEach((idx) => {
      if (cur.tokens[idx].err) correctCount++;
    });

    evaluated = true;
    draw();

    if (correctCount === 3) {
      completeSet(4, setNum);
    } else {
      recordMistake(`Kniha (${cur.title}): našel ${correctCount}/3 chyb`);
      playError();
      showFeedback(
        `Správně jsi našel ${correctCount} ze 3 chyb. Zkus to opravit znovu!`,
        false,
      );
    }
  }

  function retryLetter() {
    selected.clear();
    evaluated = false;
    document.getElementById("station-feedback").classList.add("hidden");
    draw();
  }

  function draw() {
    state.currentHint = cur.hint;
    const allCorrect =
      evaluated &&
      selected.size === 3 &&
      [...selected].every((i) => cur.tokens[i].err);

    const wordsHtml = cur.tokens
      .map((tok, idx) => {
        const isSel = selected.has(idx);
        let cls = "book-word";
        let displayText = tok.t;
        if (!evaluated && isSel) cls += " book-word-selected";
        else if (evaluated && isSel && tok.err) {
          cls += " fixed";
          displayText = tok.fix;
        } else if (evaluated && isSel && !tok.err) cls += " book-word-wrong";
        return `<span class="${cls}" onclick="window._bookToggle(${idx})">${displayText}</span>`;
      })
      .join(" ");

    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 10px;">
        <span class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • ${cur.title} • Označeno: ${selected.size} / 3 slov</span>
      </div>
      <div class="book-page">${wordsHtml}</div>
      <div style="text-align: center; margin-top: 14px;">
        ${
          !evaluated
            ? `<button class="btn-primary" onclick="window._bookSubmit()">✉️ Zkontrolovat dopis (${selected.size}/3)</button>`
            : !allCorrect
              ? `<button class="btn-primary" onclick="window._bookRetry()">🔄 Opravit výběr</button>`
              : ""
        }
      </div>
    `;
  }

  window._bookToggle = toggleWord;
  window._bookSubmit = submitLetter;
  window._bookRetry = retryLetter;
  draw();
}

/* === 5. MOUČNÁ VÁHA – 10 UNIKÁTNÍCH SAD PO 4 HÁDANKÁCH (40 RŮZNÝCH HÁDANEK) + 11. NÁHODNÝ MIX === */
const r5SetsL = [
  // Sada 1
  [
    {
      question:
        "Jak se říká prudké bouřce, při které na obloze šlehají blesky?",
      options: [
        {
          text: "blýskavice",
          ok: true,
          explain: "„blýskavice“ (od BLÝSKAT SE) → tvrdé Ý.",
        },
        {
          text: "blískavice",
          ok: false,
          hint: "Patří tam tvrdé Ý (od BLÝSKAT SE).",
        },
        { text: "blízko", ok: false, hint: "„blízko“ znamená nedaleko." },
      ],
    },
    {
      question: "Jak se jmenuje léčivá bylina s velmi hořkou chutí na žaludek?",
      options: [
        {
          text: "pelyněk",
          ok: true,
          explain: "„pelyněk“ je vyjmenované slovo po L → tvrdé Y.",
        },
        { text: "peliněk", ok: false, hint: "„pelyněk“ má tvrdé Y." },
        { text: "lípa", ok: false, hint: "„lípa“ je strom se sladkými květy." },
      ],
    },
    {
      question:
        "Který černý vodní pták má na čele výraznou bílou holou skvrnu?",
      options: [
        {
          text: "lyska",
          ok: true,
          explain: "Vodní pták „lyska“ má lysinu na čele (od LYSÝ) → tvrdé Y.",
        },
        { text: "líska", ok: false, hint: "„líska“ je keř s oříšky." },
        { text: "liska", ok: false, hint: "Patří tam tvrdé Y (od LYSÝ)." },
      ],
    },
    {
      question:
        "Jak nazýváme těžký kruhový kámen ve mlýně, kterým se mele obilí?",
      options: [
        {
          text: "mlýnský kámen",
          ok: true,
          explain: "„mlýnský“ (od MLÝN) → tvrdé Ý.",
        },
        { text: "mlínský kámen", ok: false, hint: "„mlýnský“ má tvrdé Ý." },
        {
          text: "mletý kámen",
          ok: false,
          hint: "Kámen se nemele, kámen mele obilí.",
        },
      ],
    },
  ],
  // Sada 2
  [
    {
      question:
        "Jak jedním slovem nazveme tiché přerušované vzlykání při pláči?",
      options: [
        {
          text: "vzlykot",
          ok: true,
          explain: "„vzlykot“ (od VZLYKAT) → tvrdé Y.",
        },
        { text: "vzlikot", ok: false, hint: "„vzlykot“ má tvrdé Y." },
        { text: "sluch", ok: false, hint: "„sluch“ je smysl, kterým slyšíme." },
      ],
    },
    {
      question: "Co sbírají včely z rozkvetlých květů na svých nožičkách?",
      options: [
        {
          text: "květový pyl",
          ok: true,
          explain: "Květový „pyl“ je vyjmenované slovo po L → tvrdé Y.",
        },
        { text: "květový pil", ok: false, hint: "Květový „pyl“ má tvrdé Y." },
        {
          text: "listí",
          ok: false,
          hint: "Včely sbírají sladký pyl a nektar.",
        },
      ],
    },
    {
      question:
        "Jak se jmenuje sportovní náčiní, na kterém jezdíme v zimě ze svahu?",
      options: [
        {
          text: "lyže",
          ok: true,
          explain: "„lyže“ jsou vyjmenované slovo po L → tvrdé Y.",
        },
        { text: "liže", ok: false, hint: "„lyže“ mají tvrdé Y." },
        { text: "lípa", ok: false, hint: "„lípa“ je listnatý strom." },
      ],
    },
    {
      question: "Jak se nazývá zadní svalnatá část lidské nohy pod kolenem?",
      options: [
        {
          text: "lýtko",
          ok: true,
          explain: "„lýtko“ je vyjmenované slovo po L → tvrdé Ý.",
        },
        { text: "lítko", ok: false, hint: "„lýtko“ má tvrdé Ý." },
        {
          text: "lysina",
          ok: false,
          hint: "„lysina“ je holé místo bez vlasů.",
        },
      ],
    },
  ],
  // Sada 3
  [
    {
      question:
        "Jak se říká řemeslníkovi, který pracuje ve mlýně a mele mouku?",
      options: [
        { text: "mlynář", ok: true, explain: "„mlynář“ (od MLÝN) → tvrdé Y." },
        { text: "mlinář", ok: false, hint: "Od slova MLÝN píšeme tvrdé Y." },
        { text: "lyžař", ok: false, hint: "„lyžař“ jezdí na lyžích." },
      ],
    },
    {
      question:
        "Jak se jmenuje náš národní strom se srdčitými listy a voňavými květy?",
      options: [
        {
          text: "lípa",
          ok: true,
          explain: "„lípa“ není vyjmenované slovo → měkké Í.",
        },
        { text: "lýpa", ok: false, hint: "Strom „lípa“ má měkké Í." },
        { text: "pelyněk", ok: false, hint: "„pelyněk“ je hořká bylina." },
      ],
    },
    {
      question:
        "Jak říkáme člověku, který se věnuje sjezdovému nebo běžeckému lyžování?",
      options: [
        { text: "lyžař", ok: true, explain: "„lyžař“ (od LYŽE) → tvrdé Y." },
        { text: "ližař", ok: false, hint: "Od slova LYŽE píšeme tvrdé Y." },
        { text: "mlynář", ok: false, hint: "„mlynář“ pracuje ve mlýně." },
      ],
    },
    {
      question:
        "Jak se nazývá zařízení, kterým se z jablek nebo hroznů vymačkává šťáva?",
      options: [
        {
          text: "lis",
          ok: true,
          explain: "Zařízení na lisování ovoce je „lis“ → měkké I.",
        },
        { text: "lys", ok: false, hint: "Technický „lis“ má měkké I." },
        { text: "mlýn", ok: false, hint: "Ve mlýně se mele obilí." },
      ],
    },
  ],
  // Sada 4
  [
    {
      question: "Jak říkáme místnosti ve mlýně, kde se mele obilí na mouku?",
      options: [
        {
          text: "mlýnice",
          ok: true,
          explain: "„mlýnice“ (od MLÝN) → tvrdé Ý.",
        },
        { text: "mlínice", ok: false, hint: "Od slova MLÝN píšeme tvrdé Ý." },
        { text: "lysina", ok: false, hint: "„lysina“ je holé místo." },
      ],
    },
    {
      question:
        "Jak jedním slovem nazveme člověka, který nevidí – pardon, který neslyší?",
      options: [
        {
          text: "neslyšící",
          ok: true,
          explain: "„neslyšící“ (od SLYŠET) → tvrdé Y.",
        },
        {
          text: "neslišící",
          ok: false,
          hint: "Od slova SLYŠET píšeme tvrdé Y.",
        },
        { text: "blízký", ok: false, hint: "„blízký“ znamená nedaleký." },
      ],
    },
    {
      question: "Jak se nazývá keř, na kterém rostou jedlé lískové oříšky?",
      options: [
        {
          text: "líska",
          ok: true,
          explain: "Keř „líska“ není vyjmenované slovo → měkké Í.",
        },
        {
          text: "lyska",
          ok: false,
          hint: "„lyska“ je vodní pták, keř je „líska“ (Í).",
        },
        { text: "liska", ok: false, hint: "Keř s oříšky má měkké Í." },
      ],
    },
    {
      question:
        "Co děláme, když na zahrádce vytrháváme nepotřebný plevel ze záhonku?",
      options: [
        {
          text: "plít",
          ok: true,
          explain: "Činnost „plít“ (vytrhávat plevel) → měkké Í.",
        },
        { text: "plýt", ok: false, hint: "Plevel se chodí „plít“ s měkkým Í." },
        {
          text: "plýtvat",
          ok: false,
          hint: "„plýtvat“ znamená zbytečně rozhazovat.",
        },
      ],
    },
  ],
  // Sada 5
  [
    {
      question:
        "Jak se říká holému místu na hlavě bez vlasů nebo na kopci bez stromů?",
      options: [
        { text: "lysina", ok: true, explain: "„lysina“ (od LYSÝ) → tvrdé Y." },
        { text: "lisina", ok: false, hint: "Od slova LYSÝ píšeme tvrdé Y." },
        { text: "lýtko", ok: false, hint: "„lýtko“ je část nohy." },
      ],
    },
    {
      question:
        "Co znamená, když někdo zbytečně utrácí nebo vyhazuje jídlo a vodu?",
      options: [
        {
          text: "plýtvání",
          ok: true,
          explain: "„plýtvání“ (od PLÝTVAT) → tvrdé Ý.",
        },
        {
          text: "plítvání",
          ok: false,
          hint: "Od slova PLÝTVAT píšeme tvrdé Ý.",
        },
        { text: "lisování", ok: false, hint: "„lisování“ je mačkání ovoce." },
      ],
    },
    {
      question: "Jaký je náš nejvyšší smysl, kterým vnímáme zvuky a hudbu?",
      options: [
        {
          text: "sluch",
          ok: true,
          explain: "„sluch“ je příbuzné ke slovu SLYŠET.",
        },
        { text: "slich", ok: false, hint: "Správně je to „sluch“." },
        { text: "vzlykot", ok: false, hint: "„vzlykot“ je tichý pláč." },
      ],
    },
    {
      question: "Jak se říká sladkému cukru na špejli, který děti rády lížou?",
      options: [
        {
          text: "lízátko",
          ok: true,
          explain: "„lízátko“ (od lízat) → měkké Í.",
        },
        {
          text: "lýzátko",
          ok: false,
          hint: "Od slova „lízat“ píšeme měkké Í.",
        },
        { text: "lyže", ok: false, hint: "„lyže“ jsou na sníh." },
      ],
    },
  ],
  // Sada 6
  [
    {
      question: "Jak se jmenuje naše známá hora v Beskydech s holým vrcholem?",
      options: [
        { text: "Lysá hora", ok: true, explain: "„Lysá“ (od LYSÝ) → tvrdé Y." },
        { text: "Lisá hora", ok: false, hint: "Od slova LYSÝ píšeme tvrdé Y." },
        {
          text: "Blízká hora",
          ok: false,
          hint: "Hledáme vlastní název hory v Beskydech.",
        },
      ],
    },
    {
      question:
        "Jak říkáme hmyzu (včele, čmelákovi), který přenáší pyl z květu na květ?",
      options: [
        {
          text: "opylovač",
          ok: true,
          explain: "„opylovač“ (od PYL) → tvrdé Y.",
        },
        { text: "opilovač", ok: false, hint: "Od slova PYL píšeme tvrdé Y." },
        { text: "plýtvání", ok: false, hint: "„plýtvání“ je zbytečná ztráta." },
      ],
    },
    {
      question:
        "Jak se nazývá činnost, když z obilí ve mlýně vzniká hladká mouka?",
      options: [
        { text: "mlít", ok: true, explain: "Činnost „mlít“ obilí → měkké Í!" },
        {
          text: "mlýt",
          ok: false,
          hint: "Pozor! Stavba je „mlýn“ (Ý), ale činnost „mlít“ má měkké Í.",
        },
        { text: "plít", ok: false, hint: "„plít“ se chodí záhonek." },
      ],
    },
    {
      question: "Jaký je opak slova „daleký“?",
      options: [
        {
          text: "blízký",
          ok: true,
          explain: "„blízký“ (od blízko) → měkké Í.",
        },
        {
          text: "blýzký",
          ok: false,
          hint: "Od slova „blízko“ píšeme měkké Í.",
        },
        { text: "lysý", ok: false, hint: "„lysý“ znamená holý." },
      ],
    },
  ],
  // Sada 7
  [
    {
      question:
        "Jaké slovo znamená, že něco teče hladce, bez přerušení a bez zadrhávání?",
      options: [
        {
          text: "plynulý",
          ok: true,
          explain: "„plynulý“ (od PLYNOUT) → tvrdé Y.",
        },
        {
          text: "plinulý",
          ok: false,
          hint: "Od slova PLYNOUT píšeme tvrdé Y.",
        },
        { text: "pilný", ok: false, hint: "„pilný“ znamená pracovitý." },
      ],
    },
    {
      question: "Jak nazýváme žáka, který se poctivě učí a je velmi pracovitý?",
      options: [
        { text: "pilný", ok: true, explain: "„pilný“ (pracovitý) → měkké I." },
        {
          text: "pylný",
          ok: false,
          hint: "Pracovitý žák je „pilný“ s měkkým I.",
        },
        { text: "lysý", ok: false, hint: "„lysý“ znamená bez vlasů." },
      ],
    },
    {
      question: "Jak říkáme léčivému nálevu z hořké byliny na podporu trávení?",
      options: [
        {
          text: "pelyňkový čaj",
          ok: true,
          explain: "„pelyňkový“ (od PELYNĚK) → tvrdé Y.",
        },
        {
          text: "peliňkový čaj",
          ok: false,
          hint: "Od slova PELYNĚK píšeme tvrdé Y.",
        },
        {
          text: "lipový čaj",
          ok: false,
          hint: "Lipový čaj je sladký a z květů lípy.",
        },
      ],
    },
    {
      question:
        "Jak se jmenuje krátké a silné zářivé světlo na obloze při bouřce?",
      options: [
        {
          text: "blesk",
          ok: true,
          explain: "„blesk“ je příbuzné ke slovu BLÝSKAT SE.",
        },
        { text: "blysk", ok: false, hint: "Správný tvar je „blesk“." },
        { text: "list", ok: false, hint: "„list“ roste na stromě." },
      ],
    },
  ],
  // Sada 8
  [
    {
      question:
        "Jak říkáme člověku nebo alergii, které vadí žlutý prášek z květů?",
      options: [
        {
          text: "pylová alergie",
          ok: true,
          explain: "„pylová“ (od PYL) → tvrdé Y.",
        },
        {
          text: "pilová alergie",
          ok: false,
          hint: "Od slova PYL píšeme tvrdé Y.",
        },
        {
          text: "listová alergie",
          ok: false,
          hint: "Alergie bývá na květový pyl.",
        },
      ],
    },
    {
      question:
        "Jak se jmenuje pohyb, který dělá sval na zadní straně dolní části nohy?",
      options: [
        {
          text: "lýtkový sval",
          ok: true,
          explain: "„lýtkový“ (od LÝTKO) → tvrdé Ý.",
        },
        {
          text: "lítkový sval",
          ok: false,
          hint: "Od slova LÝTKO píšeme tvrdé Ý.",
        },
        { text: "mlýnský sval", ok: false, hint: "Mlýnský je kámen ve mlýně." },
      ],
    },
    {
      question:
        "Co znamená, když na zahradě na podzim opadávají ze stromů zelené a žluté části?",
      options: [
        { text: "listí", ok: true, explain: "„listí“ (od list) → měkké I." },
        {
          text: "lystí",
          ok: false,
          hint: "„listí“ není vyjmenované slovo → měkké I.",
        },
        { text: "pyl", ok: false, hint: "„pyl“ je jemný prášek v květech." },
      ],
    },
    {
      question:
        "Co se stane, když na obloze při bouřce na vteřinu zazáří světlo?",
      options: [
        {
          text: "zablýskne se",
          ok: true,
          explain: "„zablýskne se“ (od BLÝSKAT SE) → tvrdé Ý.",
        },
        {
          text: "zablískne se",
          ok: false,
          hint: "Od slova BLÝSKAT SE píšeme tvrdé Ý.",
        },
        { text: "uplyne", ok: false, hint: "„uplyne“ říkáme o čase." },
      ],
    },
  ],
  // Sada 9
  [
    {
      question:
        "Jak se říká dřevěné nebo plastové stavbě u řeky, jejíž kolo pohání voda?",
      options: [
        { text: "vodní mlýn", ok: true, explain: "Stavba „mlýn“ → tvrdé Ý." },
        { text: "vodní mlín", ok: false, hint: "Stavba „mlýn“ má tvrdé Ý." },
        { text: "vodní lis", ok: false, hint: "„lis“ mačká ovoce." },
      ],
    },
    {
      question:
        "Jaké slovo znamená, že máme k někomu kratší vzdálenost než předtím?",
      options: [
        { text: "blíž", ok: true, explain: "„blíž“ (od blízko) → měkké Í." },
        { text: "blýž", ok: false, hint: "Od slova „blízko“ píšeme měkké Í." },
        { text: "výš", ok: false, hint: "„výš“ znamená ve větší výšce." },
      ],
    },
    {
      question:
        "Jaké slovo použijeme, když se mraky na obloze pomalu ztratí a zmizí?",
      options: [
        {
          text: "rozplynou se",
          ok: true,
          explain: "„rozplynou se“ (od PLYNOUT) → tvrdé Y.",
        },
        {
          text: "rozplinou se",
          ok: false,
          hint: "Od slova PLYNOUT píšeme tvrdé Y.",
        },
        {
          text: "zablýsknou se",
          ok: false,
          hint: "To znamená, že zasvítí blesk.",
        },
      ],
    },
    {
      question:
        "Jak říkáme činnosti, když kočka jazykem čistí svůj kožíšek nebo jí smetanu?",
      options: [
        { text: "líže", ok: true, explain: "„líže“ (od lízat) → měkké Í." },
        { text: "lýže", ok: false, hint: "Od slova „lízat“ píšeme měkké Í." },
        { text: "lyže", ok: false, hint: "„lyže“ jsou na sníh." },
      ],
    },
  ],
  // Sada 10
  [
    {
      question:
        "Jaké slovo vyjadřuje, že máme něco důležitého a nesmíme to zbytečně vyhodit?",
      options: [
        {
          text: "neplýtvej",
          ok: true,
          explain: "„neplýtvej“ (od PLÝTVAT) → tvrdé Ý.",
        },
        {
          text: "neplítvej",
          ok: false,
          hint: "Od slova PLÝTVAT píšeme tvrdé Ý.",
        },
        { text: "neblýskej", ok: false, hint: "To souvisí s bleskem." },
      ],
    },
    {
      question:
        "Jak říkáme zpěvu nebo zvuku, který lze dobře vnímat ušima i na dálku?",
      options: [
        {
          text: "slyšitelný",
          ok: true,
          explain: "„slyšitelný“ (od SLYŠET) → tvrdé Y.",
        },
        {
          text: "slišitelný",
          ok: false,
          hint: "Od slova SLYŠET píšeme tvrdé Y.",
        },
        { text: "blízký", ok: false, hint: "„blízký“ znamená nedaleký." },
      ],
    },
    {
      question:
        "Jak říkáme krátkému a rychlému zaševelení nebo zaštkání při smutku?",
      options: [
        {
          text: "zavzlyknutí",
          ok: true,
          explain: "„zavzlyknutí“ (od VZLYKAT) → tvrdé Y.",
        },
        {
          text: "zavzliknutí",
          ok: false,
          hint: "Od slova VZLYKAT píšeme tvrdé Y.",
        },
        { text: "zablýsknutí", ok: false, hint: "To znamená krátký blesk." },
      ],
    },
    {
      question:
        "Jak se jmenuje sportovní výcvik dětí na zasněženém svahu v zimě?",
      options: [
        {
          text: "lyžařský kurz",
          ok: true,
          explain: "„lyžařský“ (od LYŽE) → tvrdé Y.",
        },
        {
          text: "ližařský kurz",
          ok: false,
          hint: "Od slova LYŽE píšeme tvrdé Y.",
        },
        { text: "pelyňkový kurz", ok: false, hint: "„pelyněk“ je bylina." },
      ],
    },
  ],
];

const r5MasterPoolL = r5SetsL.flat();

function renderScale(container, setNum) {
  const riddles = (
    setNum === 11
      ? shuffle(r5MasterPoolL).slice(0, 4)
      : r5SetsL[setNum - 1] || r5SetsL[0]
  ).map((r) => ({
    ...r,
    options: shuffle(r.options),
  }));

  let idx = 0;
  let balanced = false;
  let tiltAngle = -12;
  let pickedWord = "???";
  let lastExplanation = "";

  function renderSvgScale(angle, isBalanced, leftWord, rightWord) {
    return `
      <svg viewBox="0 0 560 250" class="modern-scale-svg">
        <rect x="165" y="214" width="230" height="22" rx="11" fill="#5c361a" stroke="#fbbf24" stroke-width="2" />
        <rect x="271" y="54" width="18" height="160" rx="8" fill="#d97706" stroke="#78350f" stroke-width="1.5" />
        <polygon points="280,22 273,34 287,34" fill="${isBalanced ? "#22c55e" : "#f59e0b"}" />
        <g transform="translate(280, 68) rotate(${angle})" style="transition: transform 0.5s ease;">
          <rect x="-185" y="-6" width="370" height="12" rx="6" fill="#d97706" stroke="#78350f" stroke-width="1.5" />
          <g transform="translate(-165, 0) rotate(${-angle})">
            <line x1="0" y1="0" x2="-48" y2="78" stroke="#d97706" stroke-width="2.5" />
            <line x1="0" y1="0" x2="48" y2="78" stroke="#d97706" stroke-width="2.5" />
            <path d="M-36,76 C-44,44 -26,24 -12,24 L12,24 C26,24 44,44 36,76 Z" fill="#fef3c7" stroke="#b45309" stroke-width="2" />
            <text y="53" text-anchor="middle" font-size="13" font-weight="900" fill="#78350f">${leftWord}</text>
            <path d="M-56,78 Q0,96 56,78 Z" fill="#d97706" />
          </g>
          <g transform="translate(165, 0) rotate(${-angle})">
            <line x1="0" y1="0" x2="-48" y2="78" stroke="#d97706" stroke-width="2.5" />
            <line x1="0" y1="0" x2="48" y2="78" stroke="#d97706" stroke-width="2.5" />
            ${
              rightWord !== "???"
                ? `<path d="M-42,76 C-50,44 -30,24 -14,24 L14,24 C30,24 50,44 42,76 Z" fill="#fef3c7" stroke="${isBalanced ? "#16a34a" : "#dc2626"}" stroke-width="2.5" />
                   <text y="53" text-anchor="middle" font-size="12.5" font-weight="900" fill="${isBalanced ? "#14532d" : "#7f1d1d"}">${rightWord}</text>`
                : `<text y="64" text-anchor="middle" font-size="14" font-weight="800" fill="rgba(254,243,199,0.8)">Prázdná miska</text>`
            }
            <path d="M-56,78 Q0,96 56,78 Z" fill="#d97706" />
          </g>
        </g>
      </svg>
    `;
  }

  function pickSack(optIdx) {
    if (balanced) return;
    const r = riddles[idx];
    const opt = r.options[optIdx];
    pickedWord = opt.text;

    if (opt.ok) {
      tiltAngle = 0;
      balanced = true;
      lastExplanation = opt.explain;
      document.getElementById("station-feedback").classList.add("hidden");
      playSuccess();
      draw();
      if (idx === riddles.length - 1) completeSet(5, setNum);
    } else {
      tiltAngle = 11;
      recordMistake(`Váha: zvolil „${opt.text}“`);
      playError();
      draw();
      showFeedback(opt.hint, false);
    }
  }

  function nextRiddle() {
    idx++;
    balanced = false;
    tiltAngle = -12;
    pickedWord = "???";
    lastExplanation = "";
    document.getElementById("station-feedback").classList.add("hidden");
    draw();
  }

  function draw() {
    const r = riddles[idx];
    state.currentHint = `Nápověda: ${r.options.find((o) => o.ok).explain}`;
    container.innerHTML = `
      <div class="scale-arena">
        <div class="scale-riddle-card">
          <div class="step-counter">${setNum === 11 ? "🎲 Náhodný mix" : `Sada ${setNum}`} • Hádanka ${idx + 1} z ${riddles.length} ${balanced ? "• ⚖️ VYVÁŽENO!" : ""}</div>
          <p class="scale-riddle-text">${r.question}</p>
        </div>
        ${renderSvgScale(tiltAngle, balanced, `Hádanka ${idx + 1}`, pickedWord)}
        ${
          balanced
            ? `<div class="scale-answer-panel">
                <div class="scale-answer-msg">✅ ${lastExplanation}</div>
                ${idx < riddles.length - 1 ? `<button class="btn-primary" onclick="window._scaleNext()">Další hádanka (${idx + 2}/${riddles.length}) ➡</button>` : ""}
              </div>`
            : `<div class="scale-sacks-row">
                ${r.options.map((o, i) => `<button class="flour-sack-btn" onclick="window._scalePick(${i})"><span class="sack-icon">🌾</span><span>${o.text}</span></button>`).join("")}
              </div>`
        }
      </div>
    `;
  }

  window._scalePick = pickSack;
  window._scaleNext = nextRiddle;
  draw();
}

/* === DIPLOM A PŘEHLED CHYB PRO RODIČE === */
function finishTrainer() {
  document.getElementById("screen-map").classList.add("hidden");
  document.getElementById("screen-station").classList.add("hidden");
  document.getElementById("top-bar").classList.add("hidden");
  document.getElementById("screen-victory").classList.remove("hidden");

  const c = state.completedSets;
  document.getElementById("diploma-stats").innerHTML = `
    ⭐ Celkem splněných sad: <strong>${totalCompletedCount()} / 50</strong><br/>
    (Zrcadla: ${c[1].length}/10 • Truhličky: ${c[2].length}/5 • Bludiště: ${c[3].length}/10 • Kniha: ${c[4].length}/10 • Váha: ${c[5].length}/10)
  `;

  const mBox = document.getElementById("diploma-mistakes-box");
  const entries = Object.entries(state.mistakesList).sort(
    (a, b) => b[1] - a[1],
  );
  if (entries.length === 0) {
    mBox.innerHTML = "🌟 <strong>Zatím žádné chyby!</strong> Skvělá práce!";
  } else {
    mBox.innerHTML =
      `<strong>📌 Kde se ještě pleteme (pro rodiče):</strong><ul style="margin:6px 0 0 18px;">` +
      entries
        .slice(0, 6)
        .map(([k, v]) => `<li>${k} — ${v}×</li>`)
        .join("") +
      `</ul>`;
  }
  playSuccess();
}

function backToTrainerMap() {
  document.getElementById("screen-victory").classList.add("hidden");
  showMap();
}

function getMaxSets(stationId) {
  return stationId === 2 ? 5 : 10;
}

function renderSetSelector(stationId) {
  const bar = document.getElementById("set-selector");
  if (!bar) return;
  const max = getMaxSets(stationId);
  const randNum = max + 1;
  const doneList = state.completedSets[stationId] || [];
  let html = "";
  for (let s = 1; s <= max; s++) {
    const isActive = state.currentSet === s;
    const isDone = doneList.includes(s);
    html += `<button class="set-btn ${isActive ? "active" : ""} ${isDone ? "completed" : ""}" onclick="openStation(${stationId}, ${s})">Sada ${s}</button>`;
  }
  const isRand = state.currentSet === randNum;
  html += `<button class="set-btn set-btn-random ${isRand ? "active" : ""}" onclick="openStation(${stationId}, ${randNum})">🎲 Náhodný mix</button>`;
  bar.innerHTML = html;
}
