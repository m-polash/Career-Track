// ===== Common helper gulo =====
// Login korle token ar role browser e save thake
let token = sessionStorage.getItem('token');
let role = sessionStorage.getItem('role');

const app = document.getElementById('app');
const val = id => document.getElementById(id).value;   // input er value pawar shortcut

// User er likha text safe kore (XSS theke bachar jonno)
function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
}

// Backend API call korar function. Error hole alert dekhay.
async function api(url, method = 'GET', data) {
  const options = { method, headers: { Authorization: 'Bearer ' + token } };

  if (data instanceof FormData) {          // file upload
    options.body = data;
  } else if (data) {                       // normal JSON data
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }

  const res = await fetch('/api' + url, options);
  const json = await res.json();
  if (res.status === 401 && token) {       // token expire hole abar login page e
    alert('Session sesh. Abar login koro.');
    logout();
    throw new Error('expired');
  }
  if (!res.ok) {
    alert(json.error);
    throw new Error(json.error);
  }
  return json;
}

const day = d => (d || '').slice(0, 10);   // date theke shudhu YYYY-MM-DD
