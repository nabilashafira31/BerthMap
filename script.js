// ================================================================
// 1. IMPORT LIBRARY FIREBASE (Wajib Paling Atas)
// ================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// ================================================================
// 2. KONFIGURASI FIREBASE (GANTI BAGIAN INI)
// ================================================================
// Copy dari Firebase Console -> Project Settings -> General -> Your Apps -> Config
const firebaseConfig = {
  apiKey: "AIzaSyAPrc8jIA1LeStYuQUQ17fy4PzXbakn4jA",
  authDomain: "berthmap.firebaseapp.com",
  projectId: "berthmap",
  storageBucket: "berthmap.firebasestorage.app",
  messagingSenderId: "777772412870",
  appId: "1:777772412870:web:222994115760a8375d8cc7",
  measurementId: "G-K9F3W4818E"
};

// Inisialisasi Database
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let shipSchedules = [];
let maintenanceSchedules = [];
let restSchedules = [];

// Variabel untuk menyimpan ID yang sedang diedit
let editingShipId = null;       
let editingMaintenanceId = null;
let editingRestId = null;

let currentStartDate = getStartOfWeek(new Date());
let draggableLineLeft = localStorage.getItem('draggableLinePosition') ? JSON.parse(localStorage.getItem('draggableLinePosition')) : 200;

// Konstanta Ukuran Grid
const KD_MARKERS = Array.from({ length: (650 - 330) / 10 + 1 }, (_, i) => 330 + i * 10);
const HOUR_WIDTH = 25; 
const KD_HEIGHT_UNIT = 40;
const KD_MIN = Math.min(...KD_MARKERS);


const ccLineColors = {
    'CC01': '#d14c62ff', 'CC02': '#0000FF', 'CC03': '#17A2B8', 'CC04': '#b5a02aff'
};


async function initialize() {
    setupEventListeners();
    loadCommLog(); // Log komunikasi tetap pakai localStorage (lebih ringan)
    
    // Tampilkan loading atau pesan di console
    console.log("Sedang mengambil data dari Firebase...");
    await fetchAllData(); 
}

async function fetchAllData() {
    try {
        // A. Ambil Data Kapal
        shipSchedules = [];
        const shipsSnapshot = await getDocs(collection(db, "ships"));
        shipsSnapshot.forEach((doc) => {
            shipSchedules.push({ ...doc.data(), firebaseId: doc.id });
        });

        // B. Ambil Data Maintenance
        maintenanceSchedules = [];
        const maintSnapshot = await getDocs(collection(db, "maintenances"));
        maintSnapshot.forEach((doc) => {
            maintenanceSchedules.push({ ...doc.data(), firebaseId: doc.id });
        });

        // C. Ambil Data Istirahat
        restSchedules = [];
        const restSnapshot = await getDocs(collection(db, "rests"));
        restSnapshot.forEach((doc) => {
            restSchedules.push({ ...doc.data(), firebaseId: doc.id });
        });

        console.log("Data berhasil dimuat!");
        updateDisplay(); // Gambar ulang tampilan
    } catch (error) {
        console.error("Error mengambil data:", error);
        alert("Gagal mengambil data. Pastikan internet lancar dan Config Firebase benar.");
    }
}

function updateDisplay() {
    const weekDatePicker = document.getElementById('week-date-picker');
    if(weekDatePicker) weekDatePicker.value = formatDateForDateInput(currentStartDate);

    drawGrid();
    renderRestTimes();
    renderMaintenance();
    renderShips();
}

// ================================================================
// 5. RENDERING (MENGGAMBAR TAMPILAN)
// ================================================================

function drawGrid() {
    const grid = document.getElementById('grid');
    const yAxis = document.querySelector('.y-axis');
    const xAxis = document.querySelector('.x-axis');
    const hourAxis = document.getElementById('hour-axis');
    const berthLabelsContainer = document.querySelector('.berth-labels-container');
    const berthMapContainer = document.getElementById('berth-map-container');

    // Bersihkan elemen lama
    yAxis.innerHTML = ''; xAxis.innerHTML = ''; hourAxis.innerHTML = ''; berthLabelsContainer.innerHTML = '';
    grid.innerHTML = ''; 

    const totalHours = 24 * 7; 
    const totalGridWidth = totalHours * HOUR_WIDTH; 
    const totalKdSteps = KD_MARKERS.length; 

    // Setup Grid CSS
    grid.style.position = 'relative'; 
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = `repeat(${totalHours}, ${HOUR_WIDTH}px)`;
    grid.style.gridTemplateRows = `repeat(${totalKdSteps}, ${KD_HEIGHT_UNIT}px)`;
    grid.style.height = `${(totalKdSteps) * KD_HEIGHT_UNIT}px`;
    grid.style.width = `${totalGridWidth}px`; 
    
    // Buat Sel Grid (Kotak-kotak)
    for (let row = 0; row < totalKdSteps; row++) {
        for (let col = 0; col < totalHours; col++) {
            const cell = document.createElement('div');
            cell.classList.add('grid-cell');
            grid.appendChild(cell);
        }
    }

    // Garis Pembatas Berth
    const divider = document.createElement('div');
    divider.id = 'berth-divider-line';
    grid.appendChild(divider);

    // Indikator Waktu (Garis Merah)
    const timeIndicator = document.createElement('div');
    timeIndicator.id = 'current-time-indicator';
    grid.appendChild(timeIndicator);

    // Label Y-Axis (KD Meter)
    KD_MARKERS.forEach(kd => {
        const label = document.createElement('div');
        label.className = 'kd-label';
        if (kd === 490) label.classList.add('bold');
        label.textContent = kd;
        label.style.height = `${KD_HEIGHT_UNIT}px`;
        yAxis.appendChild(label);
    });

    // Label Nama Berth (Kiri)
    const berths = [
        { name: 'BERTH 2', startKd: 330, endKd: 490, ccs: ['CC04', 'CC03'] },
        { name: 'BERTH 1', startKd: 490, endKd: 650, ccs: ['CC02', 'CC01'] }
    ];

    berths.forEach(berth => {
        const container = document.createElement('div');
        container.className = 'berth-label-container';
        const kdStepHeight = KD_HEIGHT_UNIT / (KD_MARKERS[1] - KD_MARKERS[0]); 
        const top = (berth.startKd - KD_MIN) * kdStepHeight;
        const height = (berth.endKd - berth.startKd) * kdStepHeight;
        
        container.style.top = `${top}px`;
        container.style.height = `${height}px`;

        const wrapper = document.createElement('div');
        wrapper.className = 'berth-label'; 
        wrapper.style.display = 'flex';
        wrapper.style.flexDirection = 'row'; 
        wrapper.style.width = `${height}px`; 
        wrapper.style.justifyContent = 'space-evenly'; 
        wrapper.style.alignItems = 'center'; 

        const ccTop = document.createElement('div');
        ccTop.textContent = berth.ccs[1]; ccTop.style.color = ccLineColors[berth.ccs[1]];
        
        const nameEl = document.createElement('div');
        nameEl.textContent = berth.name; nameEl.style.fontWeight = 'bold'; nameEl.style.fontSize = '1.1em';
        
        const ccBot = document.createElement('div');
        ccBot.textContent = berth.ccs[0]; ccBot.style.color = ccLineColors[berth.ccs[0]];

        wrapper.appendChild(ccTop); wrapper.appendChild(nameEl); wrapper.appendChild(ccBot);
        container.appendChild(wrapper);
        berthLabelsContainer.appendChild(container);
    });

    // X-Axis (Hari dan Jam)
    document.querySelector('.grid-container').style.width = `${totalGridWidth}px`;
    xAxis.style.width = `${totalGridWidth}px`;

    const currentDay = new Date(currentStartDate);
    for (let i = 0; i < 7; i++) {
        const dayLabel = document.createElement('div');
        dayLabel.className = 'day-label';
        dayLabel.textContent = currentDay.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long' });
        dayLabel.style.width = `${24 * HOUR_WIDTH}px`;
        xAxis.appendChild(dayLabel);

        for (let h = 0; h < 24; h += 2) { 
            const hourLabel = document.createElement('div');
            hourLabel.className = 'hour-label';
            hourLabel.textContent = h.toString().padStart(2, '0');
            hourLabel.style.width = `${2 * HOUR_WIDTH}px`; 
            hourAxis.appendChild(hourLabel);
        }
        currentDay.setDate(currentDay.getDate() + 1);
    }

    // Posisi Garis Pembatas Berth
    const kdStepHeight = KD_HEIGHT_UNIT / (KD_MARKERS[1] - KD_MARKERS[0]); 
    const topPosition = (490 - KD_MIN) * kdStepHeight;
    divider.style.top = `${topPosition - 1}px`; 

    // Aktifkan Dragging untuk Garis Merah
    if (timeIndicator) {
        timeIndicator.style.left = `${draggableLineLeft}px`;
        makeLineDraggable(timeIndicator);
    }
}

function renderShips() {
    const grid = document.getElementById('grid');
    grid.querySelectorAll('.ship-wrapper').forEach(el => el.remove());

    const weekStart = new Date(currentStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const MAX_GRID_WIDTH = 7 * 24 * HOUR_WIDTH; 

    const visibleShips = shipSchedules.filter(ship => {
        if (!ship.etaTime || !ship.endTime) return false;
        const shipETA = new Date(ship.etaTime);
        const shipETD = new Date(ship.endTime);
        return shipETA < weekEnd && shipETD > weekStart;
    });

    visibleShips.forEach((ship) => {
        const eta = new Date(ship.etaTime);
        const etb = new Date(ship.startTime);
        const etc = ship.etcTime ? new Date(ship.etcTime) : null;
        const etd = new Date(ship.endTime);

        if (isNaN(eta) || isNaN(etb) || isNaN(etd)) return;

        const getHoursSinceWeekStart = (date) => (date.getTime() - weekStart.getTime()) / (1000 * 60 * 60);
        
        let rawLeft = getHoursSinceWeekStart(eta) * HOUR_WIDTH;
        let rawWidth = ((etd.getTime() - eta.getTime()) / (1000 * 60 * 60)) * HOUR_WIDTH;
        rawWidth = Math.max(rawWidth, HOUR_WIDTH / 2); 

        let finalLeft = Math.max(0, rawLeft);
        let leftCropAmount = finalLeft - rawLeft;
        let rightEdge = Math.min(MAX_GRID_WIDTH, rawLeft + rawWidth);
        let finalWidth = rightEdge - finalLeft;
        if (finalWidth <= 0) return;

        const kdUnitPx = KD_HEIGHT_UNIT / (KD_MARKERS[1] - KD_MARKERS[0]);
        const top = (ship.berthLocation - KD_MIN) * kdUnitPx;
        const calculatedHeight = ship.length * kdUnitPx;
        const height = Math.max(calculatedHeight, KD_HEIGHT_UNIT / 2); 
        const finalTop = Math.max(top, 0);

        let rawContentLeft = ((etb.getTime() - eta.getTime()) / (1000 * 60 * 60)) * HOUR_WIDTH;
        let rawContentWidth = ((etd.getTime() - etb.getTime()) / (1000 * 60 * 60)) * HOUR_WIDTH;
        let adjustedContentLeft = rawContentLeft - leftCropAmount;
        let finalContentLeft = Math.max(0, adjustedContentLeft);
        let contentCropAmount = finalContentLeft - adjustedContentLeft;
        let finalContentWidth = rawContentWidth - contentCropAmount;
        if (finalContentLeft + finalContentWidth > finalWidth) {
            finalContentWidth = finalWidth - finalContentLeft;
        }
        
        // Logika Logo & Warna
        const company = ship.company ? ship.company.toUpperCase() : 'UNKNOWN';
        let logoUrl = '', companyColor = '#718096';
        switch(company) {
            case 'MERATUS': logoUrl = './MRTS.png'; companyColor = '#001F5B'; break;
            case 'TANTO':   logoUrl = './TANTO.png'; companyColor = '#00AEEF'; break;
            case 'SPIL':    logoUrl = './SPIL.png'; companyColor = '#3BB54A'; break;
            case 'CTP':     logoUrl = './CTP.png'; companyColor = '#B65A0A'; break;
            case 'PPNP':    logoUrl = './PPNP.png'; companyColor = '#FF0000'; break;
            case 'LINE':    logoUrl = './Lines.jpg'; companyColor = '#e38111ff'; break;
            case 'ICON':    logoUrl = './icon.jpg'; companyColor = '#dd15abff'; break;
        }
        const statusColors = {
            "VESSEL ALONGSIDE": "#00c853", "VESSEL ON PLOTTING": "#ffff00",
            "VESSEL ON PLANNING": "#bfbfbf", "VESSEL DEPART": "#9c27b0",
            "CRANE/BERTH MAINTENANCE": "#ffc000",
        };
        const footerColor = statusColors[ship.status] || '#718096';
        
        // Render Garis QCC
        let ccLinesHTML = '';
        const shipQCCs = ship.qccName ? ship.qccName.split(' & ') : [];
        if (shipQCCs.length > 0) {
            let linesContent = '';
            shipQCCs.forEach(qcc => {
                let color = '#333'; 
                if (qcc.includes('01')) color = '#d14c62ff'; 
                else if (qcc.includes('02')) color = '#0000FF'; 
                else if (qcc.includes('03')) color = '#17A2B8'; 
                else if (qcc.includes('04')) color = '#b5a02aff'; 
                linesContent += `<div style="display: flex; flex-direction: column; width: 100%; margin-bottom: 4px;"><span style="color: #333; margin-bottom: 2px;">${qcc}</span><div class="cc-line-item" style="border-top: 2px dashed ${color}; width: 100%; height: 0px;"></div></div>`;
            });
            ccLinesHTML = `<div class="cc-lines-container" style="display: flex; flex-direction: column; width: 100%; margin-top: 5px;">${linesContent}</div>`;
        }

        const bodyTextLines = [
            `${ship.length || '?'}m / ${ship.draft || '?'} / ${ship.destPort || '-'} `,
            `${ship.berthSide || '?'} / ${ship.berthLocation || '?'} / ${ship.nKd || '?'} / ${ship.minKd || '?'}`,
            `${formatDateTime(eta)} /${formatDateTime(etb)} / ${formatDateTime(etc)} / ${formatDateTime(etd)}`,
            `D ${ship.dischargeValue || 0} / L ${ship.loadValue || 0}`,
        ];

        const wrapper = document.createElement('div');
        wrapper.className = 'ship-wrapper';
        wrapper.style.top = `${finalTop}px`;
        wrapper.style.left = `${finalLeft}px`;
        wrapper.style.width = `${finalWidth}px`; 
        wrapper.style.height = `${height}px`;

        wrapper.innerHTML = `
            <div class="ship-content" style="left: ${finalContentLeft}px; width: ${finalContentWidth}px; border-color: ${companyColor};">
                <div class="ship-header">
                    <div class="ship-header-text">
                        <span class="ship-main-title">${company} ${ship.shipName || 'N/A'}</span>
                        <span class="ship-sub-title">${ship.code || 'N/A'}</span>
                    </div>
                    ${logoUrl ? `<img src="${logoUrl}" class="ship-logo" alt="${company} logo" onerror="this.style.display='none';"/>` : ''}
                </div>
                <div class="ship-body">
                    <div>${bodyTextLines.join('\n').trim()}</div>
                    ${ccLinesHTML}
                </div>
            </div>
            <div class="ship-footer" style="background-color: ${footerColor};">
                <span class="footer-left"></span>
                <span class="footer-center">${ship.status || 'N/A'}</span>
                <span class="footer-right">BSH: ${ship.bsh || ''} / ${ship.berthSide || ''}</span>
            </div>
        `;
        
        // EVENT: Double click untuk edit (menggunakan ID Firebase)
        wrapper.addEventListener('dblclick', () => editShip(ship.firebaseId));
        wrapper.title = 'Double click untuk mengedit';
        grid.appendChild(wrapper); 
    });
}

function renderMaintenance() {
    const grid = document.getElementById('grid');
    grid.querySelectorAll('.maintenance-block, .no-vessel-block').forEach(el => el.remove());
    
    const weekStart = new Date(currentStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const MAX_GRID_WIDTH = 7 * 24 * HOUR_WIDTH; 

    const visibleMaintenance = maintenanceSchedules.filter(item => {
        if (!item.startTime || !item.endTime) return false;
        const startTime = new Date(item.startTime);
        const endTime = new Date(item.endTime);
        return startTime < weekEnd && endTime > weekStart;
    });

    visibleMaintenance.forEach((item) => {
        const startTime = new Date(item.startTime);
        const endTime = new Date(item.endTime);
        const getHoursSinceWeekStart = (date) => (date.getTime() - weekStart.getTime()) / (1000 * 60 * 60);

        let rawLeft = getHoursSinceWeekStart(startTime) * HOUR_WIDTH;
        let rawWidth = ((endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60)) * HOUR_WIDTH;
        let finalLeft = Math.max(0, rawLeft);
        let rightEdge = Math.min(MAX_GRID_WIDTH, rawLeft + rawWidth);
        let finalWidth = rightEdge - finalLeft;

        if (finalWidth <= 0) return;

        const kdUnitPx = KD_HEIGHT_UNIT / (KD_MARKERS[1] - KD_MARKERS[0]);
        const top = (item.startKd - KD_MIN) * kdUnitPx;
        const maintenanceLength = Math.max((item.endKd - item.startKd), 10); 
        const height = Math.max(maintenanceLength * kdUnitPx, KD_HEIGHT_UNIT / 2); 
        const finalTop = Math.max(top, 0);

        const block = document.createElement('div');
        block.className = (item.type === 'no-vessel') ? 'no-vessel-block' : 'maintenance-block';
        block.style.top = `${finalTop}px`;
        block.style.left = `${finalLeft}px`;
        block.style.width = `${finalWidth}px`;
        block.style.height = `${height}px`;
        
        if (item.type === 'no-vessel') {
            block.innerHTML = `<span>No Vessel<br>Free for Maintenance</span>`; 
            block.title = `Area Kosong: ${item.keterangan}`;
        } else {
            block.textContent = item.keterangan;
            block.title = `Maintenance: ${item.keterangan}`;
        }
        
        // Edit dengan ID Firebase
        block.addEventListener('dblclick', () => editMaintenance(item.firebaseId));
        grid.appendChild(block);
    });
}

function renderRestTimes() {
    const grid = document.getElementById('grid');
    grid.querySelectorAll('.rest-block').forEach(el => el.remove());
    const weekStart = new Date(currentStartDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const MAX_GRID_WIDTH = 7 * 24 * HOUR_WIDTH; 

    const visibleRestTimes = restSchedules.filter(item => {
         if (!item.startTime || !item.endTime) return false;
        const startTime = new Date(item.startTime);
        const endTime = new Date(item.endTime);
        return startTime < weekEnd && endTime > weekStart;
    });
    visibleRestTimes.forEach(item => {
        const startTime = new Date(item.startTime);
        const endTime = new Date(item.endTime);
        const getHoursSinceWeekStart = (date) => (date.getTime() - weekStart.getTime()) / (1000 * 60 * 60);
        
        let rawLeft = getHoursSinceWeekStart(startTime) * HOUR_WIDTH;
        let rawWidth = ((endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60)) * HOUR_WIDTH;
        let finalLeft = Math.max(0, rawLeft);
        let rightEdge = Math.min(MAX_GRID_WIDTH, rawLeft + rawWidth);
        let finalWidth = rightEdge - finalLeft;

        if (finalWidth <= 0) return;

        const block = document.createElement('div');
        block.className = 'rest-block';
        block.style.top = '0px';
        block.style.height = grid.style.height; 
        block.style.left = `${finalLeft}px`;
        block.style.width = `${finalWidth}px`;
        block.textContent = item.keterangan || 'BREAK';
        block.title = `${item.keterangan} (Double click untuk mengedit)`;
        block.addEventListener('dblclick', () => editRestTime(item.firebaseId));
        grid.appendChild(block);
    });
}

// ================================================================
// 6. EVENT LISTENERS (INTERAKSI USER)
// ================================================================

function setupEventListeners() {
    // Navigasi Tanggal
    document.getElementById('prev-week-btn').addEventListener('click', () => { currentStartDate.setDate(currentStartDate.getDate() - 7); updateDisplay(); });
    document.getElementById('next-week-btn').addEventListener('click', () => { currentStartDate.setDate(currentStartDate.getDate() + 7); updateDisplay(); });
    document.getElementById('week-date-picker').addEventListener('change', (e) => {
        if (!e.target.value) { currentStartDate = getStartOfWeek(new Date()); } 
        else { const parts = e.target.value.split('-'); currentStartDate = new Date(parts[0], parts[1] - 1, parts[2]); }
        updateDisplay(); 
    });

    // --- FORM KAPAL ---
    const shipModal = document.getElementById('ship-modal');
    const shipForm = document.getElementById('ship-form');
    
    document.getElementById('add-ship-btn').addEventListener('click', () => {
        editingShipId = null; // Reset ID agar jadi mode Tambah
        shipForm.reset();
        document.getElementById('modal-title').textContent = 'Tambah Jadwal Kapal';
        shipForm.querySelector('button[type="submit"]').textContent = 'Submit';
        shipForm.classList.remove('edit-mode');
        shipModal.style.display = 'block';
    });

    shipModal.querySelector('.close-btn').addEventListener('click', () => shipModal.style.display = 'none');

    // Submit Form Kapal ke Firebase
    shipForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // Ambil data form
        const formData = new FormData(shipForm);
        const data = Object.fromEntries(formData.entries());
        
        // Format Angka & Checkbox
        data.length = parseFloat(data.length);
        data.draft = parseFloat(data.draft);
        data.berthLocation = parseInt(data.berthLocation, 10);
        data.nKd = parseInt(data.nKd, 10);
        data.minKd = parseInt(data.minKd, 10);
        data.loadValue = parseInt(data.loadValue, 10) || 0;
        data.dischargeValue = parseInt(data.dischargeValue, 10) || 0;
        const qccCheckboxes = document.querySelectorAll('#qcc-checkbox-group input[type="checkbox"]:checked');
        data.qccName = Array.from(qccCheckboxes).map(cb => cb.value).join(' & ');

        // Efek Loading Tombol
        const btn = shipForm.querySelector('button[type="submit"]');
        const oldText = btn.textContent;
        btn.textContent = "Menyimpan...";
        btn.disabled = true;

        try {
            if (editingShipId) {
                // UPDATE (Jika sedang edit)
                await updateDoc(doc(db, "ships", editingShipId), data);
            } else {
                // ADD (Jika data baru)
                await addDoc(collection(db, "ships"), data);
            }
            
            await fetchAllData(); // Refresh data
            shipModal.style.display = 'none';
        } catch (err) {
            alert("Error menyimpan: " + err.message);
        } finally {
            btn.textContent = oldText;
            btn.disabled = false;
        }
    });

    // Hapus Kapal
    document.getElementById('delete-ship-btn').addEventListener('click', async () => {
        if (editingShipId && confirm('Hapus kapal ini dari database?')) {
            await deleteDoc(doc(db, "ships", editingShipId));
            await fetchAllData();
            shipModal.style.display = 'none';
        }
    });

    // --- FORM MAINTENANCE ---
    const maintModal = document.getElementById('maintenance-modal');
    const maintForm = document.getElementById('maintenance-form');
    document.getElementById('add-maintenance-btn').addEventListener('click', () => {
        editingMaintenanceId = null;
        maintForm.reset();
        document.getElementById('maintenance-modal-title').textContent = 'Tambah Maintenance';
        maintForm.querySelector('button[type="submit"]').textContent = 'Submit';
        maintForm.classList.remove('edit-mode');
        maintModal.style.display = 'block';
    });
    maintModal.querySelector('.close-btn').addEventListener('click', () => maintModal.style.display = 'none');
    
    maintForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(maintForm);
        const data = Object.fromEntries(formData.entries());
        data.startKd = parseInt(data.startKd, 10);
        data.endKd = parseInt(data.endKd, 10);
        
        try {
            if (editingMaintenanceId) {
                await updateDoc(doc(db, "maintenances", editingMaintenanceId), data);
            } else {
                await addDoc(collection(db, "maintenances"), data);
            }
            await fetchAllData();
            maintModal.style.display = 'none';
        } catch (err) { alert(err.message); }
    });
    document.getElementById('delete-maintenance-btn').addEventListener('click', async () => {
        if(editingMaintenanceId && confirm('Hapus maintenance ini?')) {
            await deleteDoc(doc(db, "maintenances", editingMaintenanceId));
            await fetchAllData();
            maintModal.style.display = 'none';
        }
    });

    // --- FORM REST ---
    const restModal = document.getElementById('rest-modal');
    const restForm = document.getElementById('rest-form');
    document.getElementById('add-rest-btn').addEventListener('click', () => {
        editingRestId = null;
        restForm.reset();
        document.getElementById('rest-modal-title').textContent = 'Tambah Istirahat';
        restForm.querySelector('button[type="submit"]').textContent = 'Submit';
        restForm.classList.remove('edit-mode');
        restModal.style.display = 'block';
    });
    restModal.querySelector('.close-btn').addEventListener('click', () => restModal.style.display = 'none');
    restForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(restForm);
        const data = Object.fromEntries(formData.entries());
        try {
            if(editingRestId) {
                await updateDoc(doc(db, "rests", editingRestId), data);
            } else {
                await addDoc(collection(db, "rests"), data);
            }
            await fetchAllData();
            restModal.style.display = 'none';
        } catch(err){ alert(err.message); }
    });
    document.getElementById('delete-rest-btn').addEventListener('click', async () => {
        if(editingRestId && confirm('Hapus data istirahat ini?')) {
            await deleteDoc(doc(db, "rests", editingRestId));
            await fetchAllData();
            restModal.style.display = 'none';
        }
    });

    // Clear Data (Hanya untuk Admin - menghapus LocalStorage CommLog)
    document.getElementById('clear-data-btn').addEventListener('click', async () => {
        if(confirm("Hapus Communication Log di komputer ini? (Data kapal di Database tetap aman)")) {
            localStorage.removeItem('communicationLogData');
            updateDisplay();
            // Reload tabel manual
            document.querySelectorAll('#comm-log-table td[contenteditable="true"]').forEach(c => c.textContent = '');
        }
    });

    // PDF Export Logic
    document.querySelectorAll('.pdf-option-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            exportToPDF(e.target.dataset.type);
        });
    });
    document.getElementById('export-pdf-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const div = document.getElementById('pdf-options');
        div.style.display = div.style.display === 'block' ? 'none' : 'block';
    });
    window.onclick = (e) => {
        if (!e.target.matches('#export-pdf-btn')) {
            document.getElementById('pdf-options').style.display = 'none';
        }
    };
    
    // Simpan Communication Log saat diketik
    document.querySelectorAll('#comm-log-table td[contenteditable="true"]').forEach(cell => {
        cell.addEventListener('input', saveCommLog);
    });
}

// ================================================================
// 7. HELPER FUNCTIONS (EDITING, FORMATTING, DLL)
// ================================================================

// Agar bisa dipanggil dari event listener dinamis
function editShip(id) {
    editingShipId = id;
    const ship = shipSchedules.find(s => s.firebaseId === id);
    if (!ship) return;
    
    const form = document.getElementById('ship-form');
    // Isi Form dengan data lama
    form.elements['company'].value = ship.company;
    form.elements['shipName'].value = ship.shipName;
    form.elements['code'].value = ship.code;
    form.elements['length'].value = ship.length;
    form.elements['draft'].value = ship.draft;
    form.elements['destPort'].value = ship.destPort || '';
    form.elements['berthLocation'].value = ship.berthLocation;
    form.elements['nKd'].value = ship.nKd || '';
    form.elements['minKd'].value = ship.minKd || '';
    form.elements['loadValue'].value = ship.loadValue || 0;
    form.elements['dischargeValue'].value = ship.dischargeValue || 0;
    form.elements['etaTime'].value = formatForInput(ship.etaTime);
    form.elements['startTime'].value = formatForInput(ship.startTime);
    form.elements['etcTime'].value = formatForInput(ship.etcTime);
    form.elements['endTime'].value = formatForInput(ship.endTime);
    form.elements['status'].value = ship.status;
    form.elements['berthSide'].value = ship.berthSide;
    if(form.elements['bsh']) form.elements['bsh'].value = ship.bsh || '';
    
    // Checkboxes
    form.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
    if(ship.qccName) {
        ship.qccName.split(' & ').forEach(val => {
            const cb = form.querySelector(`input[value="${val}"]`);
            if(cb) cb.checked = true;
        });
    }

    document.getElementById('modal-title').textContent = 'Edit Jadwal Kapal';
    form.querySelector('button[type="submit"]').textContent = 'Update';
    form.classList.add('edit-mode');
    document.getElementById('ship-modal').style.display = 'block';
}

function editMaintenance(id) {
    editingMaintenanceId = id;
    const item = maintenanceSchedules.find(m => m.firebaseId === id);
    const form = document.getElementById('maintenance-form');
    if(form.elements['type']) form.elements['type'].value = item.type || 'maintenance';
    form.elements['startKd'].value = item.startKd;
    form.elements['endKd'].value = item.endKd;
    form.elements['startTime'].value = formatForInput(item.startTime);
    form.elements['endTime'].value = formatForInput(item.endTime);
    form.elements['keterangan'].value = item.keterangan;
    
    document.getElementById('maintenance-modal-title').textContent = 'Edit Maintenance';
    form.querySelector('button[type="submit"]').textContent = 'Update';
    form.classList.add('edit-mode');
    document.getElementById('maintenance-modal').style.display = 'block';
}

function editRestTime(id) {
    editingRestId = id;
    const item = restSchedules.find(r => r.firebaseId === id);
    const form = document.getElementById('rest-form');
    form.elements['startTime'].value = formatForInput(item.startTime);
    form.elements['endTime'].value = formatForInput(item.endTime);
    form.elements['keterangan'].value = item.keterangan;
    
    document.getElementById('rest-modal-title').textContent = 'Edit Istirahat';
    form.querySelector('button[type="submit"]').textContent = 'Update';
    form.classList.add('edit-mode');
    document.getElementById('rest-modal').style.display = 'block';
}

// Utility Formatter
function getStartOfWeek(date) { const d = new Date(date); d.setHours(0, 0, 0, 0); return d; }
function formatDateForDateInput(date) { if (!date) return ''; const d = new Date(date); const pad = (n) => n.toString().padStart(2, '0'); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function formatDateTime(date) { if (!date) return '-'; const d = new Date(date); return `${d.getDate()} / ${d.getHours().toString().padStart(2,'0')}${d.getMinutes().toString().padStart(2,'0')}`; }
function formatForInput(date) { if (!date) return ''; const d = new Date(date); const pad = (n) => n.toString().padStart(2, '0'); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function formatDate(date) { return new Date(date).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }); }
function formatDateForPDF(d) { return d.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }); }

// Communication Log (Local Storage)
function saveCommLog() {
    const rows = document.querySelectorAll('#comm-log-table tbody tr');
    const data = [];
    rows.forEach(row => {
        const cells = row.querySelectorAll('td[contenteditable="true"]');
        if (cells.length === 6) {
            data.push({
                dateTime: cells[0].textContent, petugas: cells[1].textContent,
                stakeholder: cells[2].textContent, pic: cells[3].textContent,
                remark: cells[4].textContent, commChannel: cells[5].textContent
            });
        }
    });
    localStorage.setItem('communicationLogData', JSON.stringify(data));
}
function loadCommLog() {
    const data = JSON.parse(localStorage.getItem('communicationLogData'));
    if (!data) return;
    const rows = document.querySelectorAll('#comm-log-table tbody tr');
    rows.forEach((row, index) => {
        if (!data[index]) return;
        const cells = row.querySelectorAll('td[contenteditable="true"]');
        if (cells.length === 6) {
            cells[0].textContent = data[index].dateTime; cells[1].textContent = data[index].petugas;
            cells[2].textContent = data[index].stakeholder; cells[3].textContent = data[index].pic;
            cells[4].textContent = data[index].remark; cells[5].textContent = data[index].commChannel;
        }
    });
}

// Fitur Drag Garis Merah
function makeLineDraggable(line) {
    let isDragging = false, initialX, initialLeft;
    line.addEventListener('mousedown', (e) => { e.preventDefault(); isDragging = true; initialX = e.clientX; initialLeft = line.offsetLeft; document.addEventListener('mousemove', onDrag); document.addEventListener('mouseup', onDragEnd); });
    function onDrag(e) { if (!isDragging) return; const dx = e.clientX - initialX; let newLeft = Math.max(0, Math.min(initialLeft + dx, document.getElementById('grid').scrollWidth - line.offsetWidth)); line.style.left = `${newLeft}px`; draggableLineLeft = newLeft; }
    function onDragEnd() { isDragging = false; document.removeEventListener('mousemove', onDrag); document.removeEventListener('mouseup', onDragEnd); localStorage.setItem('draggableLinePosition', JSON.stringify(draggableLineLeft)); }
}

// ================================================================
// 8. EXPORT PDF
// ================================================================
async function exportToPDF(type = 'weekly') {
    const { jsPDF } = window.jspdf;
    const pdfHeader = document.getElementById('pdf-header');
    const pelindoLogoInHeader = pdfHeader.querySelector('.pdf-logo');
    const mainHeader = document.querySelector('.main-header');
    const berthMapContainer = document.getElementById('berth-map-container');
    const legendsScrollContainer = document.querySelector('.legends-scroll-container');
    const exportBtn = document.getElementById('export-pdf-btn');
    const pdfOptions = document.getElementById('pdf-options');
    const gridScroll = document.querySelector('.grid-scroll-container');
    const yAxisColumn = document.querySelector('.y-axis-column');
    const gridContainer = document.querySelector('.grid-container');
    const legendsWrapper = document.querySelector('.bottom-legends-wrapper');
    const currentTimeIndicatorPDF = document.getElementById('current-time-indicator');
    const berthDividerLinePDF = document.getElementById('berth-divider-line');

    const originalBtnHTML = exportBtn.innerHTML;
    exportBtn.disabled = true;
    exportBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Proses...';
    pdfOptions.style.display = 'none';

    if (pelindoLogoInHeader) pelindoLogoInHeader.crossOrigin = "anonymous";
    mainHeader.classList.add('hide-for-pdf'); 

    // Hack Text Vertical
    const restBlocks = document.querySelectorAll('.rest-block');
    const originalRestBlockHTML = []; 
    restBlocks.forEach(block => {
        originalRestBlockHTML.push(block.innerHTML); 
        const text = block.textContent.trim();
        if (text) {
            const stackedText = text.split('').join('<br>'); 
            block.innerHTML = stackedText;
            block.classList.add('pdf-vertical-text-hack'); 
        }
    });

    const oldStyles = {
        headerWidth: pdfHeader.style.width,
        mapWidth: berthMapContainer.style.width,
        legendsWidth: legendsScrollContainer.style.width,
        gridOverflow: gridScroll.style.overflowX,
        gridScrollLeft: gridScroll.scrollLeft,
        legendsScrollLeft: legendsScrollContainer.scrollLeft,
        timeIndicatorDisplay: currentTimeIndicatorPDF ? currentTimeIndicatorPDF.style.display : 'none',
        yAxisPos: yAxisColumn ? yAxisColumn.style.position : '',
        yAxisLeft: yAxisColumn ? yAxisColumn.style.left : '',
        yAxisZ: yAxisColumn ? yAxisColumn.style.zIndex : ''
    };

    try {
        let pdfFileName, pdfDateRangeStr;
        let captureWidth;
        const mapFullWidth = gridContainer.scrollWidth + (yAxisColumn ? yAxisColumn.offsetWidth : 0);
        const legendsFullWidth = legendsWrapper.scrollWidth;
        const fullWidth = Math.max(mapFullWidth, legendsFullWidth);

        if (type === 'daily') {
            let today = new Date(currentStartDate);
            let nextDay = new Date(today); nextDay.setDate(today.getDate() + 1);
            pdfDateRangeStr = `${formatDateForPDF(today)} to ${formatDateForPDF(nextDay)}`;
            pdfFileName = `Berth-Allocation-Harian.pdf`;
            captureWidth = (yAxisColumn ? yAxisColumn.offsetWidth : 0) + (2 * 24 * HOUR_WIDTH); 
            gridScroll.style.overflowX = 'hidden';
            gridScroll.scrollLeft = 0;
        } else { 
            let endDate = new Date(currentStartDate); endDate.setDate(currentStartDate.getDate() + 6);
            pdfDateRangeStr = `${formatDate(currentStartDate)} - ${formatDate(endDate)}`;
            pdfFileName = `Berth-Allocation-Mingguan.pdf`;
            captureWidth = fullWidth;
            gridScroll.style.overflowX = 'visible';
        }

        pdfHeader.style.width = `${captureWidth}px`;
        berthMapContainer.style.width = `${captureWidth}px`;
        legendsScrollContainer.style.width = type === 'daily' ? `${legendsFullWidth}px` : `${captureWidth}px`;
        const dateRangeEl = pdfHeader.querySelector('.pdf-date-range');
        if(dateRangeEl) dateRangeEl.textContent = pdfDateRangeStr;
        
        pdfHeader.style.display = 'flex'; 
        if(berthDividerLinePDF) berthDividerLinePDF.style.display = 'block';
        if(currentTimeIndicatorPDF) currentTimeIndicatorPDF.style.display = 'block'; 

        if (type === 'weekly' && yAxisColumn) {
            yAxisColumn.style.position = 'relative'; 
            yAxisColumn.style.left = 'auto';
            yAxisColumn.style.zIndex = '18';
        }
        await new Promise(resolve => setTimeout(resolve, 500)); 

        const options = { scale: 1.5, useCORS: true, logging: false, backgroundColor: '#ffffff' };
        
        const canvasHeader = await html2canvas(pdfHeader, { ...options, width: captureWidth, height: pdfHeader.offsetHeight });
        const canvasMap = await html2canvas(berthMapContainer, { ...options, width: captureWidth, height: berthMapContainer.scrollHeight });
        const canvasLegends = await html2canvas(legendsScrollContainer, { ...options, width: type === 'daily' ? legendsFullWidth : captureWidth, height: legendsScrollContainer.scrollHeight });

        const pdfWidthMM = (canvasMap.width / 1.5 / 96) * 25.4; 
        const totalHeightMM = ((canvasHeader.height + canvasMap.height + canvasLegends.height) / 1.5 / 96) * 25.4;

        const doc = new jsPDF({ orientation: pdfWidthMM > totalHeightMM ? 'landscape' : 'portrait', unit: 'mm', format: [pdfWidthMM, totalHeightMM], compress: true });

        let yOffset = 0;
        [canvasHeader, canvasMap, canvasLegends].forEach(canvas => {
            const h = (canvas.height / 1.5 / 96) * 25.4;
            const w = (canvas.width / 1.5 / 96) * 25.4;
            doc.addImage(canvas.toDataURL('image/jpeg', 0.8), 'JPEG', 0, yOffset, w, h);
            yOffset += h;
        });

        doc.save(pdfFileName);

    } catch (error) {
        console.error("PDF Error:", error);
        alert("Gagal membuat PDF.");
    } finally {
        mainHeader.classList.remove('hide-for-pdf');
        pdfHeader.style.display = 'none';
        
        // Restore Styles
        restBlocks.forEach((block, index) => {
            if (originalRestBlockHTML[index]) block.innerHTML = originalRestBlockHTML[index];
            block.classList.remove('pdf-vertical-text-hack');
        });
        
        pdfHeader.style.width = oldStyles.headerWidth;
        berthMapContainer.style.width = oldStyles.mapWidth;
        legendsScrollContainer.style.width = oldStyles.legendsWidth;
        gridScroll.style.overflowX = oldStyles.gridOverflow;
        gridScroll.scrollLeft = oldStyles.gridScrollLeft;
        legendsScrollContainer.scrollLeft = oldStyles.legendsScrollLeft;
        if(currentTimeIndicatorPDF) currentTimeIndicatorPDF.style.display = oldStyles.timeIndicatorDisplay;
        if(yAxisColumn) {
            yAxisColumn.style.position = oldStyles.yAxisPos;
            yAxisColumn.style.left = oldStyles.yAxisLeft;
            yAxisColumn.style.zIndex = oldStyles.yAxisZ;
        }

        exportBtn.disabled = false;
        exportBtn.innerHTML = originalBtnHTML;
    }
}

// Load Aplikasi
document.addEventListener('DOMContentLoaded', initialize);