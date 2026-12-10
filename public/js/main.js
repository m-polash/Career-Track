// ===== Role onujayi kon page dekhabe =====
function showPage() {
  document.getElementById('nav').innerHTML =
    token ? `${role} <button onclick="logout()">Logout</button>` : '';

  if (!token) return showAuth();
  if (role === 'student') showStudent();
  else if (role === 'company') showCompany();
  else showAdmin();
}

showPage();   // page load hole prothome eta chalu hoy
