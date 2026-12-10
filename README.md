# CareerTrack (Node.js + Express + MySQL)

## Run (XAMPP)
1. XAMPP Control Panel -> MySQL -> Start
2. `npm install`
3. `npm start` -> http://localhost:3000
Database + tables + admin + 10 demo internships auto toiri hoy. `.env` e DB_PASSWORD khali (XAMPP default).

## Login
- Admin: admin@careertrack.com / admin123
- Demo company: demo.company@careertrack.com / demo123
- Student / Company: Register theke nijer account banao.

## Features
- Student: register/login, CV (PDF) upload -> CV theke skill auto detect -> skill onujayi internship, max 3 apply, edit/withdraw, status + notification.
- Company: profile, internship CRUD (skills, vacancy, deadline), overview (applications/CVs/selected), CV dekha, shortlist/accept/reject (vacancy porjonto).
- Admin: stats, shob applications/internships/users dekha, delete.

## Auto check
Server chalu rekhe arek terminal e: `npm run check`
