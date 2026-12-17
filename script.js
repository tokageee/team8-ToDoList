const STORAGE_KEY = "team8_todos";

const form = document.querySelector(".todo-form");
const titleInput = document.getElementById("title");
const assigneeInput = document.getElementById("assignee");
const dueInput = document.getElementById("due");

// 各カラムのカード表示エリア（done は折りたたみ式の完了一覧）
const cardLists = {
  todo: document.querySelector("#todo .card-list"),
  doing: document.querySelector("#doing .card-list"),
  done: document.querySelector("#done .card-list"),
};

const doneCount = document.querySelector(".done-count");
const columnCounts = {
  todo: document.querySelector("#todo .column-count"),
  doing: document.querySelector("#doing .column-count"),
};
const doneSummary = document.querySelector(".done-summary");
const doneDropzone = document.querySelector(".done-dropzone");

// localStorageから課題データを読み込む
function loadTodos() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

// localStorageに課題データを保存する
function saveTodos(todos) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

// 期限まであと何日かを返す（今日なら0、昨日なら-1）
function daysUntil(due) {
  const [year, month, date] = due.split("-").map(Number);
  const dueDate = new Date(year, month - 1, date); // 端末のタイムゾーンの0時
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((dueDate - today) / (24 * 60 * 60 * 1000));
}

// 期限による強調の種類を返す（強調しない場合は null）
// level は CSS のクラス名（due-overdue など）に使う
function getDueStatus(todo) {
  if (!todo.due || todo.status === "done") return null; // 完了した課題は強調しない

  const days = daysUntil(todo.due);
  if (days < 0) return { level: "overdue", label: "期限切れ" };
  if (days === 0) return { level: "today", label: "今日まで" };
  if (days === 1) return { level: "tomorrow", label: "明日まで" };
  if (days <= 3) return { level: "soon", label: `あと${days}日` };
  return null;
}

// カードをドラッグ＆ドロップで動かせるようにする（PCはマウス、スマホは長押し）
function setupCardDrag(card, todo) {
  card.draggable = true;
  card.addEventListener("dragstart", (e) => {
    // タッチ操作中はブラウザ標準のドラッグを始めない（タッチ用のドラッグと競合して止まるため）
    if (isTouching) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData("text/plain", todo.id);
    e.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
    draggedOutOfWindow = false;
    // dragstart の中で画面を変えるとドラッグが中断されることがあるため、少し遅らせて完了ゾーンを出す
    setTimeout(() => setDragging(true), 0);
  });
  card.addEventListener("dragend", (e) => {
    card.classList.remove("dragging");
    setDragging(false);
    // どこにもドロップされず、マウスが画面（ウィンドウ）の外にあれば「投げ捨て」として削除する
    if (e.dataTransfer.dropEffect === "none" && draggedOutOfWindow) {
      deleteTodo(todo, false);
    }
    draggedOutOfWindow = false;
  });

  setupTouchDrag(card, todo);
}

// ===== 画面の外へ投げて削除（PC） =====
// ドラッグ中のマウスがウィンドウの外へ出たら true、ウィンドウの中へ戻ったら false
let draggedOutOfWindow = false;

document.addEventListener("dragleave", (e) => {
  // relatedTarget が null ＝ ページ内の別の要素ではなく、ウィンドウの外へ出た
  if (e.relatedTarget === null) draggedOutOfWindow = true;
});
document.addEventListener("dragover", () => {
  // ウィンドウの中にいる間は dragover が続けて起きるので、外へ出た印を消す
  draggedOutOfWindow = false;
});

// ドラッグ中かどうかを画面に反映する（ドラッグ中だけ画面下の完了ゾーンを表示）
function setDragging(isDragging) {
  document.body.classList.toggle("is-dragging", isDragging);
  if (!isDragging) {
    document.querySelectorAll(".drop-zone.drag-over").forEach((zone) => {
      zone.classList.remove("drag-over");
    });
  }
}

// 1件分の課題カードDOMを作成する
function createTodoCard(todo) {
  const card = document.createElement("div");
  card.className = "todo-card";
  card.dataset.id = todo.id; // 後続の編集・削除・移動Issueで使えるID

  setupCardDrag(card, todo);

  const titleEl = document.createElement("p");
  titleEl.className = "todo-card-title";
  titleEl.textContent = todo.title;

  // 期限が近い・過ぎている課題は、カードの色とラベルで強調する
  const dueStatus = getDueStatus(todo);

  // 担当と期限を1行に短くまとめる（例：田中・12/25（あと8日））
  const metaEl = document.createElement("p");
  metaEl.className = "todo-card-meta";
  const assigneeText = todo.assignee || "担当未定";
  let dueText = "期限なし";
  if (todo.due) {
    const [, month, date] = todo.due.split("-").map(Number);
    dueText = `${month}/${date}`;
    // ラベルが出ていない課題だけ残り日数を添える（ラベルと同じことを2回書かない）
    if (!dueStatus) {
      const days = daysUntil(todo.due);
      if (days > 0) dueText += `（あと${days}日）`;
    }
  }
  metaEl.textContent = `${assigneeText}・${dueText}`;
  if (dueStatus) {
    card.classList.add(`due-${dueStatus.level}`);

    const badgeEl = document.createElement("span");
    badgeEl.className = "due-badge";
    badgeEl.textContent = dueStatus.label;
    titleEl.prepend(badgeEl);
  }

  const actionsEl = document.createElement("div");
  actionsEl.className = "todo-card-actions";

  const editButton = createIconButton("✎", "編集");
  editButton.addEventListener("click", () => {
    editingId = todo.id;
    renderTodos(todos);
  });
  const deleteButton = createIconButton("🗑", "削除", "card-button-danger");
  deleteButton.addEventListener("click", () => {
    deleteTodo(todo);
  });

  actionsEl.append(editButton, deleteButton);

  // 1行目：タイトルとボタン、2行目：担当・期限
  const headEl = document.createElement("div");
  headEl.className = "todo-card-head";
  headEl.append(titleEl, actionsEl);

  card.append(headEl, metaEl);
  return card;
}

// カード用の小さいアイコンボタンを作る（文字の代わりにアイコン、名前はツールチップと読み上げで伝える）
function createIconButton(icon, label, extraClass = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `card-button card-icon-button ${extraClass}`.trim();
  button.textContent = icon;
  button.title = label;
  button.setAttribute("aria-label", label);
  return button;
}

// 完了一覧用のコンパクトなカード（タイトルと「削除」だけ。列へ戻すときはドラッグする）
function createDoneCard(todo) {
  const card = document.createElement("div");
  card.className = "todo-card todo-card-done";
  card.dataset.id = todo.id;

  setupCardDrag(card, todo); // ドラッグで列へ戻すこともできる

  const titleEl = document.createElement("p");
  titleEl.className = "todo-card-title";
  titleEl.textContent = todo.title;

  const actionsEl = document.createElement("div");
  actionsEl.className = "todo-card-actions";

  const deleteButton = createIconButton("🗑", "削除", "card-button-danger");
  deleteButton.addEventListener("click", () => {
    deleteTodo(todo);
  });

  actionsEl.append(deleteButton);
  card.append(titleEl, actionsEl);
  return card;
}

// 課題を削除し、localStorageからも消す
// needConfirm が false のとき（画面の外へ投げたとき）は確認せずに消す（元に戻すで取り消せる）
function deleteTodo(todo, needConfirm = true) {
  if (needConfirm && !confirm(`「${todo.title}」を削除しますか？`)) return;

  recordUndo();
  todos = todos.filter((t) => t.id !== todo.id);
  saveTodos(todos);
  renderTodos(todos);
  showSnackbar(`「${todo.title}」を削除しました`, true);
}

// ===== 元に戻す（Ctrl+Z / ⌘+Z、または画面下の「元に戻す」ボタン） =====

const UNDO_LIMIT = 50; // 覚えておく操作の数
const undoStack = []; // 変更する直前の課題データを積んでおく（再読み込みすると消える）

// 変更する直前に呼んで、今の状態を覚えておく
function recordUndo() {
  undoStack.push(JSON.parse(JSON.stringify(todos)));
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
}

// 1つ前の状態に戻す
function undo() {
  const previous = undoStack.pop();
  if (!previous) {
    showSnackbar("これ以上は戻せません", false);
    return;
  }
  todos = previous;
  editingId = null;
  saveTodos(todos);
  renderTodos(todos);
  showSnackbar("1つ前の状態に戻しました", false);
}

const snackbar = document.querySelector(".snackbar");
const snackbarText = document.querySelector(".snackbar-text");
const snackbarUndo = document.querySelector(".snackbar-undo");
let snackbarTimer = null;

// 画面下に短いメッセージを出す（withUndo が true なら「元に戻す」ボタンも出す）
function showSnackbar(message, withUndo) {
  snackbarText.textContent = message;
  snackbarUndo.hidden = !withUndo;
  snackbar.classList.add("show");
  clearTimeout(snackbarTimer);
  snackbarTimer = setTimeout(() => snackbar.classList.remove("show"), 5000);
}

snackbarUndo.addEventListener("click", undo);

document.addEventListener("keydown", (e) => {
  const isUndoKey = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z";
  if (!isUndoKey) return;
  // 入力欄の中では、文字入力の取り消し（ブラウザ標準）を優先する
  if (e.target.closest("input, textarea, select, [contenteditable]")) return;
  e.preventDefault();
  undo();
});

// 編集中の課題ID（編集していないときは null）
let editingId = null;

// 1件分の編集フォームDOMを作成する
function createEditCard(todo) {
  const card = document.createElement("form");
  card.className = "todo-card todo-card-editing";
  card.dataset.id = todo.id;

  const titleEdit = createEditField("タイトル", "text", todo.title);
  const assigneeEdit = createEditField("担当者", "text", todo.assignee);
  const dueEdit = createEditField("期限", "date", todo.due);

  const actionsEl = document.createElement("div");
  actionsEl.className = "todo-card-actions";

  const saveButton = document.createElement("button");
  saveButton.type = "submit";
  saveButton.className = "card-button card-button-primary";
  saveButton.textContent = "保存";

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "card-button";
  cancelButton.textContent = "キャンセル";
  cancelButton.addEventListener("click", () => {
    editingId = null;
    renderTodos(todos);
  });

  actionsEl.append(saveButton, cancelButton);

  card.addEventListener("submit", (e) => {
    e.preventDefault();

    const title = titleEdit.input.value.trim();
    if (!title) {
      alert("タイトルを入力してください");
      titleEdit.input.focus();
      return;
    }

    recordUndo();
    todo.title = title;
    todo.assignee = assigneeEdit.input.value.trim();
    todo.due = dueEdit.input.value;

    saveTodos(todos);
    editingId = null;
    renderTodos(todos);
    showSnackbar(`「${todo.title}」を変更しました`, true);
  });

  card.append(titleEdit.field, assigneeEdit.field, dueEdit.field, actionsEl);
  return card;
}

// 編集フォーム用のラベル付き入力欄を作成する
function createEditField(labelText, type, value) {
  const field = document.createElement("label");
  field.className = "edit-field";

  const labelEl = document.createElement("span");
  labelEl.textContent = labelText;

  const input = document.createElement("input");
  input.type = type;
  input.value = value || "";

  field.append(labelEl, input);
  return { field, input };
}

// 期限が近い順に並べた新しい配列を返す（元の配列＝保存順は変えない）
// 期限なしは一番下、期限が同じなら追加した順のまま
function sortByDue(todos) {
  return [...todos].sort((a, b) => {
    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due.localeCompare(b.due); // "YYYY-MM-DD" 形式なので文字列比較で日付順になる
  });
}

// 完了した日時が新しい順に並べた新しい配列を返す（日時の記録がない古いデータは後ろ）
function sortByCompletedAt(todos) {
  return [...todos].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
}

// 画面に全課題を表示する
function renderTodos(todos) {
  // 描き直すと列のスクロール位置が先頭に戻ってしまうので、覚えておいて後で戻す
  const scrollTops = {};
  Object.entries(cardLists).forEach(([status, list]) => {
    scrollTops[status] = list.scrollTop;
    list.innerHTML = "";
  });

  // 未着手・作業中は期限が近い順
  sortByDue(todos.filter((todo) => todo.status !== "done")).forEach((todo) => {
    const targetList = cardLists[todo.status] || cardLists.todo;
    const card =
      todo.id === editingId ? createEditCard(todo) : createTodoCard(todo);
    targetList.appendChild(card);
  });

  // 完了一覧は完了した日時が新しい順
  const doneTodos = sortByCompletedAt(todos.filter((todo) => todo.status === "done"));
  doneTodos.forEach((todo) => {
    cardLists.done.appendChild(createDoneCard(todo));
  });

  // 件数を表示する（列の中でスクロールして隠れているカードがあることが分かるように）
  doneCount.textContent = doneTodos.length;
  columnCounts.todo.textContent = cardLists.todo.children.length;
  columnCounts.doing.textContent = cardLists.doing.children.length;

  Object.entries(cardLists).forEach(([status, list]) => {
    list.scrollTop = scrollTops[status];
  });

  // 編集フォームを開いたらタイトル欄にフォーカスする
  const editingInput = document.querySelector(".todo-card-editing input");
  if (editingInput) editingInput.focus();
}

// ドロップ先（列・完了ゾーン・完了一覧）を登録する
// 各ドロップ先の data-status がそのままドロップ後のステータスになる
function setupDropZones() {
  document.querySelectorAll(".drop-zone").forEach((zone) => {
    zone.addEventListener("dragover", (e) => {
      e.preventDefault(); // これがないとドロップできない
      e.dataTransfer.dropEffect = "move";
      zone.classList.add("drag-over");
    });

    zone.addEventListener("dragleave", (e) => {
      // ドロップ先の中の子要素へ移っただけのときはハイライトを消さない
      if (!zone.contains(e.relatedTarget)) {
        zone.classList.remove("drag-over");
      }
    });

    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      setDragging(false);
      moveTodo(e.dataTransfer.getData("text/plain"), zone.dataset.status);
    });
  });
}

// 課題のステータスを変更して、該当する場所へ移動する（PC・スマホ共通）
function moveTodo(id, status) {
  const todo = todos.find((t) => t.id === id);
  if (!todo || todo.status === status) return;

  recordUndo();
  todo.status = status;
  if (status === "done") {
    todo.completedAt = Date.now(); // 完了一覧を新しい順に並べるために記録
  } else {
    delete todo.completedAt;
  }

  saveTodos(todos);
  renderTodos(todos);

  const statusNames = { todo: "未着手", doing: "作業中", done: "完了" };
  showSnackbar(`「${todo.title}」を${statusNames[status]}にしました`, true);

  // 完了したことが分かるよう、完了一覧の見出しを一瞬目立たせる
  if (status === "done") {
    doneSummary.classList.remove("bump");
    void doneSummary.offsetWidth; // アニメーションを最初から再生し直すため
    doneSummary.classList.add("bump");
  }
}

// ===== スマホ（タッチ操作）でのドラッグ＆ドロップ =====
// HTML5のドラッグ＆ドロップはタッチ操作に対応していないため、タッチイベントで自前に実装する

const LONG_PRESS_MS = 300; // この時間だけ長押しするとドラッグ開始
const MOVE_TOLERANCE = 8; // 長押し中にこれ以上指が動いたらスクロールとみなす（px）
const AUTO_SCROLL_EDGE = 60; // 画面の上端・下端からこの距離に入ると自動スクロール（px）
const AUTO_SCROLL_SPEED = 12; // 自動スクロールの速さ（px/フレーム）
const FLING_EDGE = 24; // 画面の左右の端からこの距離で指を離すと削除（px）
const FLING_SPEED = 1; // 左右へこの速さ以上で投げると削除（px/ミリ秒）
const FLING_SAMPLE_MS = 100; // 投げた速さは、指を離す直前のこの時間の動きから計る

// ドラッグ中の状態（ドラッグしていないときは null）
let touchDrag = null;

// 指がカードに触れている間は true（PC用の標準ドラッグを止めるのに使う）
let isTouching = false;

// カードにタッチ操作でのドラッグを設定する
function setupTouchDrag(card, todo) {
  let pressTimer = null;
  let startX = 0;
  let startY = 0;

  const cancelPress = () => {
    clearTimeout(pressTimer);
    pressTimer = null;
  };

  card.addEventListener(
    "touchstart",
    (e) => {
      isTouching = true;
      if (e.touches.length !== 1) return;
      // ボタンやセレクトボックスの操作はドラッグにしない
      if (e.target.closest("button, select, input")) return;

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      pressTimer = setTimeout(() => {
        pressTimer = null;
        startTouchDrag(card, todo, startX, startY);
      }, LONG_PRESS_MS);
    },
    { passive: true }
  );

  card.addEventListener(
    "touchmove",
    (e) => {
      const touch = e.touches[0];

      // 長押しの途中で指が動いたら、普通のスクロールとして扱う
      if (pressTimer) {
        const moved = Math.hypot(touch.clientX - startX, touch.clientY - startY);
        if (moved > MOVE_TOLERANCE) cancelPress();
        return;
      }

      if (!touchDrag) return;
      e.preventDefault(); // ドラッグ中は画面をスクロールさせない
      touchDrag.x = touch.clientX;
      touchDrag.y = touch.clientY;
      // 投げた速さを計るため、直近の指の位置を覚えておく
      const now = performance.now();
      touchDrag.samples.push({ x: touch.clientX, t: now });
      while (touchDrag.samples.length > 2 && now - touchDrag.samples[0].t > FLING_SAMPLE_MS) {
        touchDrag.samples.shift();
      }
      updateTouchDrag();
    },
    { passive: false }
  );

  card.addEventListener("touchend", (e) => {
    isTouching = false;
    cancelPress();
    if (!touchDrag) return;
    e.preventDefault(); // ドロップ後に余計なクリックが発生しないようにする
    finishTouchDrag(true);
  });

  card.addEventListener("touchcancel", () => {
    isTouching = false;
    cancelPress();
    if (touchDrag) finishTouchDrag(false);
  });

  // 長押しで出るメニュー（Android）をドラッグ中は出さない
  card.addEventListener("contextmenu", (e) => {
    if (touchDrag) e.preventDefault();
  });
}

// ドラッグを開始する：指に追従する「影」のカードを作る
function startTouchDrag(card, todo, x, y) {
  const rect = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  ghost.classList.add("touch-drag-ghost");
  ghost.style.width = `${rect.width}px`;
  // 指の位置を中心に縮小して、下にあるドロップ先が見えるようにする
  ghost.style.transformOrigin = `${x - rect.left}px ${y - rect.top}px`;
  document.body.appendChild(ghost);

  card.classList.add("dragging");
  setDragging(true); // 画面下に完了ゾーンを表示
  if (navigator.vibrate) navigator.vibrate(30); // 対応端末では振動で開始を知らせる

  touchDrag = {
    todo,
    card,
    ghost,
    offsetX: x - rect.left,
    offsetY: y - rect.top,
    x,
    y,
    targetZone: null,
    rafId: null,
    samples: [{ x, t: performance.now() }],
  };
  updateTouchDrag();
  touchDrag.rafId = requestAnimationFrame(autoScrollLoop);
}

// 影のカードを指の位置へ動かし、指の下にあるドロップ先を強調する
function updateTouchDrag() {
  const { ghost, x, y, offsetX, offsetY } = touchDrag;
  ghost.style.transform = `translate(${x - offsetX}px, ${y - offsetY}px) scale(0.75)`;

  const elementUnderFinger = document.elementFromPoint(x, y);
  const zone = elementUnderFinger ? elementUnderFinger.closest(".drop-zone") : null;

  if (zone !== touchDrag.targetZone) {
    if (touchDrag.targetZone) touchDrag.targetZone.classList.remove("drag-over");
    if (zone) zone.classList.add("drag-over");
    touchDrag.targetZone = zone;
  }
}

// スマホでは列が縦に並ぶので、画面の端に指を近づけたら自動でスクロールする
function autoScrollLoop() {
  if (!touchDrag) return;

  // 画面下の完了ゾーンの上では自動スクロールしない（ゾーンのすぐ上の帯で下へスクロールする）
  const bottomLimit = doneDropzone.getBoundingClientRect().top;

  let dy = 0;
  if (touchDrag.y < AUTO_SCROLL_EDGE) {
    dy = -AUTO_SCROLL_SPEED;
  } else if (touchDrag.y > bottomLimit - AUTO_SCROLL_EDGE && touchDrag.y < bottomLimit) {
    dy = AUTO_SCROLL_SPEED;
  }

  if (dy !== 0) {
    window.scrollBy(0, dy);
    updateTouchDrag(); // スクロールで指の下の列が変わるので判定し直す
  }

  // PC・タブレットでは列の中がスクロールするので、列の上端・下端に近づけたら列の中もスクロールする
  scrollListNearEdge(touchDrag.targetZone, touchDrag.y);

  touchDrag.rafId = requestAnimationFrame(autoScrollLoop);
}

// ドロップ先の中のカード一覧がスクロールできるとき、指が上端・下端に近ければスクロールする
function scrollListNearEdge(zone, y) {
  const list = zone ? zone.querySelector(".card-list") : null;
  if (!list || list.scrollHeight <= list.clientHeight) return;

  const rect = list.getBoundingClientRect();
  if (y < rect.top + AUTO_SCROLL_EDGE) {
    list.scrollTop -= AUTO_SCROLL_SPEED;
  } else if (y > rect.bottom - AUTO_SCROLL_EDGE) {
    list.scrollTop += AUTO_SCROLL_SPEED;
  }
}

// ドラッグを終了する（drop が true なら指の下のドロップ先へ移動する）
function finishTouchDrag(drop) {
  const { todo, card, ghost, targetZone, rafId } = touchDrag;
  const flingDirection = drop ? getFlingDirection() : 0;
  touchDrag = null;

  cancelAnimationFrame(rafId);
  card.classList.remove("dragging");
  setDragging(false);

  // 画面の外へ投げたら、影のカードを飛ばしてから削除する
  if (flingDirection !== 0) {
    flyAway(ghost, flingDirection);
    deleteTodo(todo, false);
    return;
  }

  ghost.remove();
  if (drop && targetZone) moveTodo(todo.id, targetZone.dataset.status);
}

// 指を離したときに画面の外へ投げたかどうか（左なら -1、右なら 1、投げていなければ 0）
// 左右の端の近くで離したとき、または左右へ速く投げて勢いで画面の外まで飛ぶときに「投げた」とみなす
function getFlingDirection() {
  const { x, samples } = touchDrag;
  if (x < FLING_EDGE) return -1;
  if (x > window.innerWidth - FLING_EDGE) return 1;

  const first = samples[0];
  const elapsed = performance.now() - first.t;
  if (elapsed <= 0) return 0;
  const speed = (x - first.x) / elapsed; // px/ミリ秒（右がプラス）
  if (Math.abs(speed) < FLING_SPEED) return 0;

  const landing = x + speed * 200; // この勢いのまま 0.2秒進んだときの位置
  if (landing < 0) return -1;
  if (landing > window.innerWidth) return 1;
  return 0;
}

// 影のカードを画面の外へ飛ばして消す
function flyAway(ghost, direction) {
  const current = ghost.style.transform.replace(/scale\([^)]*\)/, "");
  ghost.style.transition = "transform 0.2s ease-in, opacity 0.2s ease-in";
  ghost.style.transform = `${current} translateX(${direction * window.innerWidth}px) rotate(${direction * 15}deg) scale(0.75)`;
  ghost.style.opacity = "0";
  setTimeout(() => ghost.remove(), 200);
}

// 初期化
let todos = loadTodos();
renderTodos(todos);
setupDropZones();

// 「追加」ボタン押下時の処理
form.addEventListener("submit", (e) => {
  e.preventDefault();

  const title = titleInput.value.trim();
  if (!title) {
    alert("タイトルを入力してください");
    return;
  }

  const newTodo = {
    id: crypto.randomUUID(),
    title: title,
    assignee: assigneeInput.value.trim(),
    due: dueInput.value,
    status: "todo", // 新規追加時は「未着手」に入る
  };

  recordUndo();
  todos.push(newTodo);
  saveTodos(todos);
  renderTodos(todos);
  showSnackbar(`「${newTodo.title}」を追加しました`, true);

  form.reset();
});