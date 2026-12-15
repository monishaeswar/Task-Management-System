# Task Management Application

## Run
Needs Node.js 18+.

    npm install
    npm start

Open http://localhost:3000. To see real-time updates, log in to the same account in two tabs.

## Structure
- server.js: REST API, authentication, authorization, WebSockets, storage
- public/index.html: responsive front end
- db.json: created on first run (stores users and tasks)

## API
| Method | Route | Purpose |
|---|---|---|
| POST | /api/register | Create account |
| POST | /api/login | Get a token |
| GET | /api/tasks | List your tasks |
| POST | /api/tasks | Create a task |
| PUT | /api/tasks/:id | Update a task |
| DELETE | /api/tasks/:id | Delete a task |

Task routes need the header `Authorization: Bearer <token>`.

## How it meets the brief
- Authentication: bcrypt password hashes and JWT login tokens
- Authorization: users can only read or change their own tasks
- Real-time: Socket.IO tells the user's other tabs and devices to reload
- Responsive: three columns on desktop, one on phones

## Possible improvements
A real database (MongoDB or PostgreSQL), login rate limiting, HTTPS when deployed, tests.
