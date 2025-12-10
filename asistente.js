// asistente.js

const RANGES_STORAGE_KEY = "preflopRangesNL5";
const RANGES_JSON_URL = "ranges-nl5-9max.json";

const RANK_ORDER = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];

let rangesData = null;
let POSITIONS = [];

document.addEventListener("DOMContentLoaded", async () => {
  await cargarJSON();
  poblarSelectsPosiciones();
  poblarSelectsDeCartas();
  configurarEventos();
  calcularAccion(); // primer ejemplo por defecto
});

async function cargarJSON() {
  try {
    const stored = localStorage.getItem(RANGES_STORAGE_KEY);
    if (stored) {
      try {
        rangesData = JSON.parse(stored);
        console.log("✅ Rangos cargados desde localStorage");
      } catch (e) {
        console.warn("No se pudo parsear JSON de localStorage:", e);
      }
    }

    if (!rangesData) {
      const res = await fetch(RANGES_JSON_URL);
      if (!res.ok) throw new Error("Status HTTP: " + res.status);
      rangesData = await res.json();
      console.log("✅ Rangos cargados desde archivo JSON base");
    }

    if (!rangesData.positions) {
      console.error("El JSON no tiene la clave 'positions'.");
      rangesData.positions = {};
    }

    POSITIONS = Object.keys(rangesData.positions);
    if (POSITIONS.length === 0) {
      POSITIONS = ["UTG", "UTG1", "MP", "HJ", "CO", "BTN", "SB", "BB"];
    }
  } catch (err) {
    console.error("Error cargando rangos:", err);
    alert("No se pudo cargar los rangos preflop. Revisá el JSON.");
  }
}

function poblarSelectsPosiciones() {
  const heroSelect = document.getElementById("heroPosition");
  const villainSelect = document.getElementById("villainPosition");
  if (!heroSelect || !villainSelect) return;

  heroSelect.innerHTML = "";
  villainSelect.innerHTML = "";

  POSITIONS.forEach((pos) => {
    const optH = document.createElement("option");
    optH.value = pos;
    optH.textContent = pos;
    heroSelect.appendChild(optH);

    const optV = document.createElement("option");
    optV.value = pos;
    optV.textContent = pos;
    villainSelect.appendChild(optV);
  });

  // Defaults razonables
  if (POSITIONS.includes("BB")) heroSelect.value = "BB";
  if (POSITIONS.includes("BTN")) villainSelect.value = "BTN";
}

function poblarSelectsDeCartas() {
  const card1Rank = document.getElementById("card1Rank");
  const card2Rank = document.getElementById("card2Rank");

  RANK_ORDER.forEach((r) => {
    const opt1 = document.createElement("option");
    opt1.value = r;
    opt1.textContent = r;
    card1Rank.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = r;
    opt2.textContent = r;
    card2Rank.appendChild(opt2);
  });

  card1Rank.value = "Q";
  card2Rank.value = "8";
}

function configurarEventos() {
  document.getElementById("btnCalculate").addEventListener("click", calcularAccion);
  document.getElementById("scenario").addEventListener("change", actualizarVisibilidadVillano);
  actualizarVisibilidadVillano();
}

function actualizarVisibilidadVillano() {
  const escenario = document.getElementById("scenario").value;
  const group = document.getElementById("villainPositionGroup");

  if (escenario === "vsOpen" || escenario === "vs3bet") {
    group.style.display = "block";
  } else {
    group.style.display = "none";
  }
}

function normalizarMano(r1, r2, isSuited) {
  // Parejas: AA, KK, QQ...
  if (r1 === r2) {
    return r1 + r2;
  }

  const i1 = RANK_ORDER.indexOf(r1);
  const i2 = RANK_ORDER.indexOf(r2);

  let high = r1;
  let low = r2;

  if (i2 < i1) {
    high = r2;
    low = r1;
  }

  return high + low + (isSuited ? "s" : "o");
}

function calcularAccion() {
  if (!rangesData) return;

  const heroPos = document.getElementById("heroPosition").value;
  const escenario = document.getElementById("scenario").value;
  const villainPos = document.getElementById("villainPosition").value;

  const c1Rank = document.getElementById("card1Rank").value;
  const c2Rank = document.getElementById("card2Rank").value;
  const handTypeInput = document.querySelector('input[name="handType"]:checked');
  const suitedFlag = handTypeInput ? handTypeInput.value === "s" : false;

  const hand = normalizarMano(c1Rank, c2Rank, suitedFlag);

  const heroNode = rangesData.positions?.[heroPos];
  let mainActionLabel = "Fold";
  let actionType = "fold";
  let explanation = "Esta mano no aparece en tu rango para este spot. Línea estándar: FOLD.";

  if (heroNode) {
    const res = obtenerAccionDesdeJson(heroNode, escenario, villainPos, hand);
    mainActionLabel = res.mainActionLabel;
    actionType = res.actionType;
    explanation = res.explanation;
  }

  mostrarResultado(heroPos, escenario, villainPos, hand, mainActionLabel, actionType, explanation);
}

function obtenerAccionDesdeJson(heroNode, escenario, villainPos, hand) {
  // Default: fold
  let mainActionLabel = "Fold";
  let actionType = "fold";
  let explanation = "Esta mano no aparece en tu rango para este spot. Línea estándar: FOLD.";

  if (escenario === "nadie_abrió") {
    const fi = heroNode.firstIn || {};
    const openRaise = fi.openRaise || [];
    const openLimp = fi.openLimp || [];

    if (openRaise.includes(hand)) {
      mainActionLabel = "Open Raise";
      actionType = "raise";
      explanation = "Pozo sin abrir: esta mano está en tu rango de Open Raise desde esa posición.";
    } else if (openLimp.includes(hand)) {
      mainActionLabel = "Open Limp";
      actionType = "call";
      explanation = "Pozo sin abrir: esta mano está en tu rango de Limp desde esa posición.";
    }
  } else if (escenario === "overlimp") {
    const ol = heroNode.overLimp || {};
    const overLimpArr = ol.overLimp || [];
    const isoRaise = ol.isoRaise || [];

    if (overLimpArr.includes(hand)) {
      mainActionLabel = "Overlimp";
      actionType = "call";
      explanation = "Ya hay limpers: esta mano entra como Overlimp (multiway).";
    } else if (isoRaise.includes(hand)) {
      mainActionLabel = "IsoRaise";
      actionType = "raise";
      explanation = "Ya hay limpers: esta mano entra como IsoRaise para aislar.";
    }
  } else if (escenario === "vsOpen") {
    const vsOpen = heroNode.vsOpen || {};
    const key = "vs" + (villainPos || "");
    const slot = vsOpen[key] || {};
    const callArr = slot.call || [];
    const threeArr = slot.threeBet || [];

    if (threeArr.includes(hand)) {
      mainActionLabel = "3bet vs OR";
      actionType = "raise";
      explanation = `Enfrentando un Open Raise de ${villainPos}: esta mano entra en tu rango de 3bet.`;
    } else if (callArr.includes(hand)) {
      mainActionLabel = "Call vs OR";
      actionType = "call";
      explanation = `Enfrentando un Open Raise de ${villainPos}: esta mano entra en tu rango de call.`;
    }
  } else if (escenario === "vs3bet") {
    const vs3bet = heroNode.vs3bet || {};
    const key = "vs" + (villainPos || "");
    const slot = vs3bet[key] || {};
    const callArr = slot.call || [];
    const fourArr = slot.fourBet || [];

    if (fourArr.includes(hand)) {
      mainActionLabel = "4bet vs 3bet";
      actionType = "raise";
      explanation = `Enfrentando un 3bet de ${villainPos}: esta mano entra en tu rango de 4bet.`;
    } else if (callArr.includes(hand)) {
      mainActionLabel = "Call vs 3bet";
      actionType = "call";
      explanation = `Enfrentando un 3bet de ${villainPos}: esta mano entra en tu rango de call.`;
    }
  }

  return { mainActionLabel, actionType, explanation };
}

function mostrarResultado(heroPos, escenario, villainPos, hand, mainActionLabel, actionType, explanation) {
  const resultPosition = document.getElementById("resultPosition");
  const resultHand = document.getElementById("resultHand");
  const resultScenario = document.getElementById("resultScenario");
  const badge = document.getElementById("mainActionBadge");
  const resultExplanation = document.getElementById("resultExplanation");

  resultPosition.textContent = heroPos;
  resultHand.textContent = hand;

  let scenarioText = "";
  if (escenario === "nadie_abrió") {
    scenarioText = "Pozo sin abrir (First In)";
  } else if (escenario === "overlimp") {
    scenarioText = "Spot con limpers (Overlimp / IsoRaise)";
  } else if (escenario === "vsOpen") {
    scenarioText = `Enfrentando un Open Raise de ${villainPos}`;
  } else if (escenario === "vs3bet") {
    scenarioText = `Enfrentando un 3bet de ${villainPos}`;
  }
  resultScenario.textContent = scenarioText;

  badge.textContent = mainActionLabel || "Fold";

  badge.classList.remove("badge-fold", "badge-call", "badge-raise");

  if (actionType === "fold") {
    badge.classList.add("badge-fold");
  } else if (actionType === "call") {
    badge.classList.add("badge-call");
  } else if (actionType === "raise") {
    badge.classList.add("badge-raise");
  }

  resultExplanation.textContent = explanation;
}











