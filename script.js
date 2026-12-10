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
    // dragstart の中で画面を変えるとドラッグが中断されることがあるため、少し遅らせて完了ゾーンを出す
    setTimeout(() => setDragging(true), 0);
  });
  card.addEventListener("dragend", () => {
    card.classList.remove("dragging");
    setDragging(false);
  });

  setupTouchDrag(card, todo);
}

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

  const metaEl = document.createElement("p");
  metaEl.className = "todo-card-meta";
  const assigneeText = todo.assignee ? `担当: ${todo.assignee}` : "担当: 未定";
  const dueText = todo.due ? `期限: ${todo.due}` : "期限: なし";
  metaEl.textContent = `${assigneeText} / ${dueText}`;

  // 期限が近い・過ぎている課題は、カードの色とラベルで強調する
  const dueStatus = getDueStatus(todo);
  if (dueStatus) {
    card.classList.add(`due-${dueStatus.level}`);

    const badgeEl = document.createElement("span");
    badgeEl.className = "due-badge";
    badgeEl.textContent = dueStatus.label;
    titleEl.prepend(badgeEl);
  }

  const actionsEl = document.createElement("div");
  actionsEl.className = "todo-card-actions";

  // 1タップで完了にするボタン
  const doneButton = document.createElement("button");
  doneButton.type = "button";
  doneButton.className = "card-button card-button-done";
  doneButton.textContent = "✓ 完了";
  doneButton.addEventListener("click", () => {
    moveTodo(todo.id, "done");
  });

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "card-button";
  editButton.textContent = "編集";
  editButton.addEventListener("click", () => {
    editingId = todo.id;
    renderTodos(todos);
  });
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "card-button card-button-danger";
  deleteButton.textContent = "削除";
  deleteButton.addEventListener("click", () => {
    deleteTodo(todo);
  });

  actionsEl.append(doneButton, editButton, deleteButton);

  card.append(titleEl, metaEl, actionsEl);
  return card;
}

// 完了一覧用のコンパクトなカード（タイトルと「戻す」「削除」だけ）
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

  const undoButton = document.createElement("button");
  undoButton.type = "button";
  undoButton.className = "card-button";
  undoButton.textContent = "戻す";
  undoButton.title = "未着手に戻す";
  undoButton.addEventListener("click", () => {
    moveTodo(todo.id, "todo");
  });

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "card-button card-button-danger";
  deleteButton.textContent = "削除";
  deleteButton.addEventListener("click", () => {
    deleteTodo(todo);
  });

  actionsEl.append(undoButton, deleteButton);
  card.append(titleEl, actionsEl);
  return card;
}

// 課題を削除し、localStorageからも消す
function deleteTodo(todo) {
  if (!confirm(`「${todo.title}」を削除しますか？`)) return;

  todos = todos.filter((t) => t.id !== todo.id);
  saveTodos(todos);
  renderTodos(todos);
}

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

    todo.title = title;
    todo.assignee = assigneeEdit.input.value.trim();
    todo.due = dueEdit.input.value;

    saveTodos(todos);
    editingId = null;
    renderTodos(todos);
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

// 課題のステータスを変更して、該当する場所へ移動する（PC・スマホ・ボタン共通）
function moveTodo(id, status) {
  const todo = todos.find((t) => t.id === id);
  if (!todo || todo.status === status) return;

  todo.status = status;
  if (status === "done") {
    todo.completedAt = Date.now(); // 完了一覧を新しい順に並べるために記録
  } else {
    delete todo.completedAt;
  }

  saveTodos(todos);
  renderTodos(todos);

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
  touchDrag = null;

  cancelAnimationFrame(rafId);
  ghost.remove();
  card.classList.remove("dragging");
  setDragging(false);

  if (drop && targetZone) moveTodo(todo.id, targetZone.dataset.status);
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

  todos.push(newTodo);
  saveTodos(todos);
  renderTodos(todos);

  form.reset();
});