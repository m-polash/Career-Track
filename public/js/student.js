// ===== Student Dashboard =====
function internshipCard(i) {
  return `
    <div class="card">
      <b>${esc(i.title)}</b> - ${esc(i.company)} (${esc(i.location)})
      ${i.match ? `<span class="badge">${i.match} skill match</span>` : ''}
      <p>${esc(i.description)}</p>
      <small>Skills: ${esc(i.skills)} | Vacancy: ${i.vacancies} | Deadline: ${day(i.deadline) || '-'}</small><br>
      <button onclick="applyInternship(${i.id})">Apply</button>
    </div>`;
}

async function showStudent() {
  const [p, resumes, apps, notes, rec] = await Promise.all([
    api('/student/profile'), api('/my/resumes'), api('/my/applications'),
    api('/notifications'), api('/recommended')
  ]);
  const active = apps.filter(a => a.status !== 'rejected').length;

  app.innerHTML = `
    <div class="card">
      <h3>My CV</h3>
      <p>Hello, <b>${esc(p.full_name)}</b></p>
      <label>CV upload (PDF, max 2MB):</label>
      <input type="file" id="cvFile" accept=".pdf">
      <button onclick="saveProfile()">Upload CV</button>
      <p><small>Uploaded CV: ${resumes.map(r => esc(r.file_name)).join(', ') || 'none'}</small></p>
      <p><small>Skills (CV theke): ${esc(p.skills) || 'none'}</small></p>
    </div>

    <div class="card">
      <h3>Apply Settings</h3>
      <select id="cvSelect">${resumes.map(r => `<option value="${r.id}">${esc(r.file_name)}</option>`).join('')}</select>
      <input id="note" placeholder="Short note to company (optional)">
      <small>Maximum 3 ta internship e apply korte parbe.</small>
    </div>

    <div class="card">
      <h3>Recommended for your skills</h3>
      ${rec.map(internshipCard).join('') || '<p>CV upload korle tomar skill onujayi internship ekhane dekhabe.</p>'}
    </div>

    <div class="card">
      <h3>My Applications (${active}/3)</h3>
      ${apps.map(a => `
        <p>${esc(a.title)} @ ${esc(a.company)} - <b>${a.status}</b> ${a.note ? `<i>(${esc(a.note)})</i>` : ''}
          ${['pending', 'shortlisted'].includes(a.status) ? `
            <button onclick="editApplication(${a.id})">Edit</button>
            <button class="danger" onclick="withdraw(${a.id})">Withdraw</button>` : ''}
        </p>`).join('') || 'No applications yet'}
    </div>

    <div class="card">
      <h3>Search All Internships</h3>
      <input id="searchText" placeholder="Title / Company / Skill">
      <input id="searchLocation" placeholder="Location">
      <button onclick="searchInternships()">Search</button>
      <div id="results"></div>
    </div>

    <div class="card">
      <h3>Notifications</h3>
      ${notes.map(n => `<p>${esc(n.message)}</p>`).join('') || 'No notifications'}
    </div>`;
  searchInternships();
}

async function searchInternships() {
  const list = await api(`/internships?search=${encodeURIComponent(val('searchText'))}&location=${encodeURIComponent(val('searchLocation'))}`);
  document.getElementById('results').innerHTML = list.map(internshipCard).join('') || 'No results';
}

async function saveProfile() {
  const file = document.getElementById('cvFile').files[0];
  if (!file) return alert('Age CV (PDF) select koro');
  const form = new FormData();
  form.append('cv', file);
  const r = await api('/student/profile', 'POST', form);
  alert(r.skills.length ? 'CV theke paowa skills: ' + r.skills.join(', ') : 'CV theke kono skill match kora jayni (text PDF dao)');
  showStudent();
}

function selectedCV() {
  const el = document.getElementById('cvSelect');
  return el && el.value ? el.value : null;
}

async function applyInternship(id) {
  await api('/apply/' + id, 'POST', { resume_id: selectedCV(), note: val('note') });
  showStudent();
}

async function editApplication(id) {
  const note = prompt('Notun note likho (CV bodlate chaile age "Apply Settings" theke CV select koro)');
  if (note !== null) {
    await api('/my/applications/' + id, 'PUT', { note, resume_id: selectedCV() });
    showStudent();
  }
}

async function withdraw(id) {
  if (confirm('Application ta withdraw korbe?')) {
    await api('/my/applications/' + id, 'DELETE');
    showStudent();
  }
}
