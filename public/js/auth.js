// ===== Login / Register / Logout =====
function showAuth() {
  app.innerHTML = `
    <div class="card">
      <h3>Login</h3>
      <input id="loginEmail" placeholder="Email">
      <input id="loginPassword" type="password" placeholder="Password">
      <button onclick="login()">Login</button>
    </div>

    <div class="card">
      <h3>Register</h3>
      <select id="regRole">
        <option value="student">Student</option>
        <option value="company">Company</option>
      </select>
      <input id="regName" placeholder="Full name / Company name">
      <input id="regEmail" placeholder="Email">
      <input id="regPassword" type="password" placeholder="Password (min 6 characters)">
      <button onclick="register()">Register</button>
    </div>`;
}

async function login() {
  const data = await api('/login', 'POST', {
    email: val('loginEmail'),
    password: val('loginPassword')
  });
  token = data.token;
  role = data.role;
  sessionStorage.setItem('token', token);
  sessionStorage.setItem('role', role);
  showPage();
}

async function register() {
  await api('/register', 'POST', {
    role: val('regRole'),
    name: val('regName'),
    email: val('regEmail'),
    password: val('regPassword')
  });
  alert('Registered! Ekhon login koro.');
}

function logout() {
  sessionStorage.clear();
  token = role = null;
  showPage();
}
