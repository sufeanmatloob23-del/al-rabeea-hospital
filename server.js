const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const ip = require('ip');
const fs = require('fs');
const cookieParser = require('cookie-parser');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(cookieParser());

// Database setup
const DB_FILE = path.join(__dirname, 'data.json');
let serverState = {
    users: [],
    doctors: [],
    roomsState: {},
    records: {} // Format: { "YYYY-MM-DD": [ ...records ] }
};

// Load initial data
if (fs.existsSync(DB_FILE)) {
    try {
        const data = fs.readFileSync(DB_FILE, 'utf8');
        serverState = { ...serverState, ...JSON.parse(data) };
        if (!serverState.users || serverState.users.length === 0) {
            serverState.users = [{ id: '1', username: 'admin', password: '123', role: 'admin', name: 'المدير العام' }];
        }
    } catch (e) {
        console.error("Error reading data.json:", e);
    }
} else {
    // If no db file exists, seed admin user
    serverState.users = [{ id: '1', username: 'admin', password: '123', role: 'admin', name: 'المدير العام' }];
}

function saveDb() {
    fs.writeFileSync(DB_FILE, JSON.stringify(serverState, null, 2));
}

// Ensure today's date exists
function getTodayDateStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// --- AUTHENTICATION & API ---
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const user = serverState.users.find(u => u.username === username && u.password === password);
    if (user) {
        const token = Buffer.from(`${user.id}:${new Date().getTime()}`).toString('base64');
        user.sessionToken = token;
        
        res.cookie('auth_token', token, { httpOnly: true });
        
        return res.json({ success: true, role: user.role, name: user.name });
    }
    return res.status(401).json({ success: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
});

app.post('/api/logout', (req, res) => {
    const token = req.cookies.auth_token;
    if (token) {
        const user = serverState.users.find(u => u.sessionToken === token);
        if (user) user.sessionToken = null;
    }
    res.clearCookie('auth_token');
    res.json({ success: true });
});

app.get('/api/me', (req, res) => {
    const token = req.cookies.auth_token;
    if (token) {
        const user = serverState.users.find(u => u.sessionToken === token);
        if (user) return res.json({ username: user.username, role: user.role, name: user.name });
    }
    res.json(null);
});

// User Management APIs
app.get('/api/users', (req, res) => {
    const token = req.cookies.auth_token;
    const user = serverState.users.find(u => u.sessionToken === token);
    if (user && user.role === 'admin') {
        const users = serverState.users.map(({password, sessionToken, ...u}) => u);
        return res.json(users);
    }
    res.status(403).json([]);
});

app.post('/api/users', (req, res) => {
    const token = req.cookies.auth_token;
    const user = serverState.users.find(u => u.sessionToken === token);
    if (user && user.role === 'admin') {
        const { username, password, role, name } = req.body;
        if (serverState.users.some(u => u.username === username)) {
            return res.status(400).json({ success: false, message: 'اسم المستخدم موجود مسبقاً' });
        }
        const newUser = { id: Date.now().toString(), username, password, role, name };
        serverState.users.push(newUser);
        saveDb();
        return res.json({ success: true, user: { id: newUser.id, username, role, name } });
    }
    res.status(403).json({ success: false });
});

app.delete('/api/users/:id', (req, res) => {
    const token = req.cookies.auth_token;
    const user = serverState.users.find(u => u.sessionToken === token);
    if (user && user.role === 'admin') {
        const id = req.params.id;
        if (id === '1') return res.status(400).json({ success: false, message: 'لا يمكن حذف حساب المدير الأساسي' });
        serverState.users = serverState.users.filter(u => u.id !== id);
        saveDb();
        return res.json({ success: true });
    }
    res.status(403).json({ success: false });
});

app.put('/api/users/:id', (req, res) => {
    const token = req.cookies.auth_token;
    const user = serverState.users.find(u => u.sessionToken === token);
    if (user && user.role === 'admin') {
        const id = req.params.id;
        const { username, password, role, name } = req.body;
        const target = serverState.users.find(u => u.id === id);
        if (target) {
            if(username) target.username = username;
            if(password) target.password = password;
            if(role) target.role = role;
            if(name) target.name = name;
            saveDb();
            return res.json({ success: true });
        }
    }
    res.status(403).json({ success: false });
});

// Middleware Authorization Check
app.use((req, res, next) => {
    const publicPaths = ['/login.html'];
    if (publicPaths.includes(req.path) || req.path.startsWith('/api/') || req.path.endsWith('.css') || req.path.endsWith('.js') || req.path.startsWith('/assets/')) {
        return next();
    }
    
    const token = req.cookies.auth_token;
    const user = serverState.users.find(u => u.sessionToken === token);

    if (req.path === '/') {
        if (user) {
            return res.redirect(user.role === 'admin' ? '/index.html' : `/roles/${user.role}.html`);
        }
        return res.redirect('/login.html');
    }

    if (!user) {
        if (req.path.endsWith('.html') || !path.extname(req.path)) {
            return res.redirect('/login.html');
        } else {
            return res.status(401).send('Unauthorized');
        }
    }

    // Admin routes
    if (req.path === '/index.html' && user.role !== 'admin') {
        return res.redirect(`/roles/${user.role}.html`);
    }
    
    // Role routes
    if (req.path.startsWith('/roles/') && req.path.endsWith('.html')) {
        const reqRole = path.basename(req.path, '.html');
        // Let admin view everything
        if (user.role !== 'admin' && user.role !== reqRole && user.role !== 'operations') {
            return res.redirect(`/roles/${user.role}.html`);
        }
    }
    
    next();
});

// Serve static files
app.use(express.static(__dirname));

// Socket logic
io.on('connection', (socket) => {
    // Admin gets network IP
    socket.emit('server_ip', ip.address());

    const getSafeState = () => {
        const safeState = { ...serverState };
        delete safeState.users; // IMPORTANT: Prevent syncing user passwords
        return safeState;
    };

    socket.emit('db_sync', getSafeState());

    const todayStr = getTodayDateStr();
    socket.emit('viewer_sync', {
        date: todayStr,
        doctors: serverState.doctors,
        roomState: serverState.roomsState,
        dailyRecords: serverState.records[todayStr] || []
    });

    socket.on('admin_sync', (state) => {
        if (state.date) {
            serverState.doctors = state.doctors || [];
            serverState.roomsState = state.roomState || {};
            serverState.records[state.date] = state.dailyRecords || [];
            saveDb();
            socket.broadcast.emit('viewer_sync', state);
            socket.broadcast.emit('db_sync', getSafeState());
        }
    });

    socket.on('new_patient', () => {
        socket.broadcast.emit('play_notification');
    });

    const broadcastUpdate = () => {
        saveDb();
        io.emit('db_sync', getSafeState());
        const d = getTodayDateStr();
        io.emit('viewer_sync', {
            date: d,
            doctors: serverState.doctors,
            roomState: serverState.roomsState,
            dailyRecords: serverState.records[d] || []
        });
    };

    const updateRecord = (date, id, callback) => {
        if (!serverState.records[date]) return;
        const index = serverState.records[date].findIndex(r => r.id === id);
        if (index !== -1) {
            callback(serverState.records[date][index]);
            broadcastUpdate();
        }
    };

    socket.on('action_pay_entry', ({ date, id }) => updateRecord(date, id, record => record.status = 'pending_resident'));
    socket.on('action_resident_check', ({ date, id }) => updateRecord(date, id, record => record.status = 'with_doctor'));
    
    socket.on('action_add_test', ({ date, id, testName }) => {
        updateRecord(date, id, record => {
            if (!record.tests) record.tests = [];
            record.tests.push({
                testId: Date.now().toString() + Math.floor(Math.random()*1000),
                name: testName,
                status: 'pending_test_payment',
                addedTime: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit', hour12: true })
            });
        });
    });

    socket.on('action_pay_test', ({ date, id, testId }) => {
        updateRecord(date, id, record => {
            if (record.tests) {
                const test = record.tests.find(t => t.testId === testId);
                if (test) {
                    test.status = 'pending_lab';
                    io.emit('play_lab_notification');
                }
            }
        });
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`===================================`);
    console.log(` 🚀 Al-Rabeea Hospital Server is Cloud-Ready!`);
    console.log(`===================================`);
    console.log(` Port: ${PORT}`);
    console.log(` Status: Running`);
});
