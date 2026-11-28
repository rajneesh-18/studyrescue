const field = document.getElementById("admin-token");
const saved = sessionStorage.getItem("studyrescue.adminToken") || "";
field.value = saved;
field.addEventListener("input", function () {
  sessionStorage.setItem("studyrescue.adminToken", field.value);
});
