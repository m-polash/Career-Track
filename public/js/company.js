// ===== Company Dashboard =====
let myInternships = [];

async function showCompany() {
  const [p, list, summary, apps] = await Promise.all([
    api('/company/profile'), api('/my/internships'),
    api('/company/summary'), api('/company/applications')
  ]);
  myInternships = list;

  app.innerHTML = `
    <div class="card">
      <h3>Company Profile</h3>
      <input id="cName" placeholder="Company name" value="${esc(p.name)}">
      <input id="cWebsite" placeholder="Website" value="${esc(p.website)}">
      <textarea id="cDesc" placeholder="Short description about company">${esc(p.description)}</textarea>
      <button onclick="saveCompany()">Save Profile</button>
    </div>

    <div class="card">
      <h3>Overview</h3>
      <div class="scroll"><table>
        <tr><th>Internship</th><th>Vacancy</th><th>Applications</th><th>CVs</th><th>Selected</th></tr>
        ${summary.map(s => `<tr><td>${esc(s.title)}</td><td>${s.vacancies}</td><td>${s.applicants}</td><td>${s.cvs}</td><td>${s.accepted}/${s.vacancies}</td></tr>`).join('')}
      </table></div>
    </div>

    <div class="card">
      <h3 id="formTitle">Create Internship</h3>
      <input id="title" placeholder="Title">
      <textarea id="description" placeholder="Description"></textarea>
      <input id="location" placeholder="Location">
      <input id="skills" placeholder="Required skills (comma diye)">
      <input id="vacancies" type="number" min="1" value="1" placeholder="Koyjon lagbe">
      <input id="deadline" type="date">
      <button id="saveBtn" onclick="saveInternship()">Create</button>
    </div>

    <div class="card">
      <h3>My Internships</h3>
      ${list.map(i => `<p>${esc(i.title)} (${i.vacancies} jon)
        <button onclick="editInternship(${i.id})">Edit</button>
        <button class="danger" onclick="deleteInternship(${i.id})">Delete</button></p>`).join('') || 'None'}
    </div>

    <div class="card">
      <h3>Applications (${apps.length})</h3>
      ${apps.length ? `<div class="scroll"><table>
        <tr><th>Internship</th><th>Student</th><th>Email</th><th>Skills</th><th>Note</th><th>CV</th><th>Status</th><th>Action</th></tr>
        ${apps.map(a => `<tr>
          <td>${esc(a.title)}</td><td>${esc(a.full_name)}</td><td>${esc(a.email)}</td>
          <td>${esc(a.skills)}</td><td>${esc(a.note)}</td>
          <td>${a.file_path ? `<a href="/api/cv/${a.file_path}?t=${token}" target="_blank">View CV</a>` : '-'}</td>
          <td><b>${a.status}</b></td>
          <td>${['shortlisted', 'accepted', 'rejected'].map(s => `<button onclick="setStatus(${a.id}, '${s}')">${s}</button>`).join('')}</td>
        </tr>`).join('')}
      </table></div>` : 'No applications yet'}
    </div>`;
}

async function saveCompany() {
  await api('/company/profile', 'PUT', { name: val('cName'), website: val('cWebsite'), description: val('cDesc') });
  alert('Profile saved');
}

let editingId = null;
function formData() {
  return ['title', 'description', 'location', 'skills', 'vacancies', 'deadline']
    .reduce((o, k) => (o[k] = val(k), o), {});
}

async function saveInternship() {
  if (editingId) await api('/internships/' + editingId, 'PUT', formData());
  else await api('/internships', 'POST', formData());
  editingId = null;
  showCompany();
}

function editInternship(id) {
  const i = myInternships.find(x => x.id === id);
  editingId = id;
  ['title', 'description', 'location', 'skills', 'vacancies'].forEach(k => document.getElementById(k).value = i[k] ?? '');
  document.getElementById('deadline').value = day(i.deadline);
  document.getElementById('formTitle').textContent = 'Edit Internship';
  document.getElementById('saveBtn').textContent = 'Update';
  document.getElementById('title').scrollIntoView();
}

async function deleteInternship(id) {
  if (confirm('Delete this internship?')) {
    await api('/internships/' + id, 'DELETE');
    showCompany();
  }
}

async function setStatus(id, status) {
  await api('/applications/' + id, 'PATCH', { status });
  showCompany();
}
