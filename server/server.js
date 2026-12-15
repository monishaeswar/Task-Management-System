const cors = require("cors");
const express = require("express");
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

// Set JWT_SECRET in production; a random one logs everyone out on restart.
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
const DB_FILE = path.join(__dirname, "db.json");
const db = fs.existsSync(DB_FILE)
    ? JSON.parse(fs.readFileSync(DB_FILE))
    : { users: [], tasks: [] };
const save = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

const app = express();
const server = http.createServer(app);
const FRONTEND_URL = "https://monishaeswar.github.io";

const io = new Server(server, {
    cors: {
        origin: FRONTEND_URL,
        methods: ["GET", "POST", "PUT", "DELETE"],
    },
});

app.use(
    cors({
        origin: FRONTEND_URL,
    }),
);

app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

// --- Authentication ---
const sign = (u) => ({
    token: jwt.sign({ id: u.id }, SECRET, { expiresIn: "1d" }),
    username: u.username,
});

app.post("/api/register", async (req, res) => {
    const { username, password } = req.body || {};
    if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        !username.trim() ||
        password.length < 8
    )
        return res.status(400).json({
            error: "Enter a username and a password of at least 8 characters.",
        });
    const name = username.trim().toLowerCase();
    const hash = await bcrypt.hash(password, 10);
    if (db.users.some((u) => u.username === name))
        return res.status(409).json({ error: "That username is taken." });
    const user = { id: crypto.randomUUID(), username: name, hash };
    db.users.push(user);
    save();
    res.status(201).json(sign(user));
});

app.post("/api/login", async (req, res) => {
    const { username, password } = req.body || {};
    const user = db.users.find(
        (u) => u.username === String(username).trim().toLowerCase(),
    );
    if (!user || !(await bcrypt.compare(String(password), user.hash)))
        return res.status(401).json({ error: "Wrong username or password." });
    res.json(sign(user));
});

// --- Authorization: every task route is limited to the owner ---
function auth(req, res, next) {
    try {
        req.userId = jwt.verify(
            (req.headers.authorization || "").replace("Bearer ", ""),
            SECRET,
        ).id;
        next();
    } catch {
        res.status(401).json({ error: "Please log in again." });
    }
}

const STATUSES = ["todo", "doing", "done"];
function readTask(body = {}) {
    const t = {};
    if (typeof body.title === "string")
        t.title = body.title.trim().slice(0, 200);
    if (STATUSES.includes(body.status)) t.status = body.status;
    if (typeof body.due === "string" && /^(\d{4}-\d{2}-\d{2})?$/.test(body.due))
        t.due = body.due;
    return t;
}
const notify = (userId) => io.to(userId).emit("tasks:changed");

// --- CRUD ---
app.get("/api/tasks", auth, (req, res) =>
    res.json(db.tasks.filter((t) => t.userId === req.userId)),
);

app.post("/api/tasks", auth, (req, res) => {
    const data = readTask(req.body);
    if (!data.title)
        return res.status(400).json({ error: "A task needs a title." });
    const task = {
        status: "todo",
        due: "",
        ...data,
        id: crypto.randomUUID(),
        userId: req.userId,
    };
    db.tasks.push(task);
    save();
    notify(req.userId);
    res.status(201).json(task);
});

app.put("/api/tasks/:id", auth, (req, res) => {
    const task = db.tasks.find(
        (t) => t.id === req.params.id && t.userId === req.userId,
    );
    if (!task) return res.status(404).json({ error: "Task not found." });
    const data = readTask(req.body);
    if (data.title === "")
        return res.status(400).json({ error: "A task needs a title." });
    Object.assign(task, data);
    save();
    notify(req.userId);
    res.json(task);
});

app.delete("/api/tasks/:id", auth, (req, res) => {
    const i = db.tasks.findIndex(
        (t) => t.id === req.params.id && t.userId === req.userId,
    );
    if (i < 0) return res.status(404).json({ error: "Task not found." });
    db.tasks.splice(i, 1);
    save();
    notify(req.userId);
    res.status(204).end();
});

// --- Real-time: each user joins a private room ---
io.use((socket, next) => {
    try {
        socket.userId = jwt.verify(socket.handshake.auth.token, SECRET).id;
        next();
    } catch {
        next(new Error("unauthorized"));
    }
});
io.on("connection", (socket) => socket.join(socket.userId));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Open http://localhost:${PORT}`));
