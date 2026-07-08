const button = document.querySelector("#action");
const result = document.querySelector("#result");

button.addEventListener("click", () => {
  result.textContent = `静态 HTML 中的脚本已执行：${new Date().toLocaleTimeString()}`;
});
