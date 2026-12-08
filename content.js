let lastPostEntry = null;
let lastEnquiryEntry = null;
let enquiryTimeout = null;

function getGroupInfo() {
  const url = window.location.href;
  const match = url.match(/\/groups\/([^\/?]+)/);
  const groupId = match ? match[1] : "Unknown_ID";
  const titleText = document.title ? document.title.split('|')[0].trim() : "Unknown Group"; 
  return { groupId, groupName: titleText || "Unknown Group" };
}

function updateSmartBanner(logs, groupId) {
  const container = document.getElementById('fb-tracker-banner-container');
  if (!container) return;

  const groupLogs = logs.filter(l => l.groupId === groupId && l.status !== 'Enquiry' && l.status !== 'Rejected');
  if (groupLogs.length === 0) {
    container.innerHTML = `<div id="fb-tracker-banner" class="banner-new">📍 New Group: Ready to start!</div>`;
    return;
  }

  const lastPost = groupLogs[groupLogs.length - 1];
  const lastDate = new Date(lastPost.timestamp);
  const hoursSince = (Date.now() - lastPost.timestamp) / (1000 * 60 * 60);
  
  // Map status to icon
  const icon = lastPost.status === 'Approved' ? '✅' : lastPost.status === 'Pending' ? '🟨' : '🟥';

  if (hoursSince < 24) {
    container.innerHTML = `
      <div id="fb-tracker-banner" class="banner-active">
        ${icon} Last: ${lastDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}<br>
        (${lastPost.status} | ${lastPost.category} | ${lastPost.postType})
      </div>`;
  } else {
    container.innerHTML = `
      <div id="fb-tracker-banner" class="banner-stale">
        🛑 Stale: Last post ${Math.floor(hoursSince/24)} days ago<br>
        (${lastPost.status} | Total: ${groupLogs.length})
      </div>`;
  }
}

function logAction(status) {
  const { groupId, groupName } = getGroupInfo();
  
  const categoryElement = document.getElementById('fb-tracker-category');
  const category = categoryElement ? categoryElement.value : "General";

  const postTypeElement = document.getElementById('fb-tracker-posttype');
  const postType = postTypeElement ? postTypeElement.value : "Short Text";

  let count = 1;
  if (status === 'Enquiry') {
    const inputVal = parseInt(document.getElementById('enquiry-count').value);
    count = isNaN(inputVal) || inputVal < 1 ? 1 : inputVal;
  }
  
  const entry = { groupId, groupName, status, category, postType, count, timestamp: Date.now() };

  chrome.storage.local.get({ postLogs: [] }, (data) => {
    const updatedLogs = [...data.postLogs, entry];
    chrome.storage.local.set({ 
      postLogs: updatedLogs, 
      lastUsedCategory: category,
      lastUsedPostType: postType
    }, () => {
      if (status === 'Enquiry') {
        flashEnquirySuccess(count);
      } else {
        showPostStatus(status, category, postType);
      }
      updateWidgetStats(updatedLogs, groupId); 
      updateSmartBanner(updatedLogs, groupId); // Refresh banner immediately
    });
  });
}

function flashEnquirySuccess(count) {
  const btn = document.getElementById('btn-enquiry');
  if (!btn) return;
  btn.innerHTML = `✅ Logged ${count}`;
  btn.classList.add('success-state');
  setTimeout(() => {
    btn.innerHTML = `💬 Log Enquiries`;
    btn.classList.remove('success-state');
  }, 2500);
}

function showPostStatus(status, category, postType) {
  document.getElementById('fb-zone-a').style.display = 'none';
  checkTimer(); 
}

function checkTimer() {
  const { groupId } = getGroupInfo();
  chrome.storage.local.get({ postLogs: [] }, (data) => {
    const groupLogs = data.postLogs.filter(l => l.groupId === groupId && l.status !== 'Enquiry' && l.status !== 'Rejected');
    if (groupLogs.length === 0) return;

    const lastPost = groupLogs[groupLogs.length - 1];
    const timeElapsed = Date.now() - lastPost.timestamp;
    const cooldown = 8 * 60 * 60 * 1000;
    const zoneA = document.getElementById('fb-zone-a');
    const zoneATimer = document.getElementById('fb-zone-a-timer');

    if (zoneA && zoneATimer) {
        if (timeElapsed < cooldown) {
            zoneA.style.display = 'none';
            const remaining = cooldown - timeElapsed;
            const h = Math.floor(remaining / 3600000);
            const m = Math.floor((remaining % 3600000) / 60000);
            const s = Math.floor((remaining % 60000) / 1000);
            
            zoneATimer.innerHTML = `
              ⏳ ${h}h ${m}m ${s}s left
              <button id="btn-override" class="btn-override">⬆️ Reset Now</button>
            `;
            zoneATimer.style.display = 'flex';
            
            document.getElementById('btn-override').onclick = () => {
              zoneA.style.display = 'block';
              zoneATimer.style.display = 'none';
            };
        } else {
            zoneA.style.display = 'block';
            zoneATimer.style.display = 'none';
        }
    }
  });
}

function undoSpecificAction(type) {
  const { groupId } = getGroupInfo();
  chrome.storage.local.get({ postLogs: [] }, (data) => {
    const groupLogs = data.postLogs.filter(l => l.groupId === groupId && (type === 'Post' ? l.status !== 'Enquiry' : l.status === 'Enquiry'));
    if (groupLogs.length === 0) return alert(`No ${type} entries to undo!`);
    
    const lastLog = groupLogs[groupLogs.length - 1]; 
    const updatedLogs = data.postLogs.filter(l => l.timestamp !== lastLog.timestamp);
    
    chrome.storage.local.set({ postLogs: updatedLogs }, () => {
      updateWidgetStats(updatedLogs, groupId);
      updateSmartBanner(updatedLogs, groupId); // Refresh banner immediately
      checkTimer(); // Refresh timer display
      alert(`Undone last ${type} entry.`);
    });
  });
}

function updateWidgetStats(logs, currentGroupId) {
  const groupLogs = logs.filter(log => log.groupId === currentGroupId);
  const enquiries = groupLogs.filter(l => l.status === 'Enquiry').reduce((sum, l) => sum + (l.count || 1), 0);
  
  const statsDiv = document.getElementById('fb-tracker-stats');
  if(statsDiv) {
    statsDiv.innerHTML = `<strong>Today's Posts: ${groupLogs.filter(l => l.status !== 'Enquiry').length}</strong><br><span style="color:#004085; font-weight:bold;">💬 Total Enquiries: ${enquiries}</span>`;
  }
}

function injectWidget() {
  if (!window.location.href.includes('/groups/')) return;
  if (document.getElementById('fb-tracker-widget')) return;
  
  const { groupName, groupId } = getGroupInfo();
  
  chrome.storage.local.get({ 
    postLogs: [], 
    lastUsedCategory: "General", 
    lastUsedPostType: "Short Text",
    templates: [
      { 
        name: "Hiring Pitch (Formatted)", 
        body: "<h1>🚀 WE ARE HIRING!</h1><p>We are looking for a <strong>Marketing Consultant</strong>.</p><p>✅ Flexible Hours<br>✅ Great Benefits</p>" 
      },
      { 
        name: "Student Pitch (Formatted)", 
        body: "<h1>🎓 JOIN OUR PROGRAM</h1><p>Enroll in our <strong>Online Diploma</strong> today and secure your future.</p>" 
      }
    ]
  }, (data) => {
    
  const options = data.templates.map((t, index) => 
      `<option value="${index}">${t.name}</option>`
    ).join('');
  
    const widget = document.createElement('div');
    widget.id = 'fb-tracker-widget';
    widget.innerHTML = `
      <h4>Track: ${groupName.substring(0, 20)}...</h4>
      <div id="fb-tracker-banner-container"></div>
      <div id="fb-zone-a">
        <div class="input-row">
          <select id="fb-tracker-category" class="select-box">
            <option value="Hiring" ${data.lastUsedCategory === 'Hiring' ? 'selected' : ''}>👔 Hiring</option>
            <option value="Student" ${data.lastUsedCategory === 'Student' ? 'selected' : ''}>🎓 Student</option>
            <option value="General" ${data.lastUsedCategory === 'General' ? 'selected' : ''}>📝 General</option>
          </select>
          <select id="fb-tracker-posttype" class="select-box">
            <option value="Photo" ${data.lastUsedPostType === 'Photo' ? 'selected' : ''}>🖼️ Photo</option>
            <option value="Short Text" ${data.lastUsedPostType === 'Short Text' ? 'selected' : ''}>✍️ Short Text</option>
            <option value="Long Text" ${data.lastUsedPostType === 'Long Text' ? 'selected' : ''}>📜 Long Text</option>
          </select>
        </div>
        <button id="btn-approve">🟩 Approved</button>
        <button id="btn-pending">🟨 Pending</button>
        <button id="btn-reject">🟥 Rejected</button>
      </div>
      <div id="fb-zone-a-timer" style="display:none;"></div>
      <hr style="margin:12px 0; border:0; border-top:1px solid #ddd;">
      <div id="fb-zone-b">
        <div class="input-row">
          <input type="number" id="enquiry-count" class="enquiry-input" value="1" min="1">
          <button id="btn-enquiry">💬 Log Enquiries</button>
        </div>
        <div class="template-zone">
  <select id="template-select" class="select-box">
    <option value="">-- Choose Template --</option>
    ${options} 
    </select>
  <button id="btn-copy-template" class="btn-copy" style="width:100%;">📋 Copy to Clipboard</button>
</div>
        <div id="fb-tracker-stats"></div>
      </div>
      <div class="undo-zone">
        <button id="undo-post" class="btn-undo-action">↩️ Undo Post</button>
        <button id="undo-enq" class="btn-undo-action">↩️ Undo Enq</button>
      </div>
    `;
    document.body.appendChild(widget);

    // Event listeners
    document.getElementById('btn-approve').addEventListener('click', () => logAction('Approved'));
    document.getElementById('btn-pending').addEventListener('click', () => logAction('Pending'));
    document.getElementById('btn-reject').addEventListener('click', () => logAction('Rejected'));
    document.getElementById('btn-enquiry').addEventListener('click', () => logAction('Enquiry'));
    document.getElementById('undo-post').addEventListener('click', () => undoSpecificAction('Post'));
    document.getElementById('undo-enq').addEventListener('click', () => undoSpecificAction('Enquiry'));
    document.getElementById('btn-copy-template').addEventListener('click', copyTemplate);

    // Initialization functions
    updateSmartBanner(data.postLogs, groupId);
    checkTimer();
    updateWidgetStats(data.postLogs, groupId);
  });
}

function copyTemplate() {
  const select = document.getElementById('template-select');
  const templateIndex = select.value;
  
  if (templateIndex === "") return alert("Select a template first!");

  // Fetch the full template array again to get the HTML content
  chrome.storage.local.get({ templates: [] }, (data) => {
    const template = data.templates[templateIndex];
    if (!template) return;

    const htmlString = template.body;

    // Create a temporary hidden element to generate a plain-text fallback
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlString;
    const plainText = tempDiv.innerText;

    // Package the clipboard data as both HTML (for Facebook) and Plain Text (fallback)
    const clipboardItem = new ClipboardItem({
      'text/html': new Blob([htmlString], { type: 'text/html' }),
      'text/plain': new Blob([plainText], { type: 'text/plain' })
    });
    
    if (!document.hasFocus()) {
  alert("Please click anywhere on the Facebook page background first, then click Copy!");
  return;
}

    navigator.clipboard.write([clipboardItem]).then(() => {
      const btn = document.getElementById('btn-copy-template');
      const originalText = btn.innerText;
      btn.innerText = "✅ Copied with Formatting!";
      setTimeout(() => { btn.innerText = originalText; }, 2000);
    }).catch(err => {
      console.error("Clipboard copy failed:", err);
      alert("Please click the page first so the browser allows clipboard access.");
    });
  });
}

// --- NEW V2 ENGINE --- //

// 1. Cross-Tab Syncing
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.postLogs) {
    const { groupId } = getGroupInfo();
    // Instantly update UI if another tab logged a post
    updateWidgetStats(changes.postLogs.newValue, groupId);
    checkTimer(); 
  }
});

// 2. Performance & SPA Trap Fix (Mutation Observer + Debounce)
let domDebounce;
const fbObserver = new MutationObserver(() => {
  // Clear the timer on every tiny DOM mutation
  clearTimeout(domDebounce);
  
  // Wait 600ms AFTER Facebook stops thrashing the DOM (React has settled)
  domDebounce = setTimeout(() => {
    const url = window.location.href;
    if (url.includes('/groups/')) {
      // The 600ms delay ensures document.title has updated to the NEW group name
      injectWidget();
      checkTimer();
    }
  }, 600); 
});

// Watch the body for changes (clicking between groups)
fbObserver.observe(document.body, { childList: true, subtree: true });

// Keep the timer ticking smoothly (only 1 interval instead of 2)
setInterval(() => {
  if (document.getElementById('fb-tracker-widget')) {
    checkTimer();
  }
}, 1000);