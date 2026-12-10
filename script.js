const STORAGE_KEY = "team8_todos";

// ステータスの値と表示名（値は各カラムのidと対応）
const STATUS_LABELS = {
  todo: "未着手",
  doing: "作業中",
  done: "完了",
};

const form = document.querySelector(".todo-form");
const titleInput = document.getElementById("title");
const assigneeInput = document.getElementById("assignee");
const dueInput = document.getElementById("due");

// 各カラムのカード表示エリア
const cardLists = {
  todo: document.querySelector("#todo .card-list"),
  doing: document.querySelector("#doing .card-list"),
  done: document.querySelector("#done .card-list"),
};

// localStorageから課題データを読み込む
function loadTodos() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

// localStorageに課題データを保存する
function saveTodos(todos) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

// 1件分の課題カードDOMを作成する
function createTodoCard(todo) {
  const card = document.createElement("div");
  card.className = "todo-card";
  card.dataset.id = todo.id; // 後続の編集・削除・移動Issueで使えるID

  // ドラッグ＆ドロップで別の列へ移動できるようにする
  card.draggable = true;
  card.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("text/plain", todo.id);
    e.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", () => {
    card.classList.remove("dragging");
  });

  const titleEl = document.createElement("p");
  titleEl.className = "todo-card-title";
  titleEl.textContent = todo.title;

  const metaEl = document.createElement("p");
  metaEl.className = "todo-card-meta";
  const assigneeText = todo.assignee ? `担当: ${todo.assignee}` : "担当: 未定";
  const dueText = todo.due ? `期限: ${todo.due}` : "期限: なし";
  metaEl.textContent = `${assigneeText} / ${dueText}`;

  const actionsEl = document.createElement("div");
  actionsEl.className = "todo-card-actions";

  // ステータス切り替え（変更すると該当する列へカードが移動する）
  const statusSelect = document.createElement("select");
  statusSelect.className = "status-select";
  statusSelect.setAttribute("aria-label", "ステータス");
  Object.entries(STATUS_LABELS).forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    statusSelect.appendChild(option);
  });
  statusSelect.value = STATUS_LABELS[todo.status] ? todo.status : "todo";
  statusSelect.addEventListener("change", () => {
    todo.status = statusSelect.value;
    saveTodos(todos);
    renderTodos(todos);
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

  actionsEl.append(statusSelect, editButton, deleteButton);

  card.append(titleEl, metaEl, actionsEl);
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

// 画面に全課題を表示する
function renderTodos(todos) {
  Object.values(cardLists).forEach((list) => {
    list.innerHTML = "";
  });

  todos.forEach((todo) => {
    const targetList = cardLists[todo.status] || cardLists.todo;
    const card =
      todo.id === editingId ? createEditCard(todo) : createTodoCard(todo);
    targetList.appendChild(card);
  });

  // 編集フォームを開いたらタイトル欄にフォーカスする
  const editingInput = document.querySelector(".todo-card-editing input");
  if (editingInput) editingInput.focus();
}

// 各列をドロップ先として登録する（列のidがそのままステータスの値になる）
function setupDropZones() {
  document.querySelectorAll(".column").forEach((column) => {
    column.addEventListener("dragover", (e) => {
      e.preventDefault(); // これがないとドロップできない
      e.dataTransfer.dropEffect = "move";
      column.classList.add("drag-over");
    });

    column.addEventListener("dragleave", (e) => {
      // 列の中の子要素へ移っただけのときはハイライトを消さない
      if (!column.contains(e.relatedTarget)) {
        column.classList.remove("drag-over");
      }
    });

    column.addEventListener("drop", (e) => {
      e.preventDefault();
      column.classList.remove("drag-over");

      const id = e.dataTransfer.getData("text/plain");
      const todo = todos.find((t) => t.id === id);
      if (!todo || todo.status === column.id) return;

      todo.status = column.id;
      saveTodos(todos);
      renderTodos(todos);
    });
  });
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