/*
  script.js
  - Implements tab switching, week/chapter calculation, table rendering
  - Vote persistence in Firestore using document key: <type>|<weekId>|row_<n>
  - Service worker registration for offline caching (assets only, not data)
*/

// ----- Parayana configurations -----
const CONFIG = {
  guru: { totalChapters: 52, chaptersPerRow: 3, label: 'Guru Charitra' },
  sai:  { totalChapters: 53, chaptersPerRow: 3, label: 'Sai Satcharitra' }
};

// Fixed reference: a known Thursday. (2025-01-02 is a Thursday)
const REFERENCE_DATE = new Date('2025-01-02T00:00:00Z');
const REFERENCE_START_CHAPTER = 1;

// DOM refs
const tabs = document.querySelectorAll('.tab');
const tbody = document.querySelector('#parayana-table tbody');
const totalRowsEl = document.getElementById('total-rows');
const completedEl = document.getElementById('completed-count');
const notCompletedEl = document.getElementById('notcompleted-count');
const weekLabelEl = document.getElementById('week-label');

let currentType = 'guru';

// Master list of 36 people — the table will show all 36 rows.
const ALL_NAMES = [
  'Any one can read',
  'శ్రీమతి చిలకపాటి ఫణిరాజ్యలక్ష్మి గారు (Smt. Chilakapati Phani Rajya Lakshmi Garu)',
  'శ్రీ చిలకపాటి ప్రభాకర రావు గారు (Sri Chilakapati Prabhakara Rao Garu)',
  'Any one can read',
  'శ్రీమతి గుంటుపల్లి సునీత గారు (Smt. Guntupalli Sunita Garu)',
  'శ్రీమతి ముద్దు సావిత్రి గారు (Smt. Muddu Savitri Garu)',
  'శ్రీమతి సంక పద్మజ గారు (Smt. Sanka Padmaja Garu)',
  'శ్రీమతి అన్నాప్రగడ పూర్ణిమ గారు (Smt. Annapragada Purnima Garu)',
  'Any one can read',
  'శ్రీమతి భాగవతుల సత్యవాణి గారు (Smt. Bhagavathula Satyavani Garu)',
  'ఘూళి సత్యనారాయణ శర్మ (Ghuli Satyanarayana Sharma)',
  'శ్రీమతి ఘూళి కళ్యాణి గారు (Smt. Ghuli Kalyani Garu)',
  'శ్రీమతి చక్కిలం ప్రమీల గారు (Smt. Chakkilam Pramila Garu)',
  'శ్రీమతి గుంటుపల్లి రజిని గారు (Smt. Guntupalli Rajini Garu)',
  'శ్రీమతి రేణుక గారు (Smt. Renuka Garu)',
  'శ్రీమతి బాలాత్రిపురసుందరి గారు (Smt. Bala Tripura Sundari Garu)',
  'శ్రీమతి బిందు సుభాష్ గారు (Smt. Bindu Subhash Garu)',
  'శ్రీమతి అద్దేపల్లి అచ్యుత స్వాతి గారు (Smt. Addepalli Achyuta Swathi Garu)',
  'శ్రీమతి ఛత్రపతి కల్పలత గారు (Smt. Chatrapati Kalpalatha Garu)',
  'శ్రీమతి కాకర శ్రీదేవి గారు (Smt. Kakara Sridevi Garu)',
  'శ్రీమతి చావలి భవాని గారు (Smt. Chavali Bhavani Garu)',
  'శ్రీమతి వెంపటి మాలతి గారు (Smt. Vempati Malathi Garu)',
  'శ్రీమతి చాట్రగడ్డ విజయలక్ష్మి (Smt. Chatragadda Vijayalakshmi)',
  'శ్రీమతి Ch లక్ష్మి గారు (Smt. Ch Lakshmi Garu)',
  'శ్రీమతి సాయికామేశ్వరి గారు (Smt. Sai Kameswari Garu)',
  'శ్రీ చక్కిలం తరుణ్ సిద్ధార్థ గారు (Sri Chakkilam Tarun Siddhartha Garu)',
  'శ్రీమతి ముక్తినూతలపాటి సుశీలారాణి గారు (Smt. Muktinutalapati Susheela Rani Garu)',
  'శ్రీమతి వేమూరి వల్లి గారు (Smt. Vemuri Valli Garu)',
  'శ్రీమతి ఒంపోలు దుర్గమల్లేశ్వరి గారు (Smt. Ompolu Durga Malleswari Garu)',
  'శ్రీమతి ఆరవపల్లి లీల గారు (Smt. Aravapalli Leela Garu)',
  'శ్రీమతి శిఖాకొల్లి వల్లీకుమారి గారు (Smt. Shikhakolli Valli Kumari Garu)',
  'శ్రీ వి భరద్వాజ గారు (Sri V Bharadwaja Garu)',
  'శ్రీ గుంటుపల్లి శివనాగేశ్వరరావు గారు (Sri Guntupalli Siva Nageswara Rao Garu)',
  'శ్రీమతి ఘూళి సంధ్య గారు (Smt. Ghuli Sandhya Garu)',
  'శ్రీ సాయి రుత్విజ దేవి గారు (Sri Sai Ruthvija Devi Garu)',
  'శ్రీ చిలకపాటి వెంకట సుబ్బారావు గారు (Sri Chilakapati Venkata Subba Rao Garu)'
];

// Firestore runtime (initialized if FIREBASE_CONFIG is provided)
let db = null;
let firestoreImports = null;

async function initFirestoreIfConfigured(){
  console.log('[Parayana] Initializing Firestore...');
  try{
    const { initializeApp } = await import('https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js');
    const fs = await import('https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js');
    const app = initializeApp(window.FIREBASE_CONFIG);
    db = fs.getFirestore(app);
    firestoreImports = fs;
    console.log('[Parayana] ✅ Firestore initialized! Votes will be saved to Firebase Firestore.');
  }catch(e){
    console.error('[Parayana] ❌ Firestore init failed:', e);
    throw new Error('Firebase initialization failed. Check firebase-config.js and browser console.');
  }
}

// Compute week information based on Thursday-to-Wednesday weeks using the reference
function computeWeekInfo(today = new Date()){
  // Normalize to UTC midnight to keep consistent calculations
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const ref = new Date(Date.UTC(REFERENCE_DATE.getUTCFullYear(), REFERENCE_DATE.getUTCMonth(), REFERENCE_DATE.getUTCDate()));

  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  const diff = todayUtc.getTime() - ref.getTime();
  const weeksElapsed = Math.floor(diff / msPerWeek);
  const weekStartDate = new Date(ref.getTime() + weeksElapsed * msPerWeek);

  const weekId = weekStartDate.toISOString().slice(0,10); // YYYY-MM-DD of this Thursday

  return { weeksElapsed, weekStartDate, weekId };
}

// Calculate starting chapter for a parayana type
function calculateStartingChapter(type, weeksElapsed){
  const cfg = CONFIG[type];
  const offset = (REFERENCE_START_CHAPTER - 1) + weeksElapsed * cfg.chaptersPerRow;
  // zero-based modulo then convert back to 1-based
  const start = (offset % cfg.totalChapters + cfg.totalChapters) % cfg.totalChapters + 1;
  return start;
}

// Render table rows for a given parayana type
async function renderTable(type){
  const { weekId, weeksElapsed, weekStartDate } = computeWeekInfo();
  const cfg = CONFIG[type];
    const startChap = calculateStartingChapter(type, weeksElapsed);
    // Show one row per person from the master list (36 people)
    const rows = ALL_NAMES.length;

  tbody.innerHTML = '';

  // Create all rows immediately with defaults, then load votes asynchronously
  const rowElements = [];
  for(let r=0;r<rows;r++){
    const tr = document.createElement('tr');
    const serialTd = document.createElement('td');
    serialTd.textContent = (r+1).toString();

    const nameTd = document.createElement('td');
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.placeholder = 'Enter name';
    nameInput.className = 'name-input';

    // determine default name from per-parayana lists; wrap if rows exceed list length
    const namesForType = ALL_NAMES;
    if (namesForType && namesForType.length) {
        nameInput.value = namesForType[r % namesForType.length];
    }

    const assignedTd = document.createElement('td');
    // compute chapters for this row
    const chapters = [];
    for (let c = 0; c < cfg.chaptersPerRow; c++) {
      const chap = ((startChap - 1 + r * cfg.chaptersPerRow + c) % cfg.totalChapters) + 1;
      chapters.push(chap);
    }
    assignedTd.textContent = chapters.join(', ');

    const voteTd = document.createElement('td');
    const statusSpan = document.createElement('span');
    statusSpan.className = 'status';
    statusSpan.textContent = 'Not Completed ❌';

    const voteBtn = document.createElement('button');
    voteBtn.className = 'vote-btn';
    voteBtn.textContent = 'Vote';

    voteTd.appendChild(statusSpan);
    voteTd.appendChild(document.createTextNode(' '));
    voteTd.appendChild(voteBtn);

    const storageKey = `${type}|${weekId}|row_${r+1}`;
    voteBtn.addEventListener('click', async ()=>{
      const name = nameInput.value.trim();
      if(!name){
        alert('Name is required to vote.');
        nameInput.focus();
        return;
      }
      const payload = { name, voted: true, timestamp: Date.now(), chapters, type, weekId };
      try{
        await firestoreImports.setDoc(firestoreImports.doc(db, 'parayana_votes', storageKey), payload);
        statusSpan.textContent = 'Completed ✅';
        voteBtn.disabled = true;
        updateSummary(type);
      }catch(e){
        console.error('Failed to save vote to Firestore:', e);
        alert('Error saving vote. Check console.');
      }
    });

    nameTd.appendChild(nameInput);
    tr.appendChild(serialTd);
    tr.appendChild(nameTd);
    tr.appendChild(assignedTd);
    tr.appendChild(voteTd);
    tbody.appendChild(tr);
    
    rowElements.push({ tr, statusSpan, voteBtn, nameInput, storageKey, r });
  }

  // update summary and week label
  await updateSummary(type);
  weekLabelEl.textContent = `Week starting (Thursday): ${computeWeekInfo().weekId}`;

  // Load votes asynchronously in parallel (don't block UI)
  loadVotesInParallel(type, weekId, rowElements);
}

// Load votes in parallel from Firestore (async, doesn't block UI)
async function loadVotesInParallel(type, weekId, rowElements){
  try{
    const promises = rowElements.map(async ({ r, storageKey, nameInput, statusSpan, voteBtn }) => {
      try{
        const docRef = firestoreImports.doc(db, 'parayana_votes', storageKey);
        const snap = await firestoreImports.getDoc(docRef);
        if(snap && snap.exists()){
          const obj = snap.data();
          if(obj && obj.name) nameInput.value = obj.name;
          if(obj && obj.voted){
            statusSpan.textContent = 'Completed ✅';
            voteBtn.disabled = true;
          }
        }
      }catch(e){
        console.warn('Error loading vote for', storageKey, e);
      }
    });
    await Promise.all(promises);
  }catch(e){
    console.warn('Error in parallel vote loading', e);
  }
}

// Update summary counts from Firestore
async function updateSummary(type){
  const { weekId } = computeWeekInfo();
  const cfg = CONFIG[type];
  const rows = ALL_NAMES.length;
  let completed = 0;
  try{
    for(let r=0;r<rows;r++){
      const key = `${type}|${weekId}|row_${r+1}`;
      const snap = await firestoreImports.getDoc(firestoreImports.doc(db,'parayana_votes', key));
      if(snap && snap.exists()){
        const obj = snap.data();
        if(obj && obj.voted) completed++;
      }
    }
  }catch(e){
    console.warn('Error reading summary from Firestore', e);
  }
  const total = rows;
  totalRowsEl.textContent = total;
  completedEl.textContent = completed;
  notCompletedEl.textContent = (total - completed);
}

// Tab switching handlers
tabs.forEach(t => t.addEventListener('click', (e)=>{
  tabs.forEach(x=>x.classList.remove('active'));
  t.classList.add('active');
  currentType = t.dataset.type;
  renderTable(currentType);
}));

// initial render
document.addEventListener('DOMContentLoaded', async ()=>{
  await initFirestoreIfConfigured();
  await renderTable(currentType);
  // basic service worker registration for offline caching
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('service-worker.js').catch(()=>{/*fail silently*/});
  }

  // reset button behavior (admin)
  const resetBtn = document.getElementById('reset-btn');
  if(resetBtn){
    resetBtn.addEventListener('click', async ()=>{
      const pwd = prompt('Enter admin password to reset votes:');
      if(pwd === 'admin@123'){
        const { weekId } = computeWeekInfo();
        const types = ['guru','sai'];
        try{
          for(const t of types){
            const cfg = CONFIG[t];
            const rows = ALL_NAMES.length;
            for(let r=0;r<rows;r++){
              const key = `${t}|${weekId}|row_${r+1}`;
              await firestoreImports.deleteDoc(firestoreImports.doc(db,'parayana_votes', key));
            }
          }
          alert('All votes cleared from Firestore for current week.');
          await renderTable(currentType);
        }catch(e){
          console.error('Failed to clear Firestore votes:', e);
          alert('Failed to clear votes. Check console.');
        }
      } else if(pwd !== null){
        alert('Incorrect password.');
      }
    });
  }
});
