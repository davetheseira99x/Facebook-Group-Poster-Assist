# FB Group Poster CRM (v1.6)

**FB Group Poster CRM** is a Manifest V3 Chrome Extension built for social media marketers, recruiters, and community managers who post regularly across multiple Facebook Groups. It combines a floating in-page tracking widget with a persistent Chrome Side Panel dashboard to log posts, track enquiries, enforce posting cooldowns, manage rich-text templates, and export full CRM histories to CSV.

## ✨ Key Features

### 1. 🧩 Floating Group Tracker Widget (In-Page)
Automatically appears in the bottom-left corner whenever you visit a Facebook Group (`/groups/...`):

* **Smart Status Banner:** Instantly tells you the group's status at a glance:
  * 📍 **New Group:** Ready to start posting.
  * ✅/🟨 **Active (< 24 hours):** Shows the time, status, category, and format of your last post.
  * 🛑 **Stale (24+ hours):** Alerts you how many days have passed since your last post.
* **Post Logging & Categorization:** Log posts as **🟩 Approved**, **🟨 Pending**, or **🟥 Rejected**, tagged with a **Category** (`Hiring`, `Student`, `General`) and **Post Type** (`Photo`, `Short Text`, `Long Text`). Your last-used selections are automatically remembered.
* **⏳ 8-Hour Cooldown Timer:** Automatically locks the post-logging zone for 8 hours after an Approved or Pending post to help prevent spamming or over-posting, complete with a live countdown and an **⬆️ Reset Now** manual override button.
* **💬 Enquiry Counter:** Log one or multiple enquiries in a single click with instant visual confirmation.
* **📋 Rich-Text Template Copier:** Select a saved pitch template and copy it directly to your clipboard with full HTML formatting (`text/html`) plus a plain-text fallback (`text/plain`) for clean pasting into Facebook.
* **↩️ Granular Undo:** Quickly revert the most recent Post or Enquiry logged for the current group.
* **🔄 Cross-Tab Sync & SPA Support:** Syncs stats and timers in real time across multiple open Facebook tabs using `chrome.storage.onChanged`, and uses a debounced `MutationObserver` to handle Facebook's Single Page Application navigation smoothly.

### 2. 📊 Chrome Side Panel Dashboard
Click the extension icon in Chrome's toolbar to open the persistent **Side Panel CRM**:

* **Activity Overview:** Tracks total posts logged **Today**, in the last **3 Days**, this **Week**, and **All Time**.
* **Group Breakdown Table:** Summarizes group performance in a responsive, scrollable table.
* **Rich-Text Template Manager:** Create, format (via a `contenteditable` rich-text editor), and delete reusable post templates that immediately sync to the in-page widget.
* **Rescue Links:**
  * **🟨 Pending Checks:** Lists all pending posts with date badges, a **Date Filter** dropdown, direct links to each group's `/my_pending_content` page, and a **Bulk Open Selected** button that opens checked groups in background tabs.
  * **🟩 High-Value Groups:** Quick-access list of groups where your posts have been approved.
* **🗄️ Auto-Archiving & Complete CSV Export:** Automatically archives logs older than **45 days** into a separate storage bucket to keep the UI fast, while **📥 Export CSV** merges both active and archived logs into a single timestamped `.csv` file.

## 🚀 Installation (Developer Mode)

1. Download or clone this repository to your local machine.
2. Ensure the filenames match the references in `manifest.json` (`background.js`, `content.js`, `content.css`, `popup.html`, `popup.js`, `manifest.json`).
3. Open Google Chrome and navigate to `chrome://extensions/`.
4. Enable **Developer mode** in the top-right corner.
5. Click **Load unpacked** and select the project folder.
6. Visit any Facebook Group to use the floating widget, or click the extension icon in your toolbar to open the **Side Panel Dashboard**.

## 📁 Project Structure

```text
├── manifest.json   # Manifest V3 configuration, permissions, and Side Panel setup
├── background.js   # Service worker configuring Side Panel behavior on icon click
├── content.js      # Floating widget UI, cooldown timer, clipboard copier, and SPA observer
├── content.css     # Styling for the floating widget, smart banners, and timer
├── popup.html      # Side Panel dashboard layout and responsive styling
├── popup.js        # Analytics, 45-day auto-pruner, template CRUD, bulk opener, and CSV export
└── README.md       # Project documentation
```

## 🔒 Permissions Used

* `storage` & `unlimitedStorage`: Stores post logs, archived history, user preferences, and rich-text templates locally without hitting standard storage quotas.
* `sidePanel`: Enables the persistent Chrome Side Panel CRM dashboard.
* `*://*.facebook.com/*`: Host permission required to inject the floating tracker widget onto Facebook Group pages.

## 🛠️ Customization

* **Cooldown Duration:** Adjust the `cooldown` variable in `content.js` (default: `8 * 60 * 60 * 1000` ms / 8 hours).
* **Auto-Archive Window:** Adjust `msIn45Days` in `popup.js` to change when older logs are moved to the archive.
* **Default Templates:** Edit the default `templates` array inside `injectWidget()` in `content.js`, or manage them directly through the Side Panel UI.