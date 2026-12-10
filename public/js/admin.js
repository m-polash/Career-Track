// ===== Admin Dashboard (puro system dekha / monitor kora) =====
async function showAdmin() {
  const [stats, users, internships, apps] = await Promise.all([
    api('/admin/stats'), api('/admin/users'), api('/admin/internships'), api('/admin/applications')
  ]);

  app.innerHTML = `
    <div class="stats">
      ${Object.entries(stats).map(([name, n]) => `<div class="card"><b>${n}</b><br>${name}</div>`).join('')}
    </div>

    <div class="card"><h3>All Applications</h3><div class="scroll"><table>
      <tr><th>Student</th><th>Internship</th><th>Company</th><th>Status</th><th>Applied</th><th>CV</th></tr>
      ${apps.map(a => `<tr><td>${esc(a.student)}</td><td>${esc(a.title)}</td><td>${esc(a.company)}</td><td><b>${a.status}</b></td>
        <td>${day(a.applied_at)}</td><td>${a.file_path ? `<a href="/api/cv/${a.file_path}?t=${token}" target="_blank">View</a>` : '-'}</td></tr>`).join('')}
    </table></div></div>

    <div class="card"><h3>All Internships</h3><div class="scroll"><table>
      <tr><th>Title</th><th>Company</th><th>Vacancy</th><th>Applicants</th><th>Deadline</th><th></th></tr>
      ${internships.map(i => `<tr><td>${esc(i.title)}</td><td>${esc(i.company)}</td><td>${i.vacancies}</td><td>${i.applicants}</td>
        <td>${day(i.deadline) || '-'}</td><td><button class="danger" onclick="deleteInternshipAdmin(${i.id})">Delete</button></td></tr>`).join('')}
    </table></div></div>

    <div class="card"><h3>All Users</h3>
      ${users.map(u => `<p>${esc(u.email)} (${u.role})
        ${u.role !== 'admin' ? `<button class="danger" onclick="deleteUser(${u.id})">Delete</button>` : ''}</p>`).join('')}
    </div>`;
}

async function deleteInternshipAdmin(id) {
  if (confirm('Delete this internship?')) { await api('/internships/' + id, 'DELETE'); showAdmin(); }
}

async function deleteUser(id) {
  if (confirm('Delete this user?')) { await api('/admin/users/' + id, 'DELETE'); showAdmin(); }
}
