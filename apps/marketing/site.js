"use strict";
const workspaceForm = document.getElementById("workspace-form");
workspaceForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("workspace-name");
  const error = document.getElementById("workspace-error");
  const name = input.value.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name) || ["www", "mail", "info", "api"].includes(name)) {
    error.textContent = "Enter your workspace name, such as masjidkhadijah. Use letters, numbers and hyphens.";
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  error.hidden = true;
  input.removeAttribute("aria-invalid");
  window.location.assign(`https://${name}.popapost.com/login`);
});
