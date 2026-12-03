const STORAGE_KEY = "team8_todos";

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

  const titleEl = document.createElement("p");
  titleEl.className = "todo-card-title";
  titleEl.textContent = todo.title;

  const metaEl = document.createElement("p");
  metaEl.className = "todo-card-meta";
  const assigneeText = todo.assignee ? `担当: ${todo.assignee}` : "担当: 未定";
  const dueText = todo.due ? `期限: ${todo.due}` : "期限: なし";
  metaEl.textContent = `${assigneeText} / ${dueText}`;

  card.append(titleEl, metaEl);
  return card;
}

// 画面に全課題を表示する
function renderTodos(todos) {
  Object.values(cardLists).forEach((list) => {
    list.innerHTML = "";
  });

  todos.forEach((todo) => {
    const targetList = cardLists[todo.status] || cardLists.todo;
    targetList.appendChild(createTodoCard(todo));
  });
}

// 初期化
let todos = loadTodos();
renderTodos(todos);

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