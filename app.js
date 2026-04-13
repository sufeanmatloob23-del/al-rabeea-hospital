// DOM Elements
const dateDisplay = document.getElementById('currentDateDisplay');
const selectDoctor = document.getElementById('selectDoctor');

const patientEntryForm = document.getElementById('patientEntryForm');
const patientNameInput = document.getElementById('patientName');
const patientAgeInput = document.getElementById('patientAge');
const roomNumberInput = document.getElementById('roomNumber');

const recordsTableBody = document.querySelector('#recordsTable tbody');
const printBtn = document.getElementById('printBtn');
// Modal Elements
const doctorModal = document.getElementById('doctorModal');
const openDoctorModalBtn = document.getElementById('openDoctorModalBtn');
const closeDoctorModalBtn = document.querySelector('.close-doctor-modal');
const addDoctorModalForm = document.getElementById('addDoctorModalForm');
const docModalNameInput = document.getElementById('docModalName');
const docModalPhoneInput = document.getElementById('docModalPhone');
const docModalCategoryInput = document.getElementById('docModalCategory');
const editingDoctorIndexInput = document.getElementById('editingDoctorIndex');
const cancelEditDoctorBtn = document.getElementById('cancelEditDoctorBtn');
const saveDoctorBtn = document.getElementById('saveDoctorBtn');
const doctorsTableBody = document.querySelector('#doctorsTable tbody');

// Room Map Elements
const roomMapModal = document.getElementById('roomMapModal');
const openRoomMapBtn = document.getElementById('openRoomMapBtn');
const closeRoomModalBtn = document.querySelector('.close-room-modal');
const tabBtns = document.querySelectorAll('.tab-btn');
const roomFloorTabs = document.querySelectorAll('.room-floor-tab');
const printDateTime = document.querySelector('#printDateTime span');
const historyDatePicker = document.getElementById('historyDatePicker');
const printDateTitle = document.getElementById('printDateTitle');

// State
let doctors = JSON.parse(localStorage.getItem('alRabeea_doctors')) || [];
let currentRecordsDate = getFormattedDate(new Date());
let dailyRecords = JSON.parse(localStorage.getItem(`alRabeea_records_${currentRecordsDate}`)) || [];

let editingRecordIndex = null;

let isViewerMode = false;
let socket = null;

if (typeof io !== 'undefined') {
    socket = io();
    if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1' && window.location.protocol !== 'file:') {
        isViewerMode = true;
        document.body.classList.add('viewer-mode');
        
        // Show audio permission overlay
        const overlay = document.createElement('div');
        overlay.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(15,23,42,0.95);z-index:9999;display:flex;align-items:center;justify-content:center;color:white;cursor:pointer;flex-direction:column;padding:2rem;text-align:center;";
        overlay.innerHTML = "<i class='fa-solid fa-bell' style='font-size:4rem;margin-bottom:1.5rem;color:var(--success-color);'></i><h2 style='margin-bottom:1rem;font-size:2rem;'>جاهز لاستقبال التحديثات</h2><p style='font-size:1.1rem;color:#cbd5e1;'>اضغط في أي مكان على هذه الشاشة لتفعيل الإشعارات الصوتية والمزامنة الحية.</p>";
        document.body.appendChild(overlay);
        
        overlay.addEventListener('click', () => {
            try {
                window.globalAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const osc = window.globalAudioCtx.createOscillator();
                osc.connect(window.globalAudioCtx.destination);
                osc.start(0);
                osc.stop(0.01);
            } catch(e) {}
            overlay.remove();
        });
    }
    
    if (isViewerMode) {
        socket.on('viewer_sync', (state) => {
            if (state) {
                if (state.date) {
                    historyDatePicker.value = state.date;
                    currentRecordsDate = state.date;
                    printDateTitle.textContent = getDisplayDate(new Date(state.date));
                }
                doctors = state.doctors || [];
                dailyRecords = state.dailyRecords || [];
                roomState = state.roomState || {};
                renderDoctorDropdown();
                renderTable();
                renderRooms();
            }
        });
        socket.on('play_notification', () => {
            playNotificationSound();
            showVisualAlert();
        });
    } else {
        // Admin mode syncs back from server if other roles update a patient
        socket.on('db_sync', (serverState) => {
            const d = currentRecordsDate;
            if (serverState.records && serverState.records[d]) {
                dailyRecords = serverState.records[d];
                localStorage.setItem(`alRabeea_records_${d}`, JSON.stringify(dailyRecords));
            }
            renderTable();
            renderRooms();
        });

        socket.on('server_ip', (ip) => {
            const info = document.getElementById('networkAccessInfo');
            const ipDisp = document.getElementById('networkIpDisplay');
            if (info && ipDisp) {
                info.style.display = 'flex';
                ipDisp.textContent = `http://${ip}:3000`;
            }
        });
    }
}

function broadcastSync() {
    if (socket && !isViewerMode) {
        socket.emit('admin_sync', {
            date: currentRecordsDate,
            doctors: doctors,
            dailyRecords: dailyRecords,
            roomState: roomState
        });
    }
}

function playNotificationSound() {
    try {
        const audioCtx = window.globalAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
        const now = audioCtx.currentTime;

        function playBell(freq, delay) {
            const osc1 = audioCtx.createOscillator();
            osc1.type = 'sine';
            osc1.frequency.value = freq;
            
            const osc2 = audioCtx.createOscillator();
            osc2.type = 'sine';
            osc2.frequency.value = freq * 1.5; // Harmonic
            
            const osc3 = audioCtx.createOscillator();
            osc3.type = 'sine';
            osc3.frequency.value = freq * 2.05; // Slightly detuned overtone for realism

            const masterGain = audioCtx.createGain();
            
            osc1.connect(masterGain);
            
            // Lower volume for harmonics
            const osc2Gain = audioCtx.createGain(); osc2Gain.gain.value = 0.3;
            osc2.connect(osc2Gain); osc2Gain.connect(masterGain);
            
            const osc3Gain = audioCtx.createGain(); osc3Gain.gain.value = 0.1;
            osc3.connect(osc3Gain); osc3Gain.connect(masterGain);

            masterGain.connect(audioCtx.destination);

            // Smooth bell-like envelope
            masterGain.gain.setValueAtTime(0, now + delay);
            masterGain.gain.linearRampToValueAtTime(0.6, now + delay + 0.02); // quick hit
            masterGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 1.2); // long fade
            
            osc1.start(now + delay);
            osc2.start(now + delay);
            osc3.start(now + delay);
            
            osc1.stop(now + delay + 1.2);
            osc2.stop(now + delay + 1.2);
            osc3.stop(now + delay + 1.2);
        }
        
        // Play a pleasant "Ding-Dong" (E6 to C6)
        playBell(1318.51, 0);       
        playBell(1046.50, 0.25);    
        
    } catch(e) {
        console.error("Audio failed", e);
    }
}

function showVisualAlert() {
    const alertDiv = document.createElement('div');
    alertDiv.style.cssText = "position:fixed;bottom:30px;left:50%;transform:translateX(-50%);background:var(--success-color);color:white;padding:1rem 2rem;border-radius:30px;font-size:1.1rem;font-weight:bold;box-shadow:0 10px 25px rgba(16,185,129,0.5);z-index:10000;animation:slideUp 0.3s ease-out;";
    alertDiv.innerHTML = "<i class='fa-solid fa-hospital-user' style='margin-left:8px;'></i> مريض جديد في الجدول!";
    document.body.appendChild(alertDiv);
    
    if (!document.getElementById('alertStyle')) {
        const style = document.createElement('style');
        style.id = 'alertStyle';
        style.textContent = "@keyframes slideUp { from { bottom: -50px; opacity: 0; } to { bottom: 30px; opacity: 1; } } @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }";
        document.head.appendChild(style);
    }
    
    setTimeout(() => {
        alertDiv.style.animation = "fadeOut 0.5s ease-out forwards";
        setTimeout(() => alertDiv.remove(), 500);
    }, 4000);
}

// Room Config
const roomConfig = {
    floor1: [
        { id: "1", cap: 1 }, { id: "2", cap: 1 }, { id: "3", cap: 1 }, { id: "4", cap: 2 },
        { id: "5", cap: 2 }, { id: "6", cap: 1 }, { id: "7", cap: 1 }, { id: "8", cap: 1 },
        { id: "9", cap: 2 }, { id: "10", cap: 1 }, { id: "11", cap: 1 }, { id: "12", cap: 2 },
        { id: "13", cap: 1 }, { id: "16", cap: 1 }, { id: "18", cap: 1 }, { id: "20", cap: 2 }, 
        { id: "21", cap: 1 }, { id: "22", cap: 2 }
    ],
    floor2: [
        ...Array.from({length: 15}, (_, i) => ({ id: `${201+i}`, cap: 1 })),
        { id: "225", cap: 2 }, { id: "226", cap: 1 }, { id: "227", cap: 2 },
        ...Array.from({length: 7}, (_, i) => ({ id: `${228+i}`, cap: 1 }))
    ],
    floorNew: [
        ...Array.from({length: 7}, (_, i) => ({ id: `${216+i}`, cap: 1 })),
        { id: "223", cap: 3 }, { id: "224", cap: 3 }
    ]
};

let roomState = JSON.parse(localStorage.getItem('alRabeea_roomsState')) || {};
// Initialize state if empty
Object.values(roomConfig).flat().forEach(r => {
    if (!roomState[r.id]) roomState[r.id] = { occupants: [] };
});

function saveRoomState() {
    if (!isViewerMode) {
        localStorage.setItem('alRabeea_roomsState', JSON.stringify(roomState));
        broadcastSync();
    }
    renderRooms();
}

// Initialize
function init() {
    historyDatePicker.value = currentRecordsDate;
    printDateTitle.textContent = getDisplayDate(new Date(currentRecordsDate));
    
    updateDateDisplay();
    renderDoctorDropdown();
    if (typeof renderDoctorsTable === 'function') renderDoctorsTable();
    renderTable();
    renderRooms();
    
    if (!isViewerMode) {
        broadcastSync();
    }
    
    // Update date every minute (optional, just to keep it fresh if tab is open overnight)
    setInterval(updateDateDisplay, 60000);
}

// --- ROOM MAP LOGIC --- //
function renderRooms() {
    ['floor1', 'floor2', 'floorNew'].forEach(floor => {
        const container = document.getElementById(floor);
        container.innerHTML = '<div class="room-grid">' + roomConfig[floor].map(room => {
            const state = roomState[room.id];
            const occCount = state.occupants.length;
            let statusClass = occCount === 0 ? 'status-empty' : (occCount >= room.cap ? 'status-full' : 'status-partial');
            
            let html = `<div class="room-card ${statusClass}" onclick="selectRoomForForm('${room.id}', ${occCount >= room.cap})">
                <div class="room-number">${room.id}</div>
                <div class="room-capacity"><span class="room-badge">${occCount} / ${room.cap}</span></div>
            `;
            if (occCount > 0) {
                html += `<button type="button" class="btn btn-outline room-free-btn" onclick="event.stopPropagation(); freeOneBed('${room.id}')"><i class="fa-solid fa-person-walking-arrow-right"></i> إخلاء السرير</button>`;
            }
            html += `</div>`;
            return html;
        }).join('') + '</div>';
    });
}

window.selectRoomForForm = function(roomId, isFull) {
    if (isFull) {
        alert('هذه الغرفة ممتلئة بالكامل ولا يمكن الحجز فيها!');
        return;
    }
    roomNumberInput.value = roomId;
    roomMapModal.style.display = 'none';
};

window.freeOneBed = function(roomId) {
    if (confirm('هل ترغب بإخلاء سرير واحد من هذه الغرفة الآن؟ (تفريغ السرير لن يقوم بحذف المريض من سجل يوميات المستشفى)')) {
        if (roomState[roomId] && roomState[roomId].occupants.length > 0) {
            // remove oldest occupant simply
            roomState[roomId].occupants.shift();
            saveRoomState();
        }
    }
};

// Modal Events
openRoomMapBtn.addEventListener('click', () => roomMapModal.style.display = 'block');
roomNumberInput.addEventListener('click', () => roomMapModal.style.display = 'block');
closeRoomModalBtn.addEventListener('click', () => roomMapModal.style.display = 'none');

window.addEventListener('click', (e) => {
    if (e.target === roomMapModal) roomMapModal.style.display = 'none';
});

// Tabs
tabBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        tabBtns.forEach(b => b.classList.remove('active'));
        roomFloorTabs.forEach(t => t.classList.remove('active'));
        e.target.classList.add('active');
        document.getElementById(e.target.dataset.target).classList.add('active');
    });
});

// Utility Functions
function getFormattedDate(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`; // Used as key
}

function getDisplayDate(date) {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    return date.toLocaleDateString('ar-IQ', options); // Arabic (Iraq) suitable for Mosul regional tone or standard Arabic.
}

function getDisplayTime(date) {
    const options = { hour: '2-digit', minute: '2-digit', hour12: true };
    return date.toLocaleTimeString('ar-IQ', options);
}

function updateDateDisplay() {
    const now = new Date();
    dateDisplay.textContent = getDisplayDate(now);
    
    // Check if day changed while app is open and user is currently viewing today
    const newDateStr = getFormattedDate(now);
    if (newDateStr !== currentRecordsDate && historyDatePicker.value === currentRecordsDate) {
        historyDatePicker.value = newDateStr;
        historyDatePicker.dispatchEvent(new Event('change'));
    }
}

// Listen for date history selection
historyDatePicker.addEventListener('change', (e) => {
    if(!e.target.value) {
        e.target.value = getFormattedDate(new Date()); // fallback to today
    }
    currentRecordsDate = e.target.value;
    
    // Update print title with formatted Arabic date
    const selectedDateObj = new Date(currentRecordsDate);
    printDateTitle.textContent = getDisplayDate(selectedDateObj);
    
    // Load records for the newly selected date
    dailyRecords = JSON.parse(localStorage.getItem(`alRabeea_records_${currentRecordsDate}`)) || [];
    renderTable();
    
    if (!isViewerMode) {
        broadcastSync();
    }
});

// --- DOCTOR MANAGEMENT ---
function saveDoctors() {
    if (!isViewerMode) {
        localStorage.setItem('alRabeea_doctors', JSON.stringify(doctors));
        broadcastSync();
    }
}

function renderDoctorDropdown() {
    const dataList = document.getElementById('doctorOptions');
    if (!dataList) return;
    dataList.innerHTML = '';
    
    doctors.forEach(doctor => {
        const option = document.createElement('option');
        // If doctor is an object (new format), use name, else use string (old format)
        const docName = typeof doctor === 'string' ? doctor : doctor.name;
        option.value = docName;
        dataList.appendChild(option);
    });
}

function renderDoctorsTable() {
    if (!doctorsTableBody) return;
    doctorsTableBody.innerHTML = '';
    
    if (doctors.length === 0) {
        doctorsTableBody.innerHTML = `
            <tr class="empty-row">
                <td colspan="4">لا يوجد أطباء مسجلين.</td>
            </tr>
        `;
        return;
    }
    
    doctors.forEach((doctor, index) => {
        const name = typeof doctor === 'string' ? doctor : doctor.name;
        const phone = typeof doctor === 'string' ? '' : (doctor.phone || '');
        const category = typeof doctor === 'string' ? '' : (doctor.category || '');
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${name}</strong></td>
            <td style="direction: ltr; text-align: right;">${phone}</td>
            <td>${category}</td>
            <td class="no-print">
                <button type="button" class="btn-icon btn-icon-edit" onclick="editDoctorDetails(${index})" title="تعديل"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="btn-icon btn-icon-delete" onclick="deleteDoctorDetails(${index})" title="حذف"><i class="fa-solid fa-trash"></i></button>
            </td>
        `;
        doctorsTableBody.appendChild(tr);
    });
}

window.editDoctorDetails = function(index) {
    const doctor = doctors[index];
    docModalNameInput.value = typeof doctor === 'string' ? doctor : doctor.name;
    docModalPhoneInput.value = typeof doctor === 'string' ? '' : (doctor.phone || '');
    docModalCategoryInput.value = typeof doctor === 'string' ? '' : (doctor.category || '');
    
    if (editingDoctorIndexInput) editingDoctorIndexInput.value = index;
    
    if (saveDoctorBtn) {
        saveDoctorBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> تحديث بيانات الطبيب';
        saveDoctorBtn.classList.remove('btn-primary');
        saveDoctorBtn.classList.add('btn-success');
    }
    if (cancelEditDoctorBtn) cancelEditDoctorBtn.style.display = 'inline-block';
};

window.deleteDoctorDetails = function(index) {
    const doctor = doctors[index];
    const name = typeof doctor === 'string' ? doctor : doctor.name;
    
    if (confirm(`هل أنت متأكد من حذف الطبيب ${name}؟`)) {
        doctors.splice(index, 1);
        saveDoctors();
        renderDoctorDropdown();
        renderDoctorsTable();
        
        if (editingDoctorIndexInput && editingDoctorIndexInput.value == index) {
            cancelDoctorEdit();
        }
    }
};

function cancelDoctorEdit() {
    if (addDoctorModalForm) addDoctorModalForm.reset();
    if (editingDoctorIndexInput) editingDoctorIndexInput.value = '';
    if (saveDoctorBtn) {
        saveDoctorBtn.innerHTML = '<i class="fa-solid fa-plus"></i> إضافة وحفظ المحتوى';
        saveDoctorBtn.classList.remove('btn-success');
        saveDoctorBtn.classList.add('btn-primary');
    }
    if (cancelEditDoctorBtn) cancelEditDoctorBtn.style.display = 'none';
}

if (cancelEditDoctorBtn) {
    cancelEditDoctorBtn.addEventListener('click', cancelDoctorEdit);
}

// Modal Logic
if (openDoctorModalBtn) {
    openDoctorModalBtn.addEventListener('click', () => {
        doctorModal.style.display = 'block';
        if (typeof renderDoctorsTable === 'function') renderDoctorsTable();
        docModalNameInput.focus();
    });
}

if (closeDoctorModalBtn) {
    closeDoctorModalBtn.addEventListener('click', () => {
        doctorModal.style.display = 'none';
        if (typeof cancelDoctorEdit === 'function') cancelDoctorEdit();
    });
}

window.addEventListener('click', (e) => {
    if (e.target === doctorModal) {
        doctorModal.style.display = 'none';
        if (typeof cancelDoctorEdit === 'function') cancelDoctorEdit();
    }
});

if (addDoctorModalForm) {
    addDoctorModalForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const docName = docModalNameInput.value.trim();
        const docPhone = docModalPhoneInput.value.trim();
        const docCategory = docModalCategoryInput.value.trim();
        const editingIndex = editingDoctorIndexInput ? editingDoctorIndexInput.value : '';
        
        // Check if exists (handle both string and object formats)
        const exists = doctors.some((d, idx) => {
            if (editingIndex !== '' && idx == editingIndex) return false; // Ignore current if editing
            if (typeof d === 'string') return d === docName;
            return d.name === docName;
        });

        if (docName && !exists) {
            let isEditing = false;
            if (editingIndex !== '') {
                // Update existing
                doctors[editingIndex] = {
                    name: docName,
                    phone: docPhone,
                    category: docCategory
                };
                isEditing = true;
                cancelDoctorEdit();
            } else {
                // Add new
                doctors.push({
                    name: docName,
                    phone: docPhone,
                    category: docCategory
                });
                addDoctorModalForm.reset();
                if (selectDoctor) selectDoctor.value = docName;
            }
            
            saveDoctors();
            renderDoctorDropdown();
            if (typeof renderDoctorsTable === 'function') renderDoctorsTable();
            
            // Show brief success feedback
            if (saveDoctorBtn) {
                const origText = saveDoctorBtn.innerHTML;
                const origClass = saveDoctorBtn.className;
                saveDoctorBtn.innerHTML = '<i class="fa-solid fa-check"></i> ' + (isEditing ? 'تم التحديث بنجاح' : 'تم الحفظ بنجاح');
                saveDoctorBtn.className = 'btn btn-success';
                
                setTimeout(() => {
                    saveDoctorBtn.innerHTML = origText;
                    saveDoctorBtn.className = origClass;
                }, 1500);
            }
        } else if (exists) {
            alert('اسم الطبيب موجود مسبقاً.');
        }
    });
}


// --- PATIENT MANAGEMENT ---
function saveDailyRecords() {
    if (!isViewerMode) {
        localStorage.setItem(`alRabeea_records_${currentRecordsDate}`, JSON.stringify(dailyRecords));
        broadcastSync();
    }
}

function renderTable() {
    recordsTableBody.innerHTML = '';
    
    const searchInput = document.getElementById('patientSearchInput');
    const searchTerm = searchInput ? searchInput.value.trim().toLowerCase() : '';
    
    let recordsToRender = dailyRecords;
    if (searchTerm !== '') {
        recordsToRender = dailyRecords.filter(r => r.patientName.toLowerCase().includes(searchTerm));
    }
    
    if (recordsToRender.length === 0) {
        recordsTableBody.innerHTML = `
            <tr class="empty-row">
                <td colspan="5">لا يوجد سجلات ${searchTerm !== '' ? 'مطابقة للبحث' : 'لهذا اليوم بعد'}.</td>
            </tr>
        `;
        return;
    }
    
    // Group records by doctor
    const groupedRecords = {};
    recordsToRender.forEach(record => {
        if (!groupedRecords[record.doctor]) {
            groupedRecords[record.doctor] = [];
        }
        groupedRecords[record.doctor].push(record);
    });
    
    // Render by group
    for (const [doctorName, patients] of Object.entries(groupedRecords)) {
        // Create Doctor Header Row
        const docRow = document.createElement('tr');
        docRow.className = 'doctor-group-row';
        docRow.innerHTML = `
            <td colspan="5"><i class="fa-solid fa-user-doctor" style="margin-left: 8px;"></i> الطبيب: ${doctorName}</td>
        `;
        recordsTableBody.appendChild(docRow);
        
        // Create Patient Rows
        patients.forEach((record, idx) => {
            // Find global index for editing/deleting based on ID if we had one, but we'll use array indexOf for simplicity
            const globalIndex = dailyRecords.indexOf(record);
            
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${record.patientName}</strong></td>
                <td>${record.age} ${record.ageUnit || 'سنة'}</td>
                <td>${record.room}</td>
                <td style="direction: ltr; text-align: right;">${record.time}</td>
                <td class="no-print">
                    <button class="btn-icon btn-icon-edit" onclick="editRecord(${globalIndex})" title="تعديل"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn-icon btn-icon-delete" onclick="deleteRecord(${globalIndex})" title="حذف"><i class="fa-solid fa-trash"></i></button>
                </td>
            `;
            recordsTableBody.appendChild(tr);
        });
    }
}

// Edit Record Function
window.editRecord = function(index) {
    const record = dailyRecords[index];
    
    // Fill the form fields with the record's data
    const selectDoctor = document.getElementById('selectDoctor');
    const patientNameInput = document.getElementById('patientName');
    const patientAgeInput = document.getElementById('patientAge');
    const roomNumberInput = document.getElementById('roomNumber');
    
    selectDoctor.value = record.doctor;
    patientNameInput.value = record.patientName;
    patientAgeInput.value = record.age;
    roomNumberInput.value = record.room;
    document.getElementById('ageUnitMonths').checked = (record.ageUnit === 'شهر');
    
    editingRecordIndex = index;
    
    // Visual cue for editing mode
    const submitBtn = document.querySelector('#patientEntryForm button[type="submit"]');
    submitBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> تحديث السجل';
    submitBtn.classList.remove('btn-success');
    submitBtn.classList.add('btn-primary');
    
    // Scroll smoothly to the form
    document.querySelector('.patient-entry-card').scrollIntoView({ behavior: 'smooth' });
};

// Delete Record Function
window.deleteRecord = function(index) {
    const record = dailyRecords[index];
    if (confirm(`هل أنت متأكد من حذف المريض ${record.patientName} نهائياً من الجدول؟`)) {
        // Only remove bed occupancy if they were occupying it
        if (roomState[record.room]) {
            roomState[record.room].occupants = roomState[record.room].occupants.filter(oid => oid !== record.id);
            saveRoomState();
        }
        
        dailyRecords.splice(index, 1);
        saveDailyRecords();
        renderTable();
    }
};

patientEntryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const selectDoctor = document.getElementById('selectDoctor');
    const patientNameInput = document.getElementById('patientName');
    const patientAgeInput = document.getElementById('patientAge');
    const roomNumberInput = document.getElementById('roomNumber');
    
    const doctor = selectDoctor.value.trim();
    const name = patientNameInput.value.trim();
    const age = patientAgeInput.value.trim();
    const isMonths = document.getElementById('ageUnitMonths').checked;
    const ageUnit = isMonths ? 'شهر' : 'سنة';
    const room = roomNumberInput.value.trim();
    
    if (!doctor || !name || !age || !room) {
        alert('الرجاء إكمال كافة البيانات!');
        return;
    }
    
    if (editingRecordIndex !== null) {
        // Update existing record
        const oldRecord = dailyRecords[editingRecordIndex];
        const oldRoom = oldRecord.room;
        
        if (oldRoom !== room) {
            // Free from old room
            if (roomState[oldRoom]) {
                roomState[oldRoom].occupants = roomState[oldRoom].occupants.filter(oid => oid !== oldRecord.id);
            }
            // Add to new room
            if (roomState[room]) {
                roomState[room].occupants.push(oldRecord.id);
            }
            saveRoomState();
        }

        dailyRecords[editingRecordIndex].doctor = doctor;
        dailyRecords[editingRecordIndex].patientName = name;
        dailyRecords[editingRecordIndex].age = age;
        dailyRecords[editingRecordIndex].ageUnit = ageUnit;
        dailyRecords[editingRecordIndex].room = room;
        
        editingRecordIndex = null;
        
        // Reset visual cue
        const submitBtn = document.querySelector('#patientEntryForm button[type="submit"]');
        submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> تسجيل وإضافة للجدول';
        submitBtn.classList.add('btn-success');
        submitBtn.classList.remove('btn-primary');
    } else {
        // Add new record
        const now = new Date();
        const newRecord = {
            id: Date.now().toString(),
            doctor: doctor,
            patientName: name,
            age: age,
            ageUnit: ageUnit,
            room: room,
            time: getDisplayTime(now),
            status: 'pending_entry_payment',
            tests: []
        };
        
        if (roomState[room]) {
            roomState[room].occupants.push(newRecord.id);
            saveRoomState();
        }
        
        dailyRecords.push(newRecord);
        if (socket && !isViewerMode) socket.emit('new_patient');
    }
    
    saveDailyRecords();
    renderTable();
    
    // Reset fields
    patientNameInput.value = '';
    patientAgeInput.value = '';
    roomNumberInput.value = '';
    document.getElementById('ageUnitMonths').checked = false;
    patientNameInput.focus();
});


// --- BUTTON ACTIONS ---
printBtn.addEventListener('click', () => {
    const now = new Date();
    printDateTime.textContent = `${getDisplayDate(now)} - ${getDisplayTime(now)}`;
    window.print();
});

// --- USER MANAGEMENT & LOGOUT ---
const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
        try {
            await fetch('/api/logout', { method: 'POST' });
        } catch(e) {}
        window.location.href = '/login.html';
    });
}

const usersModal = document.getElementById('usersModal');
const openUsersModalBtn = document.getElementById('openUsersModalBtn');
const closeUsersModalBtn = document.querySelector('.close-users-modal');
const addUserForm = document.getElementById('addUserForm');
const usersTableBody = document.querySelector('#usersTable tbody');

let systemUsers = [];

if (openUsersModalBtn) {
    openUsersModalBtn.addEventListener('click', () => {
        usersModal.style.display = 'block';
        fetchUsers();
    });
}

if (closeUsersModalBtn) {
    closeUsersModalBtn.addEventListener('click', () => {
        usersModal.style.display = 'none';
        cancelUserEdit();
    });
}

window.addEventListener('click', (e) => {
    if (e.target === usersModal) {
        usersModal.style.display = 'none';
        cancelUserEdit();
    }
});

async function fetchUsers() {
    try {
        const res = await fetch('/api/users');
        if (res.ok) {
            systemUsers = await res.json();
            renderUsersTable();
        }
    } catch (e) {
        console.error("Failed to fetch users", e);
    }
}

function renderUsersTable() {
    if (!usersTableBody) return;
    usersTableBody.innerHTML = '';
    
    if (systemUsers.length === 0) {
        usersTableBody.innerHTML = `<tr class="empty-row"><td colspan="4">لا يوجد مستخدمين.</td></tr>`;
        return;
    }
    
    const roleNames = {
        'admin': 'مدير',
        'doctor': 'طبيب',
        'resident': 'طبيب مقيم',
        'lab': 'مختبر',
        'accountant': 'محاسب',
        'operations': 'عمليات'
    };
    
    systemUsers.forEach(user => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${user.name}</strong></td>
            <td dir="ltr">${user.username}</td>
            <td><span style="background:#e2e8f0; padding:4px 8px; border-radius:12px; font-size:0.85rem; font-weight: bold; color: var(--text-dark);">${roleNames[user.role] || user.role}</span></td>
            <td>
                <button type="button" class="btn-icon btn-icon-edit" onclick="editUser('${user.id}')" title="تعديل"><i class="fa-solid fa-pen"></i></button>
                ${user.id !== '1' ? `<button type="button" class="btn-icon btn-icon-delete" onclick="deleteUser('${user.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button>` : ''}
            </td>
        `;
        usersTableBody.appendChild(tr);
    });
}

if (addUserForm) {
    addUserForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('editingUserId').value;
        const name = document.getElementById('userNameInput').value.trim();
        const username = document.getElementById('userUsernameInput').value.trim();
        const password = document.getElementById('userPasswordInput').value;
        const role = document.getElementById('userRoleInput').value;
        
        const payload = { name, username, role };
        if (password) payload.password = password;
        
        try {
            const url = id ? `/api/users/${id}` : '/api/users';
            const method = id ? 'PUT' : 'POST';
            
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (data.success) {
                fetchUsers();
                const saveBtn = document.getElementById('saveUserBtn');
                const origText = saveBtn.innerHTML;
                saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> ' + (id ? 'تم التحديث' : 'تم الحفظ');
                saveBtn.classList.add('btn-success');
                saveBtn.classList.remove('btn-primary');
                setTimeout(() => {
                    saveBtn.innerHTML = '<i class="fa-solid fa-plus"></i> إضافة وحفظ';
                    saveBtn.classList.remove('btn-success');
                    saveBtn.classList.add('btn-primary');
                    cancelUserEdit();
                }, 1500);
            } else {
                alert(data.message || 'حدث خطأ أثناء الحفظ');
            }
        } catch (e) {
            alert('حدث خطأ في الاتصال بالخادم');
        }
    });
}

window.editUser = function(id) {
    const user = systemUsers.find(u => u.id === id);
    if (!user) return;
    
    document.getElementById('editingUserId').value = user.id;
    document.getElementById('userNameInput').value = user.name || '';
    document.getElementById('userUsernameInput').value = user.username || '';
    document.getElementById('userPasswordInput').value = '';
    document.getElementById('userPasswordInput').placeholder = 'اتركه فارغاً للاحتفاظ بكلمة المرور الحالية';
    document.getElementById('userPasswordInput').required = false;
    document.getElementById('userRoleInput').value = user.role || 'doctor';
    
    const saveBtn = document.getElementById('saveUserBtn');
    saveBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> تحديث المستخدم';
    saveBtn.className = 'btn btn-success';
    document.getElementById('cancelEditUserBtn').style.display = 'inline-block';
};

window.deleteUser = async function(id) {
    if (confirm('هل أنت متأكد من حذف هذا المستخدم؟')) {
        try {
            const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                fetchUsers();
            } else {
                alert(data.message || 'فشل الحذف');
            }
        } catch(e) {
            alert('حدث خطأ في الاتصال بالخادم');
        }
    }
};

function cancelUserEdit() {
    if (addUserForm) {
        addUserForm.reset();
        document.getElementById('editingUserId').value = '';
        document.getElementById('userPasswordInput').required = true;
        document.getElementById('userPasswordInput').placeholder = 'كلمة المرور';
        
        const saveBtn = document.getElementById('saveUserBtn');
        saveBtn.innerHTML = '<i class="fa-solid fa-plus"></i> إضافة وحفظ';
        saveBtn.className = 'btn btn-primary';
        document.getElementById('cancelEditUserBtn').style.display = 'none';
    }
}

// Run Init
const patientSearchInput = document.getElementById('patientSearchInput');
if (patientSearchInput) {
    patientSearchInput.addEventListener('input', renderTable);
}

init();
