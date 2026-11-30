"use strict";

// 서버나 외부 라이브러리 없이 실행되는 각도 학습 앱입니다.
const STORAGE_KEY = "gakdorang-progress-v1";
const $ = (id) => document.getElementById(id);
const questions = [
  { type: "match", mode: "door", target: 60, title: "문을 60°만큼 열어 볼까요?" },
  { type: "compare", title: "어느 쪽의 각도가 더 클까요?", angles: [45, 120], answer: "B" },
  { type: "match", mode: "clock", target: 90, title: "시계 바늘 사이를 직각으로 만들어 보세요." },
  { type: "name", angle: 135, title: "이 각도의 이름은 무엇일까요?", answer: "둔각" },
  { type: "match", mode: "door", target: 120, title: "마지막 도전! 문을 120°만큼 열어 보세요." },
];
const defaults = () => ({ screen: "explore", mode: "door", angle: 45, explored: false, concepts: false, solved: [], question: 0 });
let state = defaults();
let storageAvailable = true;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved && typeof saved === "object") {
    state.screen = ["explore", "concept", "quiz"].includes(saved.screen) ? saved.screen : "explore";
    state.mode = saved.mode === "clock" ? "clock" : "door";
    state.angle = Number.isFinite(saved.angle) ? Math.max(0, Math.min(360, Math.round(saved.angle))) : 45;
    state.explored = saved.explored === true;
    state.concepts = saved.concepts === true;
    state.solved = Array.isArray(saved.solved) ? [...new Set(saved.solved.filter((n) => Number.isInteger(n) && n >= 0 && n < questions.length))] : [];
    state.question = Number.isInteger(saved.question) ? Math.max(0, Math.min(questions.length, saved.question)) : 0;
    // 잘못된 저장 데이터가 미완료 문제를 건너뛰지 못하게 합니다.
    const firstUnsolved = questions.findIndex((_, index) => !state.solved.includes(index));
    if (firstUnsolved !== -1) state.question = Math.min(state.question, firstUnsolved);
  }
} catch { storageAvailable = false; }
let hintLevel = 0;
let selection = null;
let dragging = false;
let previousPointerAngle = null;
let dragAngle = 0;
const diagramGeometry = { cx: 230, cy: 175, doorRadius: 120, clockRadius: 104 };
const radians = (degrees) => degrees * Math.PI / 180;
function point(cx, cy, radius, angle, clock = false) {
  const theta = radians(clock ? angle - 90 : -angle);
  return [cx + radius * Math.cos(theta), cy + radius * Math.sin(theta)];
}
function sector(cx, cy, radius, angle, clock = false) {
  const start = point(cx, cy, radius, 0, clock);
  const end = point(cx, cy, radius, angle, clock);
  const sweep = clock ? 1 : 0;
  // SVG의 한 호는 시작점과 끝점이 같으면 사라지므로 한 바퀴는 두 호로 그립니다.
  if (angle === 360) {
    const opposite = point(cx, cy, radius, 180, clock);
    return `M ${cx} ${cy} L ${start[0]} ${start[1]} A ${radius} ${radius} 0 0 ${sweep} ${opposite[0]} ${opposite[1]} A ${radius} ${radius} 0 0 ${sweep} ${start[0]} ${start[1]} Z`;
  }
  return `M ${cx} ${cy} L ${start[0]} ${start[1]} A ${radius} ${radius} 0 ${angle > 180 ? 1 : 0} ${sweep} ${end[0]} ${end[1]} Z`;
}
function angleName(angle) {
  if (angle === 0) return "두 선이 겹쳐 있어요";
  if (angle < 90) return "예각 · 직각보다 작아요";
  if (angle === 90) return "직각 · 반듯하게 90°";
  if (angle < 180) return "둔각 · 직각보다 커요";
  if (angle === 180) return "평각 · 일직선이 되었어요";
  if (angle < 360) return "180°보다 커요 · 반 바퀴를 넘었어요";
  return "360° · 한 바퀴를 돌았어요!";
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { storageAvailable = false; }
  $("save-status").textContent = storageAvailable ? "배운 내용은 이 기기에 자동으로 저장돼요" : "이 브라우저에서는 진도를 저장할 수 없어요";
}
function updateProgress() {
  const completed = Number(state.explored) + Number(state.concepts) + Number(state.solved.length === questions.length);
  $("progress-text").textContent = `${completed} / 3 단계`;
  $("progress-bar").style.width = `${completed / 3 * 100}%`;
  $("stars").textContent = "★".repeat(state.solved.length) + "☆".repeat(questions.length - state.solved.length);
  $("stars").setAttribute("aria-label", `모은 별 ${state.solved.length}개`);
  $("reward-text").textContent = state.solved.length ? `스스로 발견한 별 ${state.solved.length}개!` : "차근차근, 나만의 속도로!";
  document.querySelectorAll("[data-screen]").forEach((button, index) => {
    const active = button.dataset.screen === state.screen;
    button.classList.toggle("active", active);
    button.classList.toggle("done", [state.explored, state.concepts, state.solved.length === questions.length][index]);
    if (active) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
}
function draw() {
  const clock = state.mode === "clock";
  const { cx, cy } = diagramGeometry;
  const radius = clock ? diagramGeometry.clockRadius : diagramGeometry.doorRadius;
  const end = point(cx, cy, radius, state.angle, clock);
  const base = point(cx, cy, radius, 0, clock);
  const reference = point(cx, cy, radius + 15, 90, clock);
  let markup = "";
  if (clock) {
    markup += `<circle cx="${cx}" cy="${cy}" r="128" fill="#f8faf7" stroke="#dce8de" stroke-width="2"/>`;
    for (let hour = 1; hour <= 12; hour++) {
      const p = point(cx, cy, 113, hour * 30, true);
      markup += `<text x="${p[0]}" y="${p[1] + 5}" text-anchor="middle" font-size="14" fill="#738c79" font-family="sans-serif">${hour}</text>`;
    }
  } else {
    markup += `<path d="M 44 ${cy + 11} H 214 M 365 ${cy + 11} H 445" stroke="#dce6df" stroke-width="16" stroke-linecap="round"/><path d="M 44 ${cy + 11} H 214 M 365 ${cy + 11} H 445" stroke="#eff4ef" stroke-width="9" stroke-linecap="round"/>`;
  }
  markup += `<path d="${sector(cx, cy, clock ? 68 : 90, state.angle, clock)}" fill="#d8eee0"/>`;
  markup += `<line x1="${cx}" y1="${cy}" x2="${reference[0]}" y2="${reference[1]}" stroke="#abc4ae" stroke-width="1.5" stroke-dasharray="4 5"/>`;
  markup += `<line x1="${cx}" y1="${cy}" x2="${base[0]}" y2="${base[1]}" stroke="#9eb4a2" stroke-width="${clock ? 6 : 5}" stroke-linecap="round"/>`;
  if (state.angle === 90) {
    markup += `<path d="M ${cx + 18} ${cy} v -18 h -18" fill="none" stroke="#6f9c76" stroke-width="2"/>`;
  }
  if (!clock) markup += `<text x="${cx + 10}" y="${cy - radius - 23}" fill="#809983" font-size="12">직각 90°</text>`;
  const q = questions[state.question];
  if (state.screen === "quiz" && q?.type === "match" && hintLevel >= 2) {
    const target = point(cx, cy, radius, q.target, clock);
    markup += `<line x1="${cx}" y1="${cy}" x2="${target[0]}" y2="${target[1]}" stroke="#c79a41" stroke-width="3" stroke-dasharray="6 6"/>`;
  }
  markup += `<line x1="${cx}" y1="${cy}" x2="${end[0]}" y2="${end[1]}" stroke="#32876a" stroke-width="${clock ? 7 : 13}" stroke-linecap="round"/>`;
  if (!clock) {
    const handle = point(cx, cy, radius - 22, state.angle);
    markup += `<circle cx="${handle[0]}" cy="${handle[1]}" r="3.5" fill="#e8bd65"/>`;
  }
  markup += `<circle cx="${cx}" cy="${cy}" r="8" fill="#fff" stroke="#32876a" stroke-width="4"/><circle cx="${end[0]}" cy="${end[1]}" r="15" fill="#32876a" fill-opacity=".12"/><circle cx="${end[0]}" cy="${end[1]}" r="8" fill="#fff" stroke="#32876a" stroke-width="3"/>`;
  $("diagram-content").innerHTML = markup;
  $("angle-value").innerHTML = `${state.angle}<span>°</span>`;
  $("angle-type").textContent = angleName(state.angle);
  $("drag-caption").textContent = clock ? "손잡이를 시계 방향으로 돌리면 360°까지 커져요" : "손잡이를 반시계 방향으로 돌리면 360°까지 커져요";
  $("diagram").setAttribute("aria-label", `${state.angle}도 ${clock ? "벌어진 시계 바늘" : "열린 문"}`);
  $("angle-slider").value = state.angle;
  $("angle-slider").setAttribute("aria-valuetext", `${state.angle}도, ${angleName(state.angle)}`);
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.classList.toggle("selected", button.dataset.mode === state.mode);
    button.setAttribute("aria-pressed", String(button.dataset.mode === state.mode));
  });
  document.querySelectorAll("#concept-cards [data-angle]").forEach((button) => {
    const active = (state.angle > 0 && state.angle < 90 && button.dataset.angle === "45") || (state.angle === 90 && button.dataset.angle === "90") || (state.angle > 90 && state.angle < 180 && button.dataset.angle === "135");
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}
function setAngle(value) {
  state.angle = Math.max(0, Math.min(360, Math.round(value)));
  if (state.screen !== "quiz" || !state.solved.includes(state.question)) {
    $("feedback").hidden = true;
  }
  draw();
  save();
}
function smallDiagram(angle) {
  const end = point(90, 110, 70, angle);
  return `<svg viewBox="0 0 200 145" role="img" aria-label="비교할 각도"><path d="${sector(90, 110, 52, angle)}" fill="#d8eee0"/><path d="M 160 110 H 90 L ${end[0]} ${end[1]}" fill="none" stroke="#32876a" stroke-width="5" stroke-linecap="round"/><circle cx="90" cy="110" r="4" fill="#32876a"/>${hintLevel ? '<path d="M 90 110 V 22" stroke="#abc4ae" stroke-dasharray="4 4"/><text x="97" y="28" font-size="12" fill="#65836b">90°</text>' : ""}</svg>`;
}
function render() {
  const quiz = state.screen === "quiz";
  const concept = state.screen === "concept";
  const complete = quiz && state.question === questions.length;
  const q = questions[state.question];
  $("eyebrow").textContent = quiz ? "스스로 해 보는 · 작은 도전" : concept ? "하나씩 알아봐요 · 세 가지 각도" : "오늘의 발견 · 각도";
  $("title").innerHTML = quiz ? "배운 만큼,<br>한번 해 볼까요?" : concept ? "90°를 기준으로,<br>이름이 달라져요." : "벌어질수록,<br>각도는 커져요.";
  $("description").innerHTML = quiz ? "천천히 생각해도 괜찮아요.<br>막히면 힌트를 눌러 함께 찾아봐요." : concept ? "책의 반듯한 모서리는 직각이에요.<br>직각보다 작은지, 큰지 살펴보세요." : "문이 조금 열렸을 때와 활짝 열렸을 때,<br>무엇이 다를까요? 직접 움직여 보세요.";
  $("tip").innerHTML = quiz ? "틀려도 괜찮아요.<br>다시 해 보는 것도 <strong>배움</strong>이니까요." : concept ? "<strong>90°는 직각, 180°는 반 바퀴</strong>예요.<br>더 돌리면 한 바퀴, 360°가 돼요." : "각도는 두 선이 <strong>벌어진 정도</strong>예요.<br>색칠된 방향으로 한 바퀴 돌면 <strong>360°</strong>예요.";
  $("concept-cards").hidden = !concept;
  $("activity-footer").hidden = quiz;
  $("next-step").textContent = concept ? "각도 퀴즈 도전하기" : "각도 알아보기";
  $("activity-tag").textContent = quiz ? "별을 모아 보세요" : concept ? "90°와 비교해요" : "자유롭게 움직여요";
  $("activity-footer").querySelector("p").innerHTML = concept ? '<span aria-hidden="true">☺</span> 90°는 작지도 크지도 않은 직각이에요.' : '<span aria-hidden="true">☺</span> 정답은 없어요. 마음껏 움직여 보세요!';
  document.querySelector(".activity").classList.toggle("is-quiz", quiz);
  document.querySelectorAll("[data-mode]").forEach((button) => { button.disabled = quiz; });
  $("question-heading").hidden = !quiz || complete;
  $("completion").hidden = !complete;
  $("activity-head").hidden = complete;
  $("comparison").hidden = !quiz || complete || q.type !== "compare";
  $("diagram-wrap").hidden = complete || (quiz && q.type === "compare");
  $("angle-controls").hidden = complete || (quiz && q.type !== "match");
  $("quiz-actions").hidden = !quiz || complete;
  $("answer-options").hidden = !quiz || complete || q.type === "match";
  $("hint-message").hidden = true;
  $("feedback").hidden = true;
  $("drag-caption").hidden = quiz && q?.type !== "match";
  selection = null;
  hintLevel = 0;
  if (quiz && !complete) {
    $("question-count").textContent = `문제 ${state.question + 1} / ${questions.length}`;
    $("question-title").textContent = q.title;
    if (q.type === "match") state.mode = q.mode;
    if (q.type === "name") { state.mode = "door"; state.angle = q.angle; }
    if (q.type === "compare") $("comparison").innerHTML = q.angles.map((angle, i) => `<figure><figcaption>${i ? "B" : "A"}</figcaption>${smallDiagram(angle)}</figure>`).join("");
    const options = q.type === "compare" ? ["A", "B"] : q.type === "name" ? ["예각", "직각", "둔각"] : [];
    $("answer-options").innerHTML = options.map((value) => `<button data-answer="${value}" aria-pressed="false">${value}</button>`).join("");
    const solved = state.solved.includes(state.question);
    $("check-answer").textContent = solved ? (state.question === questions.length - 1 ? "결과 보기" : "다음 문제") : "정답 확인";
    if (solved) showFeedback("이미 해결한 문제예요. 다음 단계로 가 볼까요?", true);
  }
  draw();
  updateProgress();
  save();
}
function navigate(screen) {
  state.screen = screen;
  render();
}
function showFeedback(message, correct) {
  $("feedback").textContent = message;
  $("feedback").classList.toggle("error", !correct);
  $("feedback").hidden = false;
}
document.querySelectorAll("[data-screen]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.screen)));
document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => { state.mode = button.dataset.mode; draw(); save(); }));
document.querySelectorAll("[data-angle]").forEach((button) => button.addEventListener("click", () => setAngle(Number(button.dataset.angle))));
$("angle-slider").addEventListener("input", (event) => setAngle(Number(event.target.value)));
$("next-step").addEventListener("click", () => {
  if (state.screen === "explore") { state.explored = true; navigate("concept"); }
  else { state.concepts = true; navigate("quiz"); }
});
function movePointer(event) {
  const svg = $("diagram");
  const matrix = svg.getScreenCTM();
  if (!matrix) return;
  const location = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const clock = state.mode === "clock";
  const dx = location.x - diagramGeometry.cx, dy = location.y - diagramGeometry.cy;
  if (Math.hypot(dx, dy) < 15) return;
  const angle = ((clock ? Math.atan2(dx, -dy) : Math.atan2(-dy, dx)) * 180 / Math.PI + 360) % 360;
  if (previousPointerAngle === null) {
    // 0°와 360°의 손잡이는 같은 자리에 있으므로 현재 값에 가까운 끝점을 씁니다.
    dragAngle = angle < 0.5 || angle > 359.5 ? (state.angle > 180 ? 360 : 0) : angle;
  } else {
    // 기준선을 지날 때 359°에서 0°로 튀지 않도록 회전량을 누적합니다.
    const delta = (angle - previousPointerAngle + 540) % 360 - 180;
    dragAngle = Math.max(0, Math.min(360, dragAngle + delta));
  }
  previousPointerAngle = angle;
  setAngle(dragAngle);
}
$("diagram").addEventListener("pointerdown", (event) => {
  if (state.screen === "quiz" && questions[state.question]?.type !== "match") return;
  dragging = true;
  previousPointerAngle = null;
  $("diagram").setPointerCapture(event.pointerId);
  movePointer(event);
});
$("diagram").addEventListener("pointermove", (event) => { if (dragging) movePointer(event); });
$("diagram").addEventListener("pointerup", () => { dragging = false; });
$("diagram").addEventListener("pointercancel", () => { dragging = false; });
$("diagram").addEventListener("lostpointercapture", () => { dragging = false; });
$("answer-options").addEventListener("click", (event) => {
  const button = event.target.closest("[data-answer]");
  if (!button) return;
  selection = button.dataset.answer;
  $("answer-options").querySelectorAll("button").forEach((option) => {
    option.classList.toggle("selected", option === button);
    option.setAttribute("aria-pressed", String(option === button));
  });
  if (!state.solved.includes(state.question)) $("feedback").hidden = true;
});
$("check-answer").addEventListener("click", () => {
  if (state.solved.includes(state.question)) {
    state.question++;
    state.angle = 30;
    render();
    return;
  }
  const q = questions[state.question];
  if (q.type !== "match" && !selection) { showFeedback("마음에 드는 답을 먼저 골라 주세요.", false); return; }
  const correct = q.type === "match" ? Math.abs(state.angle - q.target) <= 3 : selection === q.answer;
  if (correct) {
    state.solved.push(state.question);
    showFeedback(q.type === "match" ? `잘했어요! ${q.target}°에 맞췄어요. 별 하나를 찾았어요! ★` : "맞았어요! 스스로 생각해 냈네요. 별 하나를 찾았어요! ★", true);
    $("check-answer").textContent = state.question === questions.length - 1 ? "결과 보기" : "다음 문제";
    updateProgress();
    save();
  } else if (q.type === "match") {
    showFeedback(state.angle < q.target ? `지금은 ${state.angle}°예요. 조금 더 벌려 보세요.` : `지금은 ${state.angle}°예요. 조금 덜 벌려 보세요.`, false);
  } else {
    showFeedback(q.type === "compare" ? "선의 길이보다 벌어진 정도를 봐요. 직각보다 더 크게 벌어진 쪽을 찾아보세요." : "이 각도는 90°보다 크고 180°보다 작아요. 이름을 다시 골라 볼까요?", false);
  }
});
$("hint-button").addEventListener("click", () => {
  const q = questions[state.question];
  hintLevel = Math.min(2, hintLevel + 1);
  let hint;
  if (q.type === "match") {
    hint = hintLevel === 2 ? `노란 점선이 ${q.target}°예요. 손잡이를 점선 쪽으로 옮겨 보세요. (3° 차이까지 괜찮아요.)` : q.target === 90 ? "직각은 90°예요. 고정된 바늘과 반듯한 모서리를 만들어 보세요." : `${q.target}°는 직각(90°)보다 ${q.target < 90 ? "작아요. 기준선까지 가기 전에 멈춰 보세요." : "커요. 기준선을 지나 조금 더 벌려 보세요."}`;
    draw();
  } else if (q.type === "compare") {
    $("comparison").innerHTML = q.angles.map((angle, i) => `<figure><figcaption>${i ? "B" : "A"}</figcaption>${smallDiagram(angle)}</figure>`).join("");
    hint = hintLevel === 1 ? "점선은 직각(90°)이에요. 어느 쪽이 직각보다 더 벌어졌나요?" : "A는 직각보다 작고 B는 직각보다 커요. 더 큰 쪽은 B예요.";
  } else hint = hintLevel === 1 ? "직각보다 작으면 예각, 정확히 90°면 직각, 직각보다 크고 180°보다 작으면 둔각이에요." : "135°는 직각보다 큰 둔각이에요.";
  $("hint-message").textContent = hint;
  $("hint-message").hidden = false;
});
$("retry").addEventListener("click", () => { state.solved = []; state.question = 0; state.angle = 30; render(); });
$("back-explore").addEventListener("click", () => navigate("explore"));
render();
