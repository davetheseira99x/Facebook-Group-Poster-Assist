// Data Scalability: Auto-Archive logs older than 45 days
function runDataPruner(logs) {
  const now = Date.now();
  const msIn45Days = 45 * 24 * 60 * 60 * 1000;

  const activeLogs = [];
  const archivedLogs = [];

  logs.forEach(log => {
    if ((now - log.timestamp) > msIn45Days) {
      archivedLogs.push(log);
    } else {
      activeLogs.push(log);
    }
  });

  // If there are old logs to move out of the active array
  if (archivedLogs.length > 0) {
    chrome.storage.local.get({ archive: [] }, (data) => {
      const updatedArchive = [...data.archive, ...archivedLogs];
      // Save the separated lists
      chrome.storage.local.set({
        postLogs: activeLogs,
        archive: updatedArchive
      });
      console.log(`Archived ${archivedLogs.length} old logs to keep CRM fast.`);
    });
    return activeLogs; // Return the slimmed-down array to the popup
  }

  return logs; // Nothing to prune
}

// Small helper to avoid HTML-injection when interpolating stored strings into innerHTML
function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Builds a CSV string (and triggers a download) from a given list of logs.
// Pulled out into its own function so it can be reused/tested independently
// of the click handler, and so it's obvious it takes the FULL history.
function exportLogsToCsv(allLogs) {
  let csvContent = "data:text/csv;charset=utf-8,";
  csvContent += "Date,Time,Group Name,Group ID,Status,Category,Format,Count\n";

  allLogs.forEach(log => {
    const d = new Date(log.timestamp);
    const dateStr = d.toLocaleDateString();
    const timeStr = d.toLocaleTimeString();
    const safeName = `"${log.groupName.replace(/"/g, '""')}"`;
    const cat = log.category || 'General';
    const format = log.postType || 'N/A';
    const count = log.count || 1;

    csvContent += `${dateStr},${timeStr},${safeName},${log.groupId},${log.status},${cat},${format},${count}\n`;
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `FB_Group_Tracker_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function loadTemplates() {
  chrome.storage.local.get({ templates: [] }, (data) => {
    const list = document.getElementById('tpl-list');
    list.innerHTML = ""; // Clear the current list

    data.templates.forEach((t, index) => {
      // 1. Create the list item container
      const li = document.createElement('li');
      li.className = 'tpl-item'; // Apply our new sleek CSS

      // 2. Create the text label (escape the name since it's stored user input)
      const nameSpan = document.createElement('span');
      nameSpan.innerHTML = `<strong>${escapeHtml(t.name)}</strong>`;

      // 3. Create the delete button
      const delBtn = document.createElement('button');
      delBtn.className = 'btn-delete';
      delBtn.innerText = '🗑️ Delete';

      // 4. Safely attach the click listener (This fixes the broken button!)
      delBtn.addEventListener('click', () => {
        // 5. Ask for confirmation before executing
        if (confirm(`Are you sure you want to delete the template: "${t.name}"?`)) {
          deleteTemplate(index);
        }
      });

      // Assemble the item and add it to the list
      li.appendChild(nameSpan);
      li.appendChild(delBtn);
      list.appendChild(li);
    });
  });
}

function deleteTemplate(index) {
  chrome.storage.local.get({ templates: [] }, (data) => {
    // Remove exactly 1 item at the specific index
    data.templates.splice(index, 1);

    // Save the new array back to storage
    chrome.storage.local.set({ templates: data.templates }, () => {
      loadTemplates(); // Instantly refresh the UI
    });
  });
}

// --- Main popup initialization ---
chrome.storage.local.get({ postLogs: [] }, (data) => {
  const logs = runDataPruner(data.postLogs); // Intercept and clean data first
  const now = Date.now();
  const msInDay = 24 * 60 * 60 * 1000;

  const postOnlyLogs = logs.filter(l => l.status !== 'Enquiry');

  document.getElementById('stat-today').innerText = postOnlyLogs.filter(l => (now - l.timestamp) <= msInDay).length;
  document.getElementById('stat-3days').innerText = postOnlyLogs.filter(l => (now - l.timestamp) <= (msInDay * 3)).length;
  document.getElementById('stat-week').innerText = postOnlyLogs.filter(l => (now - l.timestamp) <= (msInDay * 7)).length;
  document.getElementById('stat-all').innerText = postOnlyLogs.length;

  const groupStats = {};
  const pendingItems = []; // Array to hold individual pending post details
  const pendingDates = new Set(); // Set to track unique dates for the dropdown
  const approvedGroups = new Set();

  logs.forEach(log => {
    if (!groupStats[log.groupId]) {
      groupStats[log.groupId] = { name: log.groupName, totalPosts: 0, approved: 0, enquiries: 0 };
    }

    if (log.status === 'Enquiry') {
      groupStats[log.groupId].enquiries += (log.count || 1);
    } else {
      groupStats[log.groupId].totalPosts++;
      if (log.status === 'Approved') groupStats[log.groupId].approved++;
      
      // Track individual pending entries with their readable date format (e.g., "Jun 23")
      if (log.status === 'Pending') {
        const dateObj = new Date(log.timestamp);
        const dateString = dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        
        pendingItems.push({
          id: log.groupId,
          name: log.groupName,
          dateString: dateString
        });
        pendingDates.add(dateString);
      }
    }

    if (log.status === 'Approved') approvedGroups.add(JSON.stringify({ id: log.groupId, name: log.groupName }));
  });

  // --- Populate the Date Dropdown ---
  const dateSelect = document.getElementById('pending-date-select');
  dateSelect.innerHTML = '<option value="all">All Dates</option>'; // Reset
  
  pendingDates.forEach(dateStr => {
    const opt = document.createElement('option');
    opt.value = dateStr;
    opt.innerText = dateStr;
    dateSelect.appendChild(opt);
  });

  // --- Render Function for Pending Items ---
  function renderPendingList(filterDate) {
    const pendingUl = document.getElementById('list-pending');
    pendingUl.innerHTML = ''; // Clear old UI items

    // Filter items based on dropdown selection
    const filteredItems = filterDate === 'all' 
      ? pendingItems 
      : pendingItems.filter(item => item.dateString === filterDate);

    if (filteredItems.length === 0) {
      pendingUl.innerHTML = '<li style="color: #888; font-size: 12px; padding-left: 5px;">No pending posts.</li>';
      return;
    }

    filteredItems.forEach(item => {
      const url = `https://www.facebook.com/groups/${encodeURIComponent(item.id)}/my_pending_content`;
      const li = document.createElement('li');
      
      li.innerHTML = `
        <input type="checkbox" class="cb-pending" value="${url}" style="margin: 0; cursor: pointer;">
        <span class="badge-pen" style="font-size: 9px; padding: 1px 4px; white-space: nowrap;">${item.dateString}</span> 
        <a href="${url}" target="_blank" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</a>
      `;
      pendingUl.appendChild(li);
    });
  }

  // Initial render defaults to showing all pending items
  renderPendingList('all');

  // Listen for changes on the dropdown filter
  dateSelect.addEventListener('change', (e) => {
    renderPendingList(e.target.value);
  });

  // --- Render High-Value Groups (Kept exactly as you had it) ---
  const approvedUl = document.getElementById('list-approved');
  approvedGroups.forEach(g => {
    const group = JSON.parse(g);
    const li = document.createElement('li');
    li.innerHTML = `<span class="badge-app">App</span> <a href="https://www.facebook.com/groups/${encodeURIComponent(group.id)}" target="_blank">${escapeHtml(group.name.substring(0, 20))}...</a>`;
    approvedUl.appendChild(li);
  });

  // --- Export button: merges active + archived logs for a COMPLETE CRM export ---
  chrome.storage.local.get({ postLogs: [], archive: [] }, (exportData) => {
    document.getElementById('btn-export').addEventListener('click', () => {
      // Merge active leads and archived history for a complete CRM export.
      // NOTE: this now actually uses fullHistory (the original bug exported
      // only the pruned `logs` array and silently dropped archived rows).
      const fullHistory = [...exportData.archive, ...exportData.postLogs];
      exportLogsToCsv(fullHistory);
    });
  });
}); // closes the main chrome.storage.local.get({ postLogs: [] }, ...) call

// --- Template save button ---
document.getElementById('btn-save-tpl').addEventListener('click', () => {
  const name = document.getElementById('tpl-name').value;

  // Upgrade: Grab the innerHTML to capture the rich text formatting tags
  const bodyElement = document.getElementById('tpl-body');
  const body = bodyElement.innerHTML;

  if (!name || !body) return alert("Fill in name and body!");

  chrome.storage.local.get({ templates: [] }, (data) => {
    const newTemplates = [...data.templates, { name, body }];
    chrome.storage.local.set({ templates: newTemplates }, () => {
      loadTemplates();

      document.getElementById('tpl-name').value = '';
      bodyElement.innerHTML = '<br>';

      alert("Saved with formatting!");
    });
  });
});

// Initial template list render on popup open
loadTemplates();

// --- Bulk Open Pending Links ---
document.getElementById('btn-open-pending').addEventListener('click', () => {
  // Find all checkboxes that are currently checked
  const selectedBoxes = document.querySelectorAll('.cb-pending:checked');
  
  if (selectedBoxes.length === 0) {
    return alert("Please select at least one pending group to open.");
  }

  // Loop through each checked box and open its URL in a background tab
  selectedBoxes.forEach(checkbox => {
    chrome.tabs.create({ 
      url: checkbox.value, 
      active: false // Keeps your focus on the current tab / Side Panel
    });
    
    // Optional quality-of-life: automatically uncheck it after opening
    checkbox.checked = false; 
  });
});
